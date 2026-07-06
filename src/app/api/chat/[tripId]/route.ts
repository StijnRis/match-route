import { UIMessage } from "ai";
import { and, asc, desc, eq } from "drizzle-orm";
import { auth } from "@/auth";
import { streamChatWithRetry } from "@/lib/ai/stream-chat";
import { completeAssistantText } from "@/lib/ai/complete-text";
import { buildSystemPrompt } from "@/lib/ai/prompts";
import { answerUserPrompt, createTripTools } from "@/lib/ai/tools";
import { extractLastUserText } from "@/lib/chat/history";
import { db } from "@/lib/db";
import {
  chatMessages,
  conflictEvents,
  tripMembers,
  trips,
  userPrompts,
  users,
} from "@/lib/db/schema";
import { expireStalePrompts } from "@/lib/trips/readiness";
import { generateTripRecommendations } from "@/lib/trips/recommendations";
import { ensureWelcomeMessage } from "@/lib/ai/welcome";
import { isInteractionWidgetTool } from "@/lib/ai/interaction-tools";

export const maxDuration = 60;

function fallbackAssistantMessage(
  toolResults: Array<{ toolName: string; output: unknown }>,
): string {
  const names = toolResults.map((t) => t.toolName).join(", ");
  if (names.includes("updateMemberPreferences")) {
    return "I've saved your preferences. **What vibe are you going for** — relaxed beach days or active adventures?";
  }
  if (names.includes("saveTripIdea")) {
    return "I've added a new trip idea to the sidebar. **Take a look and let me know** if you'd like more options or changes.";
  }
  if (names.includes("getParticipantPreferences")) {
    return "I've reviewed everyone's preferences. **Want me to notify the group** about any conflicts I found?";
  }
  if (names.includes("searchHotels")) {
    return "I found some hotel options above. **Which direction feels right** for the group?";
  }
  if (names.includes("showPoll") || names.includes("showSwipeDeck") || names.includes("showVibeSlider")) {
    return "Use the widget above to share your choice — I'll respond as soon as you submit!";
  }
  return "I had trouble finishing that reply. Please send your message again.";
}

async function saveUserMessageIfNew(
  tripId: string,
  userId: string,
  text: string,
) {
  const [last] = await db
    .select()
    .from(chatMessages)
    .where(
      and(eq(chatMessages.tripId, tripId), eq(chatMessages.userId, userId)),
    )
    .orderBy(desc(chatMessages.createdAt))
    .limit(1);

  if (last?.role === "user" && last.content === text) return;

  await db.insert(chatMessages).values({
    tripId,
    userId,
    role: "user",
    content: text,
  });
}

export async function POST(
  req: Request,
  { params }: { params: Promise<{ tripId: string }> },
) {
  const session = await auth();
  if (!session?.user?.id) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }

  const userId = session.user.id;
  const { tripId } = await params;

  let body: {
    messages?: UIMessage[];
    promptResponseId?: string;
    generateRecommendations?: boolean;
    retryGeneration?: boolean;
    pollResponse?: {
      question: string;
      option: string;
      interactionId: string;
    };
    interactionResponse?: {
      kind: "poll" | "swipe" | "vibe";
      interactionId: string;
      summary: string;
    };
  };

  try {
    body = await req.json();
  } catch {
    return Response.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const messages: UIMessage[] = body.messages ?? [];
  const promptResponseId = body.promptResponseId;
  const generateRecommendations = body.generateRecommendations ?? false;
  const retryGeneration = body.retryGeneration ?? false;
  const pollResponse = body.pollResponse;
  const interactionResponse =
    body.interactionResponse ??
    (pollResponse
      ? {
          kind: "poll" as const,
          interactionId: pollResponse.interactionId,
          summary: `Selected "${pollResponse.option}" for poll: "${pollResponse.question}"`,
        }
      : undefined);

  const [member] = await db
    .select()
    .from(tripMembers)
    .where(
      and(
        eq(tripMembers.tripId, tripId),
        eq(tripMembers.userId, userId),
        eq(tripMembers.status, "accepted"),
      ),
    )
    .limit(1);

  if (!member) {
    return Response.json({ error: "Forbidden" }, { status: 403 });
  }

  if (promptResponseId) {
    const userText = extractLastUserText(messages);
    if (userText) {
      await answerUserPrompt(promptResponseId, userId, userText);
    }
  }

  await expireStalePrompts(tripId);

  if (generateRecommendations) {
    try {
      await generateTripRecommendations(tripId);
      return Response.json({ success: true });
    } catch (e) {
      const message = e instanceof Error ? e.message : "Failed to generate recommendations";
      console.error("[chat] generateRecommendations", tripId, message);
      return Response.json({ error: message }, { status: 400 });
    }
  }

  const userText = extractLastUserText(messages);
  if (!userText && !retryGeneration && !interactionResponse) {
    return Response.json({ error: "Message text is required" }, { status: 400 });
  }

  if (userText && !retryGeneration && !interactionResponse) {
    await saveUserMessageIfNew(tripId, userId, userText);
  }

  let messagesForModel = messages;
  if (interactionResponse) {
    messagesForModel = [
      ...messages,
      {
        id: `interaction-${Date.now()}`,
        role: "user",
        parts: [
          {
            type: "text",
            text: `[Interaction ${interactionResponse.kind} completed] ${interactionResponse.summary}. Acknowledge their response and continue planning.`,
          },
        ],
      },
    ];
  }

  const [trip] = await db
    .select()
    .from(trips)
    .where(eq(trips.id, tripId))
    .limit(1);

  if (!trip) {
    return Response.json({ error: "Trip not found" }, { status: 404 });
  }

  const members = await db
    .select({ member: tripMembers, user: users })
    .from(tripMembers)
    .innerJoin(users, eq(tripMembers.userId, users.id))
    .where(eq(tripMembers.tripId, tripId));

  const openPrompts = await db
    .select({ prompt: userPrompts, user: users })
    .from(userPrompts)
    .innerJoin(users, eq(userPrompts.toUserId, users.id))
    .where(and(eq(userPrompts.tripId, tripId), eq(userPrompts.status, "open")));

  const openConflicts = await db
    .select()
    .from(conflictEvents)
    .where(
      and(eq(conflictEvents.tripId, tripId), eq(conflictEvents.status, "open")),
    );

  const system = buildSystemPrompt({
    tripTitle: trip.title,
    tripStatus: trip.status,
    bookingDeadline: trip.bookingDeadline?.toISOString() ?? null,
    members: members.map((m) => ({
      name: m.user.name,
      email: m.user.email,
      budgetCents: m.member.budgetCents,
      preferences: m.member.preferences,
      availability: m.member.availability,
      onboardingComplete: m.member.onboardingComplete,
    })),
    openPrompts: openPrompts.map((p) => ({
      prompt: p.prompt.prompt,
      toEmail: p.user.email,
    })),
    openConflicts: openConflicts.map((c) => ({
      id: c.id,
      summary: c.summary,
    })),
    currentUserName: session.user.name ?? "User",
    currentUserOnboardingComplete: member.onboardingComplete,
  });

  const tools = createTripTools(tripId, userId);

  const finishHandler: NonNullable<
    Parameters<typeof streamChatWithRetry>[0]["onFinish"]
  > = async ({ text, steps, toolCalls, toolResults, reasoningText }) => {
    try {
      const stepTexts = steps.map((s) => s.text?.trim()).filter(Boolean);
      const stepReasoning = steps
        .map((s) => s.reasoningText?.trim())
        .filter(Boolean)
        .join("\n\n");
      let finalText = text?.trim() || stepTexts.join("\n\n").trim();
      const reasoning =
        reasoningText?.trim() || stepReasoning || undefined;

      const serializedTools = toolResults.map((tr, i) => ({
        toolName: toolCalls[i]?.toolName ?? "unknown",
        toolCallId: toolCalls[i]?.toolCallId,
        input: toolCalls[i]?.input,
        result:
          tr && typeof tr === "object" && "output" in tr
            ? (tr as { output: unknown }).output
            : tr,
      }));

      if (!finalText) {
        const usedInteractionWidget = toolCalls.some((toolCall) =>
          isInteractionWidgetTool(String(toolCall.toolName)),
        );

        if (usedInteractionWidget) {
          finalText = fallbackAssistantMessage(
            serializedTools.map((t) => ({
              toolName: String(t.toolName),
              output: t.result,
            })),
          );
        } else {
          for (let attempt = 0; attempt < 2 && !finalText; attempt++) {
            try {
              finalText = await completeAssistantText({
                system,
                messages: messagesForModel,
                reasoning,
                toolNames: toolCalls.map((t) => t.toolName),
              });
            } catch (completionError) {
              console.error(
                `[chat] completeAssistantText attempt ${attempt + 1} failed`,
                completionError,
              );
            }
          }
        }

        if (!finalText) {
          finalText = fallbackAssistantMessage(
            serializedTools.map((t) => ({
              toolName: String(t.toolName),
              output: t.result,
            })),
          );
        }
      }

      const parts: Array<Record<string, unknown>> = [];

      if (reasoning) {
        parts.push({ type: "reasoning", text: reasoning });
      }
      if (finalText) {
        parts.push({ type: "text", text: finalText });
      }

      for (const tool of serializedTools) {
        parts.push({
          type: "tool-result",
          toolName: tool.toolName,
          toolCallId: tool.toolCallId,
          input: tool.input,
          result: tool.result,
        });
      }

      await db.insert(chatMessages).values({
        tripId,
        userId,
        role: "assistant",
        content: finalText,
        parts,
      });
    } catch (e) {
      console.error("[chat] failed to save assistant message", tripId, e);
    }
  };

  return streamChatWithRetry({
    system,
    messages: messagesForModel,
    tools,
    onFinish: finishHandler,
  });
}

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ tripId: string }> },
) {
  const session = await auth();
  if (!session?.user?.id) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { tripId } = await params;

  const [member] = await db
    .select()
    .from(tripMembers)
    .where(
      and(
        eq(tripMembers.tripId, tripId),
        eq(tripMembers.userId, session.user.id),
        eq(tripMembers.status, "accepted"),
      ),
    )
    .limit(1);

  if (!member) {
    return Response.json({ error: "Forbidden" }, { status: 403 });
  }

  let history = await db
    .select()
    .from(chatMessages)
    .where(
      and(
        eq(chatMessages.tripId, tripId),
        eq(chatMessages.userId, session.user.id),
      ),
    )
    .orderBy(asc(chatMessages.createdAt));

  if (history.length === 0) {
    try {
      await ensureWelcomeMessage(tripId, session.user.id);
      history = await db
        .select()
        .from(chatMessages)
        .where(
          and(
            eq(chatMessages.tripId, tripId),
            eq(chatMessages.userId, session.user.id),
          ),
        )
        .orderBy(asc(chatMessages.createdAt));
    } catch (e) {
      console.error("[chat] welcome generation failed", tripId, e);
    }
  }

  const openPrompts = await db
    .select()
    .from(userPrompts)
    .where(
      and(
        eq(userPrompts.tripId, tripId),
        eq(userPrompts.toUserId, session.user.id),
        eq(userPrompts.status, "open"),
      ),
    )
    .orderBy(desc(userPrompts.createdAt));

  return Response.json({ history, openPrompts });
}

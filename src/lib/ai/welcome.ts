import { generateText } from "ai";
import { and, eq } from "drizzle-orm";
import {
  getTripModel,
  isRetryableError,
  MODEL_MAX_ATTEMPTS,
  MODEL_RETRY_DELAY_MS,
} from "@/lib/ai/model";
import { db } from "@/lib/db";
import { chatMessages, tripMembers, trips, users } from "@/lib/db/schema";

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function ensureWelcomeMessage(
  tripId: string,
  userId: string,
): Promise<void> {
  const [existing] = await db
    .select({ id: chatMessages.id })
    .from(chatMessages)
    .where(
      and(eq(chatMessages.tripId, tripId), eq(chatMessages.userId, userId)),
    )
    .limit(1);

  if (existing) return;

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

  if (!member) return;

  const [trip] = await db
    .select()
    .from(trips)
    .where(eq(trips.id, tripId))
    .limit(1);

  if (!trip) return;

  const [user] = await db
    .select()
    .from(users)
    .where(eq(users.id, userId))
    .limit(1);

  const acceptedMembers = await db
    .select({ id: tripMembers.id })
    .from(tripMembers)
    .where(
      and(eq(tripMembers.tripId, tripId), eq(tripMembers.status, "accepted")),
    );

  const userName = user?.name ?? "there";
  const groupSize = acceptedMembers.length;

  let text = "";
  let lastError: unknown;

  const prompt = `Write a warm welcome message for ${userName}, who just joined the group trip "${trip.title}" (${groupSize} member${groupSize === 1 ? "" : "s"} so far).

Requirements:
- 2–4 sentences using markdown (bold is fine)
- Be creative — vary your greeting style so it feels fresh, not templated
- Briefly introduce yourself as MatchRoute, their trip planning assistant
- Mention the trip name naturally
- End with ONE engaging question to kick off planning (dates, budget, or vibe)
- Plain text response only — no tools, no JSON`;

  for (let attempt = 1; attempt <= MODEL_MAX_ATTEMPTS; attempt++) {
    try {
      const result = await generateText({
        model: getTripModel(),
        maxRetries: 0,
        system:
          "You are MatchRoute, a friendly and enthusiastic group vacation coordinator AI.",
        prompt,
      });
      text = result.text.trim();
      if (text) break;
    } catch (error) {
      lastError = error;
      console.error(`[chat] welcome generation failed (attempt ${attempt})`, error);
      if (!isRetryableError(error) || attempt >= MODEL_MAX_ATTEMPTS) break;
      await sleep(MODEL_RETRY_DELAY_MS);
    }
  }

  if (!text) {
    text = `Welcome to **${trip.title}**, ${userName}! I'm **MatchRoute**, your trip planning assistant. I'll help you and the group align on dates, budget, and vibe. **When are you hoping to travel?**`;
    if (lastError) {
      console.warn("[chat] using static welcome fallback", lastError);
    }
  }

  const [stillEmpty] = await db
    .select({ id: chatMessages.id })
    .from(chatMessages)
    .where(
      and(eq(chatMessages.tripId, tripId), eq(chatMessages.userId, userId)),
    )
    .limit(1);

  if (stillEmpty) return;

  await db.insert(chatMessages).values({
    tripId,
    userId,
    role: "assistant",
    content: text,
    parts: [{ type: "text", text }],
  });
}

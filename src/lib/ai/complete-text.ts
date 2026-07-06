import "server-only";

import { convertToModelMessages, generateText, type UIMessage } from "ai";
import { getTripModel } from "@/lib/ai/model";
import { isInteractionWidgetTool } from "@/lib/ai/interaction-tools";

export async function completeAssistantText(params: {
  system: string;
  messages: UIMessage[];
  reasoning?: string;
  toolNames?: string[];
}) {
  const usedInteractionWidget = params.toolNames?.some(isInteractionWidgetTool);

  const toolHint =
    params.toolNames && params.toolNames.length > 0
      ? ` You just used these tools: ${params.toolNames.join(", ")}.`
      : "";

  const modelMessages = await convertToModelMessages(params.messages);

  const continuationPrompt = usedInteractionWidget
    ? "An interactive widget is now visible, but the user has NOT submitted their answer yet. Tell them to use the widget above and that you will respond after they submit. Do not guess or assume their choice."
    : `Continue the conversation.${toolHint} Write your visible reply to the user now based on what you already figured out.`;

  const { text } = await generateText({
    model: getTripModel(),
    system: `${params.system}

IMPORTANT: Write a concise, friendly markdown reply to the user. Do not call tools. Do not output reasoning — only the user-visible answer.`,
    messages: [
      ...modelMessages,
      ...(params.reasoning
        ? [{ role: "assistant" as const, content: params.reasoning }]
        : []),
      {
        role: "user" as const,
        content: continuationPrompt,
      },
    ],
  });

  return text.trim();
}

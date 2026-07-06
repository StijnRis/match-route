import "server-only";

import { convertToModelMessages, generateText, type UIMessage } from "ai";
import { getTripModel } from "@/lib/ai/model";

export async function completeAssistantText(params: {
  system: string;
  messages: UIMessage[];
  reasoning?: string;
  toolNames?: string[];
}) {
  const toolHint =
    params.toolNames && params.toolNames.length > 0
      ? ` You just used these tools: ${params.toolNames.join(", ")}.`
      : "";

  const modelMessages = await convertToModelMessages(params.messages);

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
        content: `Continue the conversation.${toolHint} Write your visible reply to the user now based on what you already figured out.`,
      },
    ],
  });

  return text.trim();
}

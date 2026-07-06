import type { UIMessage } from "ai";
import { normalizeToolResult } from "@/lib/chat/tool-result";

type StoredPart = Record<string, unknown>;

export function dbMessagesToUIMessages(
  rows: Array<{
    id: string;
    role: string;
    content: string;
    parts: unknown;
  }>,
): UIMessage[] {
  return rows.map((row) => ({
    id: row.id,
    role: row.role as "user" | "assistant",
    parts: buildParts(row),
  }));
}

function buildParts(row: {
  content: string;
  parts: unknown;
}): UIMessage["parts"] {
  if (Array.isArray(row.parts) && row.parts.length > 0) {
    const built: UIMessage["parts"] = [];
    for (const part of row.parts as StoredPart[]) {
      if (part.type === "text" && part.text) {
        built.push({ type: "text", text: String(part.text) });
        continue;
      }
      if (part.type === "reasoning" && part.text) {
        built.push({
          type: "reasoning",
          text: String(part.text),
          state: "done",
        } as UIMessage["parts"][number]);
        continue;
      }
      if (part.type === "tool-result" && part.toolName) {
        const toolName = String(part.toolName);
        const payload = normalizeToolResult(part.result) ?? part.result;
        built.push({
          type: `tool-${toolName}`,
          toolCallId: String(part.toolCallId ?? part.toolName),
          state: "output-available",
          input: part.input ?? {},
          output: payload,
        } as UIMessage["parts"][number]);
        continue;
      }
      if (part.type === "tool-call" && part.toolName) {
        const toolName = String(part.toolName);
        built.push({
          type: `tool-${toolName}`,
          toolCallId: String(part.toolCallId ?? part.toolName),
          state: "output-available",
          input: part.input ?? {},
          output: part.output ?? part.result,
        } as UIMessage["parts"][number]);
      }
    }
    if (built.length > 0) return built;
  }

  if (row.content) {
    return [{ type: "text", text: row.content }];
  }

  return [];
}

export function extractLastUserText(messages: UIMessage[]): string | null {
  const lastUser = [...messages].reverse().find((m) => m.role === "user");
  if (!lastUser) return null;
  return (
    lastUser.parts
      .filter((p) => p.type === "text")
      .map((p) => ("text" in p ? p.text : ""))
      .join("")
      .trim() || null
  );
}

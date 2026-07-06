"use client";

import type { UIMessage } from "ai";
import { ToolResultBlock } from "@/components/generative/generative-widget";
import { INLINE_WIDGET_TOOLS } from "@/lib/chat/inline-widgets";
import {
  mergeSwipeDeckCards,
  normalizeToolResult,
} from "@/lib/chat/tool-result";
import { MarkdownMessage } from "./markdown-message";
import { ThinkingBlock } from "./thinking-block";
import { getToolNameFromPart, ToolCallStatus } from "./tool-call-status";

type ChatMember = {
  name: string;
  budgetCents: number | null;
  ranges: Array<{ start: string; end: string }>;
};

function InlineWidgetBlock({
  tripId,
  toolName,
  toolPart,
  members,
  memberBudgets,
}: {
  tripId: string;
  toolName: string;
  toolPart: { state: string; input?: unknown; output?: unknown };
  members: ChatMember[];
  memberBudgets: Array<{ name: string; cents: number | null }>;
}) {
  function widgetResult(
    payload: Record<string, unknown>,
    input?: unknown,
  ): Record<string, unknown> {
    if (toolName !== "showSwipeDeck") return payload;

    const cards = mergeSwipeDeckCards(input, payload);
    return { ...payload, type: "showSwipeDeck", cards };
  }

  if (toolPart.state === "output-error") {
    return null;
  }

  if (toolPart.state === "output-available" && toolPart.output != null) {
    const normalized =
      normalizeToolResult(toolPart.output) ??
      (toolPart.output as Record<string, unknown>);
    return (
      <ToolResultBlock
        tripId={tripId}
        toolName={toolName}
        result={widgetResult(normalized, toolPart.input)}
        members={members}
        memberBudgets={memberBudgets}
      />
    );
  }

  // These widgets rely on data fetched during execution (weather forecast,
  // RouteStack prices), so rendering from input alone would look broken.
  // Show a lightweight loading state until the output is available.
  if (OUTPUT_ONLY_WIDGETS.has(toolName)) {
    return (
      <div className="flex h-24 items-center justify-center rounded-lg bg-zinc-100 text-sm text-zinc-500">
        <span className="mr-2 inline-flex h-3.5 w-3.5 animate-spin rounded-full border-2 border-zinc-200 border-t-zinc-500" />
        Loading…
      </div>
    );
  }

  if (
    toolPart.input &&
    typeof toolPart.input === "object" &&
    (toolPart.state === "input-available" ||
      toolPart.state === "input-streaming")
  ) {
    const input = toolPart.input as Record<string, unknown>;
    return (
      <ToolResultBlock
        tripId={tripId}
        toolName={toolName}
        result={widgetResult({ type: toolName, ...input }, input)}
        members={members}
        memberBudgets={memberBudgets}
      />
    );
  }

  return null;
}

/** Widgets that must wait for the tool result before rendering. */
const OUTPUT_ONLY_WIDGETS = new Set([
  "showWeatherChart",
  "searchHotels",
  "searchFlights",
  "searchCars",
  "saveTripIdea",
]);

export function MessageParts({
  tripId,
  message,
  members,
}: {
  tripId: string;
  message: UIMessage;
  members: ChatMember[];
}) {
  const memberBudgets = members.map((m) => ({
    name: m.name,
    cents: m.budgetCents,
  }));

  return (
    <>
      {message.parts.map((part, i) => {
        if (part.type === "step-start") {
          return i > 0 ? (
            <div key={i} className="border-t border-dashed border-zinc-200 pt-2" />
          ) : null;
        }

        if (part.type === "text" && part.text) {
          return <MarkdownMessage key={i} content={part.text} />;
        }

        if (part.type === "reasoning" && "text" in part && part.text) {
          return (
            <ThinkingBlock
              key={i}
              text={part.text}
              streaming={part.state === "streaming"}
            />
          );
        }

        const toolName = getToolNameFromPart(part);
        if (toolName && "state" in part) {
          const toolPart = part as {
            state: string;
            input?: unknown;
            output?: unknown;
            errorText?: string;
          };

          if (INLINE_WIDGET_TOOLS.has(toolName)) {
            return (
              <div key={i} className="min-w-0 max-w-full space-y-2">
                <ToolCallStatus
                  toolName={toolName}
                  state={toolPart.state}
                  input={toolPart.input}
                  output={toolPart.output}
                  errorText={toolPart.errorText}
                />
                <InlineWidgetBlock
                  tripId={tripId}
                  toolName={toolName}
                  toolPart={toolPart}
                  members={members}
                  memberBudgets={memberBudgets}
                />
              </div>
            );
          }

          return (
            <div key={i} className="min-w-0 max-w-full space-y-2">
              <ToolCallStatus
                toolName={toolName}
                state={toolPart.state}
                input={toolPart.input}
                output={toolPart.output}
                errorText={toolPart.errorText}
              />
            </div>
          );
        }

        return null;
      })}
    </>
  );
}

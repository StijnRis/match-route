"use client";

import { useState } from "react";
import { ChevronRight } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";

const TOOL_LABELS: Record<string, string> = {
  updateMemberPreferences: "Saving your preferences",
  searchHotels: "Searching hotels",
  searchFlights: "Searching flights",
  searchCars: "Searching car rentals",
  showMap: "Updating map",
  showActivityCards: "Loading activities",
  showConsensusCalendar: "Showing calendar",
  showBudgetThermometer: "Updating budget view",
  showVibeSlider: "Vibe survey",
  showWeatherChart: "Fetching weather",
  showPoll: "Creating poll",
  showSwipeDeck: "Preparing options",
  createUserPrompt: "Asking group member",
  getParticipantPreferences: "Reviewing group preferences",
  getTripStatus: "Checking trip status",
  getOpenConflicts: "Checking open conflicts",
  getParticipantsStatus: "Checking member status",
  notifyGroupOfConflict: "Notifying group",
  saveTripIdea: "Saving trip idea",
  resolveConflict: "Resolving conflict",
  logConflictAction: "Logging action",
};

function toolLabel(name: string) {
  return TOOL_LABELS[name] ?? name.replace(/([A-Z])/g, " $1").trim();
}

function formatJson(data: unknown) {
  if (data == null) return "";
  try {
    return JSON.stringify(data, null, 2);
  } catch {
    return String(data);
  }
}

export function isToolOutputFailure(output: unknown): boolean {
  if (!output || typeof output !== "object") return false;
  const data = output as Record<string, unknown>;
  if ("success" in data && data.success === false) return true;
  if ("saved" in data && data.saved === false) return true;
  return false;
}

function JsonBlock({
  title,
  data,
  horizontalScroll = false,
}: {
  title: string;
  data: unknown;
  horizontalScroll?: boolean;
}) {
  const text = formatJson(data);
  if (!text) return null;

  return (
    <div className="min-w-0 max-w-full space-y-1">
      <p className="text-[10px] font-semibold uppercase tracking-wide text-zinc-400">
        {title}
      </p>
      <pre
        className={
          horizontalScroll
            ? "max-h-48 max-w-full overflow-auto whitespace-pre rounded-md bg-white p-2 text-[11px] leading-relaxed text-zinc-700"
            : "max-h-48 max-w-full overflow-x-auto whitespace-pre-wrap break-words rounded-md bg-white p-2 text-[11px] leading-relaxed text-zinc-700"
        }
      >
        {text}
      </pre>
    </div>
  );
}

export function ToolCallStatus({
  toolName,
  state,
  input,
  output,
  errorText,
}: {
  toolName: string;
  state: string;
  input?: unknown;
  output?: unknown;
  errorText?: string;
}) {
  const running =
    state === "input-streaming" ||
    state === "input-available" ||
    state === "approval-requested";
  const failed =
    state === "output-error" ||
    (state === "output-available" && isToolOutputFailure(output));
  const done = state === "output-available" && !failed;
  const [open, setOpen] = useState(false);

  const label = toolLabel(toolName);
  const statusLabel = running ? "Running" : failed ? "Failed" : done ? "Done" : "Pending";

  return (
    <div
      className={cn(
        "min-w-0 max-w-full rounded-md border text-xs",
        running && "border-blue-200 bg-blue-50",
        done && "border-emerald-200 bg-emerald-50",
        failed && "border-red-200 bg-red-50",
        !running && !done && !failed && "border-zinc-200 bg-zinc-50",
      )}
    >
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="flex w-full items-center gap-2 px-3 py-2 text-left"
      >
        <ChevronRight
          className={cn(
            "h-3.5 w-3.5 shrink-0 text-zinc-500 transition-transform",
            open && "rotate-90",
          )}
        />
        <Badge
          variant={failed ? "destructive" : running ? "secondary" : "success"}
          className="shrink-0"
        >
          {statusLabel}
        </Badge>
        <span className="min-w-0 flex-1 font-medium text-zinc-800">{label}</span>
        <span className="shrink-0 text-[10px] text-zinc-400">{toolName}</span>
      </button>
      {open && (
        <div className="min-w-0 max-w-full space-y-3 border-t border-inherit px-3 py-2">
          <JsonBlock title="Input" data={input} />
          {running && !output && !errorText && (
            <p className="text-zinc-500">Waiting for tool result…</p>
          )}
          {errorText && (
            <div className="min-w-0 max-w-full space-y-1">
              <p className="text-[10px] font-semibold uppercase tracking-wide text-zinc-400">
                Error
              </p>
              <p className="break-words whitespace-pre-wrap rounded-md bg-white p-2 text-[11px] leading-relaxed text-red-700">
                {errorText}
              </p>
            </div>
          )}
          <JsonBlock title="Result returned to AI" data={output} horizontalScroll />
        </div>
      )}
    </div>
  );
}

export function getToolNameFromPart(part: {
  type: string;
  toolName?: string;
}): string | null {
  if (part.type === "dynamic-tool" && part.toolName) {
    return part.toolName;
  }
  if (part.type.startsWith("tool-") && part.type !== "tool-result") {
    return part.type.slice(5);
  }
  return null;
}

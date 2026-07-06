"use client";

import { useEffect, useState } from "react";
import { ChevronRight } from "lucide-react";
import { cn } from "@/lib/utils";

export function ThinkingBlock({
  text,
  streaming,
}: {
  text: string;
  streaming?: boolean;
}) {
  const [open, setOpen] = useState(Boolean(streaming));

  useEffect(() => {
    if (streaming) setOpen(true);
  }, [streaming]);

  if (!text.trim()) return null;

  return (
    <div className="rounded-md border border-zinc-200 bg-zinc-50 text-xs">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="flex w-full items-center gap-2 px-3 py-2 text-left text-zinc-600 hover:text-zinc-900"
      >
        <ChevronRight
          className={cn(
            "h-3.5 w-3.5 shrink-0 transition-transform",
            open && "rotate-90",
          )}
        />
        <span className="font-medium">
          {streaming ? "Thinking…" : "Show thinking"}
        </span>
      </button>
      {open && (
        <div className="border-t border-zinc-200 px-3 py-2">
          <p className="whitespace-pre-wrap leading-relaxed text-zinc-600">
            {text}
          </p>
        </div>
      )}
    </div>
  );
}

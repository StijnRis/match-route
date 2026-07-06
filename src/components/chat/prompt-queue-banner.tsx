"use client";

import { Badge } from "@/components/ui/badge";

export function PromptQueueBanner({
  prompts,
  activeId,
  onSelect,
}: {
  prompts: Array<{ id: string; prompt: string }>;
  activeId: string | null;
  onSelect: (id: string) => void;
}) {
  return (
    <div className="border-b bg-amber-50 p-4">
      <div className="mb-2 flex items-center gap-2">
        <Badge variant="warning">Action needed</Badge>
        <span className="text-sm font-medium">
          {prompts.length} item{prompts.length !== 1 ? "s" : ""} in your queue
        </span>
      </div>
      <div className="space-y-2">
        {prompts.map((p) => (
          <button
            key={p.id}
            type="button"
            onClick={() => onSelect(p.id)}
            className={`block w-full rounded-lg border p-3 text-left text-sm transition-colors ${
              activeId === p.id
                ? "border-amber-400 bg-white"
                : "border-transparent bg-amber-100/50 hover:bg-white"
            }`}
          >
            {p.prompt}
          </button>
        ))}
      </div>
    </div>
  );
}

"use client";

import { RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";

export function ChatErrorBubble({
  message,
  onRetry,
  retrying,
}: {
  message: string;
  onRetry: () => void;
  retrying?: boolean;
}) {
  return (
    <div className="mr-2 flex min-w-0 max-w-full items-start gap-2 rounded-lg border border-red-200 bg-red-50 p-3 text-sm sm:mr-6">
      <p className="min-w-0 flex-1 break-words whitespace-pre-wrap text-red-800">
        {message}
      </p>
      <Button
        type="button"
        variant="outline"
        size="sm"
        className="shrink-0 border-red-200 text-red-700 hover:bg-red-100 hover:text-red-900"
        onClick={onRetry}
        disabled={retrying}
      >
        <RotateCcw className={`mr-1.5 h-3.5 w-3.5 ${retrying ? "animate-spin" : ""}`} />
        {retrying ? "Retrying…" : "Resend"}
      </Button>
    </div>
  );
}

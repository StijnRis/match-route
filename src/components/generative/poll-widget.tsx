"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { useChatInteraction } from "@/components/chat/chat-interaction-context";
import { saveInteraction } from "@/lib/actions/interactions";
import { InteractionSubmitted } from "./interaction-submitted";

export function PollWidget({
  tripId,
  question,
  options,
  interactionId,
}: {
  tripId: string;
  question: string;
  options: string[];
  interactionId: string;
}) {
  const chat = useChatInteraction();
  const [selectedOption, setSelectedOption] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function vote(option: string) {
    if (submitting || selectedOption) return;
    setSubmitting(true);
    try {
      await saveInteraction(tripId, "poll", { interactionId, option });
      setSelectedOption(option);
      await chat?.notifyInteractionResponse({
        kind: "poll",
        interactionId,
        summary: `Selected "${option}" for poll: "${question}"`,
      });
    } finally {
      setSubmitting(false);
    }
  }

  if (selectedOption) {
    return (
      <InteractionSubmitted title={question} selection={selectedOption} />
    );
  }

  return (
    <div className="space-y-2 rounded-lg border p-4">
      <p className="font-medium">{question}</p>
      <div className="flex flex-wrap gap-2">
        {options.map((opt) => (
          <Button
            key={opt}
            variant="outline"
            size="sm"
            disabled={submitting}
            onClick={() => vote(opt)}
          >
            {opt}
          </Button>
        ))}
      </div>
    </div>
  );
}

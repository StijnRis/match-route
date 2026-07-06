"use client";

import { useState } from "react";
import * as Slider from "@radix-ui/react-slider";
import { useChatInteraction } from "@/components/chat/chat-interaction-context";
import { saveInteraction } from "@/lib/actions/interactions";
import { InteractionSubmitted } from "./interaction-submitted";

export function VibeSliderSurvey({
  tripId,
  question,
  leftLabel,
  rightLabel,
  interactionId,
}: {
  tripId: string;
  question: string;
  leftLabel: string;
  rightLabel: string;
  interactionId: string;
}) {
  const chat = useChatInteraction();
  const [value, setValue] = useState([50]);
  const [submitted, setSubmitted] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  async function submit() {
    if (submitting || submitted) return;
    setSubmitting(true);
    const selection = `${value[0]}/100 (${leftLabel} → ${rightLabel})`;
    try {
      await saveInteraction(tripId, "vibe", {
        interactionId,
        value: value[0],
      });
      setSubmitted(true);
      await chat?.notifyInteractionResponse({
        kind: "vibe",
        interactionId,
        summary: `${question}: ${selection}`,
      });
    } finally {
      setSubmitting(false);
    }
  }

  if (submitted) {
    return (
      <InteractionSubmitted
        title={question}
        selection={`${value[0]}/100 (${leftLabel} → ${rightLabel})`}
      />
    );
  }

  return (
    <div className="space-y-3 rounded-lg border p-4">
      <p className="font-medium">{question}</p>
      <Slider.Root
        className="relative flex h-5 w-full touch-none select-none items-center"
        value={value}
        onValueChange={setValue}
        max={100}
        step={1}
      >
        <Slider.Track className="relative h-2 grow rounded-full bg-zinc-200">
          <Slider.Range className="absolute h-full rounded-full bg-zinc-900" />
        </Slider.Track>
        <Slider.Thumb className="block h-5 w-5 rounded-full bg-zinc-900 shadow" />
      </Slider.Root>
      <div className="flex justify-between text-xs text-zinc-500">
        <span>{leftLabel}</span>
        <span>{rightLabel}</span>
      </div>
      <button
        type="button"
        onClick={submit}
        disabled={submitting}
        className="rounded-md bg-zinc-900 px-3 py-1.5 text-sm text-white disabled:opacity-50"
      >
        Submit
      </button>
    </div>
  );
}

"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { useChatInteraction } from "@/components/chat/chat-interaction-context";
import { saveInteraction } from "@/lib/actions/interactions";
import { ResolvedCardImage } from "./resolved-card-image";
import { InteractionSubmitted } from "./interaction-submitted";

type Card = {
  id: string;
  title: string;
  description?: string;
  imageUrl?: string;
  imageSearchTerm?: string;
};

type SwipeSelection = {
  title: string;
  liked: boolean;
};

function formatSwipeSelections(selections: SwipeSelection[]): string {
  const liked = selections.filter((s) => s.liked).map((s) => s.title);
  const passed = selections.filter((s) => !s.liked).map((s) => s.title);

  const parts: string[] = [];
  if (liked.length > 0) parts.push(`Liked: ${liked.join(", ")}`);
  if (passed.length > 0) parts.push(`Passed: ${passed.join(", ")}`);
  return parts.join(" · ") || "No preferences recorded";
}

export function SwipeCardDeck({
  tripId,
  cards,
  interactionId,
}: {
  tripId: string;
  cards: Card[];
  interactionId: string;
}) {
  const chat = useChatInteraction();
  const [index, setIndex] = useState(0);
  const [selections, setSelections] = useState<SwipeSelection[]>([]);
  const [submitting, setSubmitting] = useState(false);

  const card = cards[index];
  const done = selections.length >= cards.length && cards.length > 0;

  async function swipe(liked: boolean) {
    if (!card || submitting || done) return;
    setSubmitting(true);
    try {
      await saveInteraction(tripId, "swipe", {
        interactionId,
        cardId: card.id,
        liked,
      });
      setSelections((prev) => {
        const next = [...prev, { title: card.title, liked }];
        if (index >= cards.length - 1) {
          const selection = formatSwipeSelections(next);
          void chat?.notifyInteractionResponse({
            kind: "swipe",
            interactionId,
            summary: selection,
          });
        }
        return next;
      });
      if (index < cards.length - 1) {
        setIndex((i) => i + 1);
      }
    } finally {
      setSubmitting(false);
    }
  }

  if (done || !card) {
    const selection = formatSwipeSelections(selections);
    return (
      <InteractionSubmitted title="Swipe preferences" selection={selection} />
    );
  }

  return (
    <div className="max-w-full overflow-hidden rounded-xl border bg-white shadow-sm">
      <ResolvedCardImage
        alt={card.title}
        imageUrl={card.imageUrl}
        imageSearchTerm={card.imageSearchTerm ?? card.title}
        className="h-32 w-full sm:h-40"
      />
      <div className="space-y-2 p-4">
        <p className="font-medium">{card.title}</p>
        {card.description && (
          <p className="text-sm text-zinc-500">{card.description}</p>
        )}
        <div className="flex gap-2 pt-2">
          <Button
            variant="outline"
            className="flex-1"
            disabled={submitting}
            onClick={() => swipe(false)}
          >
            Pass
          </Button>
          <Button
            className="flex-1"
            disabled={submitting}
            onClick={() => swipe(true)}
          >
            Like
          </Button>
        </div>
        <p className="text-center text-xs text-zinc-400">
          {index + 1} / {cards.length}
        </p>
      </div>
    </div>
  );
}

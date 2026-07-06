"use client";

import { useState } from "react";
import { ThumbsDown, ThumbsUp } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { voteTripIdea } from "@/lib/actions/trip-ideas";
import { useTripChatBridge } from "@/components/trip/trip-chat-bridge";
import {
  ROUTESTACK_CAR_FALLBACK_URL,
  ROUTESTACK_FLIGHT_FALLBACK_URL,
  ROUTESTACK_HOTEL_FALLBACK_URL,
} from "@/lib/routestack/constants";
import { formatCurrency } from "@/lib/utils";
import type { TripIdea } from "@/lib/db/schema";

type IdeaWithVote = TripIdea & {
  userVote: boolean | null;
  likeCount: number;
  dislikeCount: number;
};

export function TripIdeasPanel({
  tripId,
  ideas,
  groupSize,
}: {
  tripId: string;
  ideas: IdeaWithVote[];
  groupSize: number;
}) {
  const { sendAssistantMessage, isBusy, isReady } = useTripChatBridge();
  const [generating, setGenerating] = useState(false);
  const [voting, setVoting] = useState(false);

  async function handleGenerate() {
    setGenerating(true);
    try {
      await sendAssistantMessage(
        "Generate a trip idea with real RouteStack flight, hotel, and car prices for our group",
      );
    } catch (e) {
      console.error("[trip-ideas] failed to request generation", e);
    } finally {
      setGenerating(false);
    }
  }

  return (
    <section className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-semibold">Trip ideas</h2>
        <Button
          size="sm"
          variant="outline"
          disabled={generating || isBusy || !isReady}
          onClick={handleGenerate}
        >
          {generating || isBusy ? "Generating…" : "Generate idea"}
        </Button>
      </div>

      {ideas.length === 0 && (
        <p className="text-sm text-zinc-500">
          No trip ideas yet. Ask the assistant to generate one with flight,
          hotel, and car rental estimates for your group of {groupSize}.
        </p>
      )}

      <div className="space-y-3">
        {ideas.map((idea) => {
          const total =
            idea.flightCents + idea.hotelCents + idea.carRentalCents;
          const flightUrl =
            idea.flightPaymentUrl || ROUTESTACK_FLIGHT_FALLBACK_URL;
          const hotelUrl =
            idea.hotelPaymentUrl || ROUTESTACK_HOTEL_FALLBACK_URL;
          const carUrl = idea.carPaymentUrl || ROUTESTACK_CAR_FALLBACK_URL;
          return (
            <Card key={idea.id} className="overflow-hidden">
              {idea.imageUrl && (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={idea.imageUrl}
                  alt={idea.title}
                  className="h-36 w-full object-cover"
                />
              )}
              <CardHeader className="pb-2">
                <CardTitle className="text-base">{idea.title}</CardTitle>
              </CardHeader>
              <CardContent className="space-y-3 text-sm">
                <p className="text-zinc-600">{idea.description}</p>
                <dl className="grid grid-cols-1 gap-1 text-xs sm:grid-cols-2">
                  <div className="flex justify-between gap-2 sm:block">
                    <dt className="text-zinc-500">Flights (group)</dt>
                    <dd className="font-medium">{formatCurrency(idea.flightCents)}</dd>
                  </div>
                  <div className="flex justify-between gap-2 sm:block">
                    <dt className="text-zinc-500">Hotel (group)</dt>
                    <dd className="font-medium">{formatCurrency(idea.hotelCents)}</dd>
                  </div>
                  <div className="flex justify-between gap-2 sm:block">
                    <dt className="text-zinc-500">Car rental</dt>
                    <dd className="font-medium">
                      {formatCurrency(idea.carRentalCents)}
                    </dd>
                  </div>
                  <div className="flex justify-between gap-2 sm:block">
                    <dt className="text-zinc-500">Total (group)</dt>
                    <dd className="font-semibold text-zinc-900">
                      {formatCurrency(total)}
                    </dd>
                  </div>
                </dl>
                <div className="flex flex-wrap gap-3 border-t pt-2">
                  <a
                    href={flightUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-xs font-medium text-blue-600 underline"
                  >
                    Book flights
                  </a>
                  <a
                    href={hotelUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-xs font-medium text-blue-600 underline"
                  >
                    Book hotel
                  </a>
                  <a
                    href={carUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-xs font-medium text-blue-600 underline"
                  >
                    Book car
                  </a>
                </div>
                <div className="flex items-center justify-between border-t pt-2">
                  <p className="text-xs text-zinc-500">
                    {idea.likeCount} likes · {idea.dislikeCount} dislikes
                  </p>
                  <div className="flex gap-1">
                    <Button
                      type="button"
                      size="icon"
                      variant={idea.userVote === true ? "default" : "outline"}
                      className="h-8 w-8"
                      disabled={voting}
                      aria-label="Like"
                      onClick={async () => {
                        setVoting(true);
                        try {
                          await voteTripIdea(
                            tripId,
                            idea.id,
                            idea.userVote === true ? null : true,
                          );
                        } finally {
                          setVoting(false);
                        }
                      }}
                    >
                      <ThumbsUp className="h-4 w-4" />
                    </Button>
                    <Button
                      type="button"
                      size="icon"
                      variant={idea.userVote === false ? "destructive" : "outline"}
                      className="h-8 w-8"
                      disabled={voting}
                      aria-label="Dislike"
                      onClick={async () => {
                        setVoting(true);
                        try {
                          await voteTripIdea(
                            tripId,
                            idea.id,
                            idea.userVote === false ? null : false,
                          );
                        } finally {
                          setVoting(false);
                        }
                      }}
                    >
                      <ThumbsDown className="h-4 w-4" />
                    </Button>
                  </div>
                </div>
              </CardContent>
            </Card>
          );
        })}
      </div>
    </section>
  );
}

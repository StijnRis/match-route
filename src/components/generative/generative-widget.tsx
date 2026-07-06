"use client";

import { ActivityGallery } from "./activity-gallery";
import { normalizeToolResult } from "@/lib/chat/tool-result";
import { BudgetThermometer } from "./budget-thermometer";
import { ConsensusCalendar } from "./consensus-calendar";
import { PollWidget } from "./poll-widget";
import { SwipeCardDeck } from "./swipe-card-deck";
import { TripMap } from "./map-loader";
import { VibeSliderSurvey } from "./vibe-slider-survey";
import { WeatherChart } from "./weather-chart";

export function GenerativeWidget({
  tripId,
  type,
  data,
  members,
  memberBudgets,
}: {
  tripId: string;
  type: string;
  data: Record<string, unknown>;
  members?: Array<{ name: string; ranges: Array<{ start: string; end: string }> }>;
  memberBudgets?: Array<{ name: string; cents: number | null }>;
}) {
  switch (type) {
    case "showMap":
      return (
        <TripMap
          locations={
            (data.locations as Array<{
              id: string;
              name: string;
              lat: number;
              lng: number;
              imageUrl?: string;
            }>) ?? []
          }
        />
      );
    case "showActivityCards":
      return (
        <ActivityGallery
          activities={
            (data.activities as Array<{
              id: string;
              title: string;
              imageUrl?: string;
              price?: number;
            }>) ?? []
          }
        />
      );
    case "showConsensusCalendar":
      return (
        <ConsensusCalendar
          members={members ?? []}
          highlightDates={data.highlightDates as string[] | undefined}
        />
      );
    case "showBudgetThermometer":
      return (
        <BudgetThermometer
          memberBudgets={
            (data.memberBudgets as Array<{ name: string; cents: number | null }>) ??
            memberBudgets ??
            []
          }
        />
      );
    case "showVibeSlider":
      return (
        <VibeSliderSurvey
          tripId={tripId}
          question={String(data.question ?? "")}
          leftLabel={String(data.leftLabel ?? "Relax")}
          rightLabel={String(data.rightLabel ?? "Adventure")}
          interactionId={String(data.interactionId ?? "vibe")}
        />
      );
    case "showWeatherChart":
      return (
        <WeatherChart
          locationName={String(data.locationName ?? "")}
          weather={data.weather as Parameters<typeof WeatherChart>[0]["weather"]}
        />
      );
    case "showPoll":
      return (
        <PollWidget
          tripId={tripId}
          question={String(data.question ?? "")}
          options={(data.options as string[]) ?? []}
          interactionId={String(data.interactionId ?? "poll")}
        />
      );
    case "showSwipeDeck":
      return (
        <SwipeCardDeck
          tripId={tripId}
          cards={
            (data.cards as Array<{
              id: string;
              title: string;
              description?: string;
              imageUrl?: string;
              imageSearchTerm?: string;
            }>) ?? []
          }
          interactionId={String(data.interactionId ?? "swipe")}
        />
      );
    case "searchHotels":
      if (data.success === false) {
        return (
          <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm break-words text-red-800">
            Hotel search failed: {String(data.message ?? "Unknown error")}
          </div>
        );
      }
      return (
        <div className="max-w-full space-y-2 overflow-x-auto rounded-lg border p-3 text-sm">
          <p className="font-medium">
            Hotels in {String(data.destination ?? "destination")}
            {data.checkIn && data.checkOut
              ? ` · ${String(data.checkIn)} → ${String(data.checkOut)}`
              : ""}
          </p>
          {((data.hotels as Array<{ name: string; ourprice?: number; starRating?: number }>) ?? []).map(
            (h, i) => (
              <div key={i} className="flex justify-between border-t pt-2">
                <span>{h.name}</span>
                <span className="text-zinc-500">
                  {h.ourprice ? `$${h.ourprice}/night` : ""}{" "}
                  {h.starRating ? `★ ${h.starRating}` : ""}
                </span>
              </div>
            ),
          )}
        </div>
      );
    case "searchFlights":
      if (data.success === false) {
        return (
          <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm break-words text-red-800">
            Flight search failed: {String(data.message ?? "Unknown error")}
          </div>
        );
      }
      return (
        <div className="max-w-full space-y-2 overflow-x-auto rounded-lg border p-3 text-sm">
          <p className="font-medium">
            Flights {String(data.origin ?? "")} → {String(data.destination ?? "")}
          </p>
          {((data.flights as Array<{
            pricePerPerson?: number;
            departureDate?: string;
            returnDate?: string;
          }>) ?? []).map((f, i) => (
            <div key={i} className="flex justify-between border-t pt-2">
              <span>
                {f.departureDate} – {f.returnDate}
              </span>
              <span className="font-medium text-zinc-800">
                {f.pricePerPerson ? `$${f.pricePerPerson}/person` : ""}
              </span>
            </div>
          ))}
        </div>
      );
    case "searchCars":
      if (data.success === false) {
        return (
          <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm break-words text-red-800">
            Car search failed: {String(data.message ?? "Unknown error")}
          </div>
        );
      }
      return (
        <div className="max-w-full space-y-2 overflow-x-auto rounded-lg border p-3 text-sm">
          <p className="font-medium">
            Car rentals · {String(data.pickupLocation ?? "pickup")}
          </p>
          {((data.cars as Array<{ name: string; totalPrice?: number }>) ?? []).map(
            (c, i) => (
              <div key={i} className="flex justify-between border-t pt-2">
                <span>{c.name}</span>
                <span className="font-medium text-zinc-800">
                  {c.totalPrice ? `$${c.totalPrice} total` : ""}
                </span>
              </div>
            ),
          )}
        </div>
      );
    case "saveTripIdea":
      if (!data.saved) {
        return (
          <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm break-words text-red-800">
            Could not save trip idea: {String(data.error ?? "Unknown error")}
          </div>
        );
      }
      return (
        <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm">
          <p className="font-medium text-emerald-900">
            Saved &quot;{String(data.title ?? "Trip idea")}&quot; to the sidebar
          </p>
          <dl className="mt-2 grid grid-cols-2 gap-1 text-xs">
            <div>
              <dt className="text-emerald-700">Flights</dt>
              <dd>${((Number(data.flightCents) || 0) / 100).toFixed(0)}</dd>
            </div>
            <div>
              <dt className="text-emerald-700">Hotel</dt>
              <dd>${((Number(data.hotelCents) || 0) / 100).toFixed(0)}</dd>
            </div>
            <div>
              <dt className="text-emerald-700">Car</dt>
              <dd>${((Number(data.carRentalCents) || 0) / 100).toFixed(0)}</dd>
            </div>
            <div>
              <dt className="text-emerald-700">Total</dt>
              <dd className="font-semibold">
                ${((Number(data.totalGroupCostCents) || 0) / 100).toFixed(0)}
              </dd>
            </div>
          </dl>
        </div>
      );
    default:
      return null;
  }
}

export function ToolResultBlock({
  tripId,
  toolName,
  result,
  members,
  memberBudgets,
}: {
  tripId: string;
  toolName?: string;
  result: unknown;
  members?: Array<{ name: string; ranges: Array<{ start: string; end: string }> }>;
  memberBudgets?: Array<{ name: string; cents: number | null }>;
}) {
  if (!result || typeof result !== "object") return null;
  const data = normalizeToolResult(result) ?? (result as Record<string, unknown>);
  const type = (data.type as string) ?? toolName;
  if (!type) return null;

  return (
    <div className="my-2 min-w-0 max-w-full overflow-hidden">
      <GenerativeWidget
        tripId={tripId}
        type={type}
        data={data}
        members={members}
        memberBudgets={memberBudgets}
      />
    </div>
  );
}

import { generateObject } from "ai";
import { eq } from "drizzle-orm";
import { z } from "zod";
import {
  getTripModel,
  isRetryableError,
  MODEL_MAX_ATTEMPTS,
  MODEL_RETRY_DELAY_MS,
} from "@/lib/ai/model";
import { db } from "@/lib/db";
import {
  tripMembers,
  tripRecommendations,
  trips,
  users,
} from "@/lib/db/schema";
import {
  getHotelPaymentUrl,
  searchDestinations,
  searchHotels,
} from "@/lib/routestack/client";
import { checkTripReadiness } from "./readiness";

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

const recommendationSchema = z.object({
  recommendations: z.array(
    z.object({
      title: z.string(),
      summary: z.string(),
      destinationQuery: z.string(),
      checkIn: z.string(),
      checkOut: z.string(),
      estimatedCostUsd: z.number(),
    }),
  ),
});

export async function generateTripRecommendations(tripId: string) {
  const readiness = await checkTripReadiness(tripId);
  if (!readiness.ready) {
    throw new Error(readiness.reason);
  }

  const members = await db
    .select({ member: tripMembers, user: users })
    .from(tripMembers)
    .innerJoin(users, eq(tripMembers.userId, users.id))
    .where(eq(tripMembers.tripId, tripId));

  const memberSummary = members
    .filter((m) => m.member.status === "accepted")
    .map((m) => ({
      name: m.user.name,
      budget: m.member.budgetCents,
      preferences: m.member.preferences,
      availability: m.member.availability,
    }));

  let object: z.infer<typeof recommendationSchema> | null = null;
  let lastError: unknown;

  for (let attempt = 1; attempt <= MODEL_MAX_ATTEMPTS; attempt++) {
    try {
      const result = await generateObject({
        model: getTripModel(),
        schema: recommendationSchema,
        maxRetries: 0,
        prompt: `Generate exactly 5 diverse group vacation recommendations based on this group data. Return realistic dates within member availability when possible.
    
Group: ${JSON.stringify(memberSummary, null, 2)}`,
      });
      object = result.object;
      break;
    } catch (e) {
      lastError = e;
      console.error(`[recommendations] attempt ${attempt} failed`, e);
      if (!isRetryableError(e) || attempt >= MODEL_MAX_ATTEMPTS) throw e;
      await sleep(MODEL_RETRY_DELAY_MS);
    }
  }

  if (!object) {
    throw lastError instanceof Error
      ? lastError
      : new Error("Failed to generate recommendations");
  }

  await db
    .delete(tripRecommendations)
    .where(eq(tripRecommendations.tripId, tripId));

  let rank = 1;
  for (const rec of object.recommendations.slice(0, 5)) {
    let routestackLinks: { hotelPaymentUrl?: string } = {};
    let estimatedCostCents = Math.round(rec.estimatedCostUsd * 100);

    try {
      const destRes = await searchDestinations(rec.destinationQuery);
      const dest = destRes.result?.[0];
      if (dest?.coordinates) {
        const hotelRes = await searchHotels({
          destinationId: dest.id,
          lat: dest.coordinates.lat,
          long: dest.coordinates.long,
          checkIn: rec.checkIn,
          checkOut: rec.checkOut,
          adults: members.length,
        });

        if (hotelRes.result?.token && hotelRes.result?.correlationId) {
          await db
            .update(trips)
            .set({
              routestackContext: {
                token: hotelRes.result.token,
                correlationId: hotelRes.result.correlationId,
                lastDestinationId: dest.id,
              },
              interestingLocations: [
                {
                  id: dest.id,
                  name: dest.fullName,
                  lat: dest.coordinates.lat,
                  lng: dest.coordinates.long,
                  imageUrl: hotelRes.result.hotels?.[0]?.heroImage,
                },
              ],
            })
            .where(eq(trips.id, tripId));

          const topHotel = hotelRes.result.hotels?.[0];
          if (topHotel?.ourprice) {
            estimatedCostCents = Math.round(topHotel.ourprice * 100 * members.length);
          }

          if (topHotel?.id) {
            const payment = await getHotelPaymentUrl({
              hotelId: topHotel.id,
              token: hotelRes.result.token,
              correlationId: hotelRes.result.correlationId,
            });
            if (payment.url) routestackLinks = { hotelPaymentUrl: payment.url };
          }
        }
      }
    } catch {
      // RouteStack unavailable — store AI-only recommendation
    }

    await db.insert(tripRecommendations).values({
      tripId,
      rank: rank++,
      title: rec.title,
      summary: rec.summary,
      estimatedCostCents,
      routestackLinks,
      itinerary: {
        destination: rec.destinationQuery,
        checkIn: rec.checkIn,
        checkOut: rec.checkOut,
      },
    });
  }

  await db
    .update(trips)
    .set({ status: "ready" })
    .where(eq(trips.id, tripId));

  return object.recommendations.length;
}

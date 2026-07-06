import "server-only";

import { generateObject } from "ai";
import { eq } from "drizzle-orm";
import { z } from "zod";
import {
  getTripModel,
  isRetryableError,
  MODEL_MAX_ATTEMPTS,
  MODEL_RETRY_DELAY_MS,
} from "@/lib/ai/model";
import { searchUnsplashImage } from "@/lib/images/unsplash";
import { db } from "@/lib/db";
import { tripIdeas, tripMembers, users } from "@/lib/db/schema";
import { searchDestinations, searchHotels, getHotelPaymentUrl } from "@/lib/routestack/client";
import { bookCarQuote } from "@/lib/routestack/cars";
import { bookFlightQuote } from "@/lib/routestack/flights";
import { generateMockHotelSearch } from "@/lib/routestack/hotel-fallback";
import { ROUTESTACK_HOTEL_FALLBACK_URL } from "@/lib/routestack/constants";

const ideaSchema = z.object({
  ideas: z.array(
    z.object({
      title: z.string(),
      description: z.string(),
      destinationQuery: z.string(),
      checkIn: z.string(),
      checkOut: z.string(),
      flightCentsPerPerson: z.number(),
      hotelCentsPerPerson: z.number(),
      carRentalCentsTotal: z.number(),
      imageSearchTerm: z.string(),
    }),
  ),
});

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function generateTripIdeas(tripId: string, groupSize: number) {
  const members = await db
    .select({ member: tripMembers, user: users })
    .from(tripMembers)
    .innerJoin(users, eq(tripMembers.userId, users.id))
    .where(eq(tripMembers.tripId, tripId));

  const accepted = members.filter((m) => m.member.status === "accepted");
  const memberSummary = accepted.map((m) => ({
    name: m.user.name,
    budgetCents: m.member.budgetCents,
    preferences: m.member.preferences,
    availability: m.member.availability,
  }));

  let object: z.infer<typeof ideaSchema> | null = null;
  let lastError: unknown;

  for (let attempt = 1; attempt <= MODEL_MAX_ATTEMPTS; attempt++) {
    try {
      const result = await generateObject({
        model: getTripModel(),
        schema: ideaSchema,
        maxRetries: 0,
        prompt: `Generate exactly 3 diverse trip ideas for a group of ${groupSize} people.
Use realistic USD prices in cents (e.g. $450 flight = 45000).
flightCentsPerPerson = round-trip flight per person.
hotelCentsPerPerson = total hotel stay cost per person for the trip dates.
carRentalCentsTotal = total car rental for the group for the trip (one car).
Pick dates within member availability when possible.

Group data:
${JSON.stringify(memberSummary, null, 2)}`,
      });
      object = result.object;
      break;
    } catch (error) {
      lastError = error;
      if (!isRetryableError(error) || attempt >= MODEL_MAX_ATTEMPTS) break;
      await sleep(MODEL_RETRY_DELAY_MS);
    }
  }

  if (!object) {
    throw lastError instanceof Error
      ? lastError
      : new Error("Failed to generate trip ideas");
  }

  await db.delete(tripIdeas).where(eq(tripIdeas.tripId, tripId));

  const inserted = [];

  for (const idea of object.ideas) {
    let hotelCentsPerPerson = idea.hotelCentsPerPerson;

    try {
      const destRes = await searchDestinations(idea.destinationQuery);
      const dest = destRes.result?.[0];
      if (dest?.coordinates) {
        const hotelRes = await searchHotels({
          destinationId: dest.id,
          lat: dest.coordinates.lat,
          long: dest.coordinates.long,
          checkIn: idea.checkIn,
          checkOut: idea.checkOut,
          adults: groupSize,
        });
        const price = hotelRes.result?.hotels?.[0]?.ourprice;
        if (price) {
          hotelCentsPerPerson = Math.round(price * 100);
        }
      }
    } catch {
      // keep AI estimate
    }

    const flightCents = idea.flightCentsPerPerson * groupSize;
    const hotelCents = hotelCentsPerPerson * groupSize;
    const carRentalCents = idea.carRentalCentsTotal;
    const imageUrl = await searchUnsplashImage(idea.imageSearchTerm);

    const [row] = await db
      .insert(tripIdeas)
      .values({
        tripId,
        title: idea.title,
        description: idea.description,
        flightCents,
        hotelCents,
        carRentalCents,
        imageSearchTerm: idea.imageSearchTerm,
        imageUrl,
      })
      .returning();

    inserted.push(row);
  }

  return inserted;
}

export function totalGroupCostCents(idea: {
  flightCents: number;
  hotelCents: number;
  carRentalCents: number;
}) {
  return idea.flightCents + idea.hotelCents + idea.carRentalCents;
}

export type SaveTripIdeaInput = {
  title: string;
  description: string;
  imageSearchTerm: string;
  origin: string;
  destination: string;
  departureDate: string;
  returnDate: string;
  destinationQuery: string;
  checkIn: string;
  checkOut: string;
  carPickupLocation: string;
  carPickupDate: string;
  carDropoffDate: string;
};

function nightsBetween(checkIn: string, checkOut: string) {
  const start = new Date(checkIn);
  const end = new Date(checkOut);
  return Math.max(
    1,
    Math.ceil((end.getTime() - start.getTime()) / (1000 * 60 * 60 * 24)),
  );
}

async function resolveHotelPricing(
  params: {
    destinationQuery: string;
    checkIn: string;
    checkOut: string;
    groupSize: number;
  },
) {
  const nights = nightsBetween(params.checkIn, params.checkOut);

  const destRes = await searchDestinations(params.destinationQuery);
  const dest = destRes.result?.[0];
  if (!dest?.coordinates) {
    throw new Error(`No destination found for "${params.destinationQuery}"`);
  }

  const hotelRes = await searchHotels({
    destinationId: dest.id,
    lat: dest.coordinates.lat,
    long: dest.coordinates.long,
    checkIn: params.checkIn,
    checkOut: params.checkOut,
    adults: params.groupSize,
  });

  const hotel = hotelRes.result?.hotels?.[0];
  if (!hotel?.ourprice) {
    throw new Error("No hotels with pricing found for this destination");
  }

  const hotelCentsPerPerson = Math.round(hotel.ourprice * nights * 100);

  let hotelPaymentUrl = ROUTESTACK_HOTEL_FALLBACK_URL;
  if (hotelRes.result?.token && hotelRes.result?.correlationId && hotel.id) {
    try {
      const payment = await getHotelPaymentUrl({
        hotelId: hotel.id,
        token: hotelRes.result.token,
        correlationId: hotelRes.result.correlationId,
      });
      if (payment.url) hotelPaymentUrl = payment.url;
    } catch {
      // keep fallback booking URL
    }
  }

  return {
    hotelPaymentUrl,
    hotelCentsPerPerson,
    hotelName: hotel.name,
    nightlyRate: hotel.ourprice,
    destinationName: dest.fullName,
  };
}

export async function saveTripIdea(
  tripId: string,
  groupSize: number,
  idea: SaveTripIdeaInput,
) {
  const flight = await bookFlightQuote({
    origin: idea.origin,
    destination: idea.destination,
    departureDate: idea.departureDate,
    returnDate: idea.returnDate,
    adults: groupSize,
  });

  const car = await bookCarQuote({
    pickupLocation: idea.carPickupLocation,
    pickupDate: idea.carPickupDate,
    dropoffDate: idea.carDropoffDate,
  });

  const hotel = await resolveHotelPricing({
    destinationQuery: idea.destinationQuery,
    checkIn: idea.checkIn,
    checkOut: idea.checkOut,
    groupSize,
  });

  const flightCents = flight.pricePerPersonCents * groupSize;
  const hotelCents = hotel.hotelCentsPerPerson * groupSize;
  const carRentalCents = car.totalPriceCents;
  const imageUrl = await searchUnsplashImage(idea.imageSearchTerm);

  const [row] = await db
    .insert(tripIdeas)
    .values({
      tripId,
      title: idea.title,
      description: idea.description,
      flightCents,
      hotelCents,
      carRentalCents,
      imageSearchTerm: idea.imageSearchTerm,
      imageUrl,
      flightPaymentUrl: flight.paymentUrl,
      hotelPaymentUrl: hotel.hotelPaymentUrl,
      carPaymentUrl: car.paymentUrl,
    })
    .returning();

  return row;
}

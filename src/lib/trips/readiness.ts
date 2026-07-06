import { and, eq } from "drizzle-orm";
import { db } from "@/lib/db";
import {
  conflictEvents,
  tripMembers,
  tripRecommendations,
  userPrompts,
  trips,
} from "@/lib/db/schema";

export async function checkTripReadiness(tripId: string) {
  const [trip] = await db.select().from(trips).where(eq(trips.id, tripId)).limit(1);
  if (!trip) return { ready: false, reason: "Trip not found" };

  const members = await db
    .select()
    .from(tripMembers)
    .where(
      and(eq(tripMembers.tripId, tripId), eq(tripMembers.status, "accepted")),
    );

  if (members.length === 0) {
    return { ready: false, reason: "No accepted members" };
  }

  const openPrompts = await db
    .select()
    .from(userPrompts)
    .where(
      and(eq(userPrompts.tripId, tripId), eq(userPrompts.status, "open")),
    );

  const deadlinePassed =
    trip.bookingDeadline && trip.bookingDeadline < new Date();

  if (openPrompts.length > 0 && !deadlinePassed) {
    return { ready: false, reason: "Open follow-up prompts remain" };
  }

  const openConflicts = await db
    .select()
    .from(conflictEvents)
    .where(
      and(
        eq(conflictEvents.tripId, tripId),
        eq(conflictEvents.status, "open"),
      ),
    );

  if (openConflicts.length > 0 && !deadlinePassed) {
    return { ready: false, reason: "Unresolved conflicts remain" };
  }

  const existing = await db
    .select()
    .from(tripRecommendations)
    .where(eq(tripRecommendations.tripId, tripId));

  return {
    ready: true,
    reason: "All inputs collected",
    hasRecommendations: existing.length > 0,
    members,
    trip,
  };
}

export async function expireStalePrompts(tripId: string) {
  const [trip] = await db.select().from(trips).where(eq(trips.id, tripId)).limit(1);
  if (!trip) return;

  const now = new Date();
  const openPrompts = await db
    .select()
    .from(userPrompts)
    .where(
      and(eq(userPrompts.tripId, tripId), eq(userPrompts.status, "open")),
    );

  for (const prompt of openPrompts) {
    const expired =
      (prompt.expiresAt && prompt.expiresAt < now) ||
      (trip.bookingDeadline && trip.bookingDeadline < now);

    if (expired) {
      await db
        .update(userPrompts)
        .set({ status: "expired" })
        .where(eq(userPrompts.id, prompt.id));
    }
  }
}

import "server-only";

import { and, count, eq } from "drizzle-orm";
import { db } from "@/lib/db";
import {
  conflictEvents,
  tripIdeas,
  tripMembers,
  tripRecommendations,
  trips,
  users,
} from "@/lib/db/schema";

export async function getTripStatusOverview(tripId: string) {
  const [trip] = await db.select().from(trips).where(eq(trips.id, tripId)).limit(1);
  if (!trip) throw new Error("Trip not found");

  const members = await db
    .select({ member: tripMembers, user: users })
    .from(tripMembers)
    .innerJoin(users, eq(tripMembers.userId, users.id))
    .where(eq(tripMembers.tripId, tripId));

  const accepted = members.filter((m) => m.member.status === "accepted");

  const [openConflictRow] = await db
    .select({ value: count() })
    .from(conflictEvents)
    .where(
      and(eq(conflictEvents.tripId, tripId), eq(conflictEvents.status, "open")),
    );

  const [ideaRow] = await db
    .select({ value: count() })
    .from(tripIdeas)
    .where(eq(tripIdeas.tripId, tripId));

  const [recRow] = await db
    .select({ value: count() })
    .from(tripRecommendations)
    .where(eq(tripRecommendations.tripId, tripId));

  return {
    title: trip.title,
    status: trip.status,
    bookingDeadline: trip.bookingDeadline?.toISOString() ?? null,
    acceptedMemberCount: accepted.length,
    pendingMemberCount: members.filter((m) => m.member.status === "pending").length,
    membersNeedingInput: accepted.filter((m) => !m.member.onboardingComplete).length,
    openConflictCount: openConflictRow?.value ?? 0,
    tripIdeaCount: ideaRow?.value ?? 0,
    recommendationCount: recRow?.value ?? 0,
  };
}

export async function getOpenConflictsForTrip(tripId: string) {
  return db
    .select({
      id: conflictEvents.id,
      type: conflictEvents.type,
      summary: conflictEvents.summary,
      status: conflictEvents.status,
      participants: conflictEvents.participants,
      detectedAt: conflictEvents.detectedAt,
    })
    .from(conflictEvents)
    .where(
      and(eq(conflictEvents.tripId, tripId), eq(conflictEvents.status, "open")),
    );
}

export async function getParticipantsStatus(tripId: string) {
  const rows = await db
    .select({ member: tripMembers, user: users })
    .from(tripMembers)
    .innerJoin(users, eq(tripMembers.userId, users.id))
    .where(
      and(eq(tripMembers.tripId, tripId), eq(tripMembers.status, "accepted")),
    );

  return rows.map(({ member, user }) => ({
    name: user.name,
    email: user.email,
    onboardingComplete: member.onboardingComplete,
    hasBudget: member.budgetCents != null && member.budgetCents > 0,
    availabilityRangeCount: member.availability?.ranges?.length ?? 0,
    mustHave: member.preferences?.mustHave ?? [],
    shouldHave: member.preferences?.shouldHave ?? [],
    wontHave: member.preferences?.wontHave ?? [],
    pace: member.preferences?.pace ?? null,
  }));
}

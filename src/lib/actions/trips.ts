"use server";

import { auth } from "@/auth";
import { and, desc, eq, inArray, ne, or } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import {
  tripMembers,
  trips,
  users,
  userPrompts,
} from "@/lib/db/schema";

async function requireUser() {
  const session = await auth();
  if (!session?.user?.id) throw new Error("Unauthorized");
  return session.user;
}

export async function createTrip(formData: FormData) {
  const user = await requireUser();
  const title = String(formData.get("title") ?? "").trim();
  const deadlineStr = String(formData.get("bookingDeadline") ?? "");
  const inviteEmailsRaw = String(formData.get("inviteEmails") ?? "");

  if (!title) return { error: "Title is required." };

  const bookingDeadline = deadlineStr ? new Date(deadlineStr) : null;

  const [trip] = await db
    .insert(trips)
    .values({
      title,
      ownerId: user.id,
      bookingDeadline,
      status: "collecting",
    })
    .returning();

  await db.insert(tripMembers).values({
    tripId: trip.id,
    userId: user.id,
    status: "accepted",
    role: "owner",
  });

  const emails = inviteEmailsRaw
    .split(/[,\n;]+/)
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);

  const notFound: string[] = [];
  for (const email of emails) {
    if (email === user.email) continue;
    const [found] = await db
      .select()
      .from(users)
      .where(eq(users.email, email))
      .limit(1);
    if (!found) {
      notFound.push(email);
      continue;
    }
    await db
      .insert(tripMembers)
      .values({ tripId: trip.id, userId: found.id, status: "pending" })
      .onConflictDoNothing();
  }

  revalidatePath("/dashboard");
  redirect(`/trips/${trip.id}`);
}

export async function updateTrip(tripId: string, formData: FormData) {
  const user = await requireUser();
  await assertTripAccess(tripId, user.id, true);

  const title = String(formData.get("title") ?? "").trim();
  const deadlineStr = String(formData.get("bookingDeadline") ?? "");

  await db
    .update(trips)
    .set({
      title,
      bookingDeadline: deadlineStr ? new Date(deadlineStr) : null,
    })
    .where(eq(trips.id, tripId));

  const inviteEmailsRaw = String(formData.get("inviteEmails") ?? "");
  const emails = inviteEmailsRaw
    .split(/[,\n;]+/)
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);

  const notFound: string[] = [];
  for (const email of emails) {
    const [found] = await db
      .select()
      .from(users)
      .where(eq(users.email, email))
      .limit(1);
    if (!found) {
      notFound.push(email);
      continue;
    }
    await db
      .insert(tripMembers)
      .values({ tripId, userId: found.id, status: "pending" })
      .onConflictDoNothing();
  }

  revalidatePath(`/trips/${tripId}`);
  revalidatePath(`/trips/${tripId}/settings`);
  return { success: true, notFound };
}

export async function respondToInvite(tripId: string, accept: boolean) {
  const user = await requireUser();

  await db
    .update(tripMembers)
    .set({ status: accept ? "accepted" : "rejected" })
    .where(
      and(
        eq(tripMembers.tripId, tripId),
        eq(tripMembers.userId, user.id),
        eq(tripMembers.status, "pending"),
      ),
    );

  revalidatePath("/dashboard");
  if (accept) redirect(`/trips/${tripId}`);
}

export async function removeTripMember(tripId: string, memberUserId: string) {
  const user = await requireUser();

  const [trip] = await db
    .select()
    .from(trips)
    .where(eq(trips.id, tripId))
    .limit(1);

  if (!trip) return { error: "Trip not found." };
  if (trip.ownerId !== user.id) {
    return { error: "Only the trip owner can remove members." };
  }
  if (memberUserId === user.id) {
    return { error: "You cannot remove yourself from the trip." };
  }

  const [member] = await db
    .select()
    .from(tripMembers)
    .where(
      and(
        eq(tripMembers.tripId, tripId),
        eq(tripMembers.userId, memberUserId),
      ),
    )
    .limit(1);

  if (!member) return { error: "Member not found." };

  await db
    .delete(tripMembers)
    .where(
      and(
        eq(tripMembers.tripId, tripId),
        eq(tripMembers.userId, memberUserId),
      ),
    );

  revalidatePath(`/trips/${tripId}`);
  revalidatePath(`/trips/${tripId}/settings`);
  revalidatePath("/dashboard");
  return { success: true };
}

export async function deleteTrip(tripId: string) {
  const user = await requireUser();

  const [trip] = await db
    .select()
    .from(trips)
    .where(eq(trips.id, tripId))
    .limit(1);

  if (!trip) return { error: "Trip not found." };
  if (trip.ownerId !== user.id) {
    return { error: "Only the trip owner can delete this trip." };
  }

  await db.delete(trips).where(eq(trips.id, tripId));

  revalidatePath("/dashboard");
  redirect("/dashboard");
}

async function assertTripAccess(
  tripId: string,
  userId: string,
  ownerOnly = false,
) {
  const [trip] = await db.select().from(trips).where(eq(trips.id, tripId)).limit(1);
  if (!trip) throw new Error("Trip not found");
  if (ownerOnly && trip.ownerId !== userId) throw new Error("Forbidden");

  const [member] = await db
    .select()
    .from(tripMembers)
    .where(
      and(
        eq(tripMembers.tripId, tripId),
        eq(tripMembers.userId, userId),
        eq(tripMembers.status, "accepted"),
      ),
    )
    .limit(1);

  if (!member && trip.ownerId !== userId) throw new Error("Forbidden");
  return trip;
}

export async function getDashboardData() {
  const user = await requireUser();

  const memberships = await db
    .select({
      trip: trips,
      member: tripMembers,
      ownerName: users.name,
    })
    .from(tripMembers)
    .innerJoin(trips, eq(tripMembers.tripId, trips.id))
    .innerJoin(users, eq(trips.ownerId, users.id))
    .where(eq(tripMembers.userId, user.id))
    .orderBy(desc(trips.createdAt));

  const pendingInvites = memberships.filter(
    (m) => m.member.status === "pending",
  );
  const activeTrips = memberships.filter(
    (m) => m.member.status === "accepted",
  );

  return { user, pendingInvites, activeTrips };
}

export async function getTripWithMembers(tripId: string) {
  const user = await requireUser();
  await assertTripAccess(tripId, user.id);

  const [trip] = await db.select().from(trips).where(eq(trips.id, tripId)).limit(1);
  if (!trip) throw new Error("Trip not found");

  const members = await db
    .select({
      member: tripMembers,
      user: users,
    })
    .from(tripMembers)
    .innerJoin(users, eq(tripMembers.userId, users.id))
    .where(eq(tripMembers.tripId, tripId));

  const [owner] = await db
    .select()
    .from(users)
    .where(eq(users.id, trip.ownerId))
    .limit(1);

  return { trip, members, owner, currentUserId: user.id };
}

export async function getOpenPromptCount(
  userId: string,
  options?: { excludeTripId?: string },
) {
  const conditions = [
    eq(userPrompts.toUserId, userId),
    eq(userPrompts.status, "open"),
  ];
  if (options?.excludeTripId) {
    conditions.push(ne(userPrompts.tripId, options.excludeTripId));
  }

  const rows = await db
    .select({ id: userPrompts.id })
    .from(userPrompts)
    .where(and(...conditions));
  return rows.length;
}

export async function updateMemberProfile(
  tripId: string,
  data: {
    budgetCents?: number;
    preferences?: Record<string, unknown>;
    availability?: { ranges: Array<{ start: string; end: string }> };
    onboardingComplete?: boolean;
  },
) {
  const user = await requireUser();
  await assertTripAccess(tripId, user.id);

  await db
    .update(tripMembers)
    .set({
      budgetCents: data.budgetCents,
      preferences: data.preferences as typeof tripMembers.$inferInsert.preferences,
      availability: data.availability as typeof tripMembers.$inferInsert.availability,
      onboardingComplete: data.onboardingComplete,
    })
    .where(
      and(eq(tripMembers.tripId, tripId), eq(tripMembers.userId, user.id)),
    );

  revalidatePath(`/trips/${tripId}`);
}

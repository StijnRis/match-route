"use server";

import { and, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { auth } from "@/auth";
import { db } from "@/lib/db";
import { tripIdeas, tripIdeaVotes, tripMembers } from "@/lib/db/schema";
import { generateTripIdeas } from "@/lib/trips/ideas";

async function assertMember(tripId: string, userId: string) {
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

  if (!member) throw new Error("Forbidden");
}

export async function generateTripIdeasAction(tripId: string) {
  const session = await auth();
  if (!session?.user?.id) throw new Error("Unauthorized");

  await assertMember(tripId, session.user.id);

  const members = await db
    .select()
    .from(tripMembers)
    .where(
      and(eq(tripMembers.tripId, tripId), eq(tripMembers.status, "accepted")),
    );

  await generateTripIdeas(tripId, Math.max(members.length, 1));
  revalidatePath(`/trips/${tripId}`);
  return { success: true };
}

export async function voteTripIdea(
  tripId: string,
  ideaId: string,
  liked: boolean | null,
) {
  const session = await auth();
  if (!session?.user?.id) throw new Error("Unauthorized");

  await assertMember(tripId, session.user.id);

  const [idea] = await db
    .select()
    .from(tripIdeas)
    .where(and(eq(tripIdeas.id, ideaId), eq(tripIdeas.tripId, tripId)))
    .limit(1);

  if (!idea) throw new Error("Idea not found");

  if (liked === null) {
    await db
      .delete(tripIdeaVotes)
      .where(
        and(
          eq(tripIdeaVotes.ideaId, ideaId),
          eq(tripIdeaVotes.userId, session.user.id),
        ),
      );
  } else {
    await db
      .delete(tripIdeaVotes)
      .where(
        and(
          eq(tripIdeaVotes.ideaId, ideaId),
          eq(tripIdeaVotes.userId, session.user.id),
        ),
      );
    await db.insert(tripIdeaVotes).values({
      ideaId,
      userId: session.user.id,
      liked,
    });
  }

  revalidatePath(`/trips/${tripId}`);
  return { success: true };
}

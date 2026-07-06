"use server";

import { auth } from "@/auth";
import { and, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { interactionResponses, tripMembers } from "@/lib/db/schema";

export async function saveInteraction(
  tripId: string,
  kind: string,
  payload: Record<string, unknown>,
) {
  const session = await auth();
  if (!session?.user?.id) throw new Error("Unauthorized");

  const [member] = await db
    .select()
    .from(tripMembers)
    .where(
      and(
        eq(tripMembers.tripId, tripId),
        eq(tripMembers.userId, session.user.id),
      ),
    )
    .limit(1);

  if (!member) throw new Error("Forbidden");

  await db.insert(interactionResponses).values({
    tripId,
    userId: session.user.id,
    kind,
    payload,
  });

  revalidatePath(`/trips/${tripId}`);
}

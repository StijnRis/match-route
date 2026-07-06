"use server";

import { auth } from "@/auth";
import { and, asc, eq, inArray } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { chatMessages, tripMembers } from "@/lib/db/schema";

async function requireTripMember(tripId: string, userId: string) {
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

export async function deleteChatMessage(tripId: string, messageId: string) {
  const session = await auth();
  if (!session?.user?.id) return { error: "Unauthorized" };

  try {
    await requireTripMember(tripId, session.user.id);
  } catch {
    return { error: "Forbidden" };
  }

  const rows = await db
    .select()
    .from(chatMessages)
    .where(
      and(
        eq(chatMessages.tripId, tripId),
        eq(chatMessages.userId, session.user.id),
      ),
    )
    .orderBy(asc(chatMessages.createdAt));

  const index = rows.findIndex((row) => row.id === messageId);
  if (index < 0) return { error: "Message not found" };

  const target = rows[index];
  const idsToDelete = [target.id];

  if (target.role === "user") {
    const next = rows[index + 1];
    if (next?.role === "assistant") {
      idsToDelete.push(next.id);
    }
  }

  await db
    .delete(chatMessages)
    .where(inArray(chatMessages.id, idsToDelete));

  revalidatePath(`/trips/${tripId}`);

  return { deletedIds: idsToDelete };
}

import { eq, inArray } from "drizzle-orm";
import { db } from "@/lib/db";
import { tripIdeas, tripIdeaVotes } from "@/lib/db/schema";

export async function getTripIdeasForTrip(
  tripId: string,
  userId?: string,
) {
  const ideas = await db
    .select()
    .from(tripIdeas)
    .where(eq(tripIdeas.tripId, tripId))
    .orderBy(tripIdeas.createdAt);

  if (ideas.length === 0) return [];

  const ideaIds = ideas.map((i) => i.id);
  const allVotes = await db
    .select()
    .from(tripIdeaVotes)
    .where(inArray(tripIdeaVotes.ideaId, ideaIds));

  return ideas.map((idea) => {
    const ideaVotes = allVotes.filter((v) => v.ideaId === idea.id);
    const userVote =
      userId != null
        ? (ideaVotes.find((v) => v.userId === userId)?.liked ?? null)
        : null;

    return {
      ...idea,
      userVote,
      likeCount: ideaVotes.filter((v) => v.liked).length,
      dislikeCount: ideaVotes.filter((v) => !v.liked).length,
    };
  });
}

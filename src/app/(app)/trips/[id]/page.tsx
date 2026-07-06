import { notFound } from "next/navigation";
import { and, asc, eq } from "drizzle-orm";
import { TripHeader } from "@/components/layout/trip-header";
import { OverviewPanel } from "@/components/trip/overview-panel";
import { ChatPanel } from "@/components/chat/chat-panel";
import { TripChatBridgeProvider } from "@/components/trip/trip-chat-bridge";
import { getOpenPromptCount, getTripWithMembers } from "@/lib/actions/trips";
import { auth } from "@/auth";
import { dbMessagesToUIMessages } from "@/lib/chat/history";
import { ensureWelcomeMessage } from "@/lib/ai/welcome";
import { getTripIdeasForTrip } from "@/lib/trips/idea-queries";
import { db } from "@/lib/db";
import { chatMessages, tripRecommendations } from "@/lib/db/schema";

export default async function TripPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const session = await auth();

  const data = await getTripWithMembers(id).catch(() => null);
  if (!data) notFound();

  const { trip, members } = data;

  const recommendations = await db
    .select()
    .from(tripRecommendations)
    .where(eq(tripRecommendations.tripId, id))
    .orderBy(asc(tripRecommendations.rank));

  const tripIdeas = await getTripIdeasForTrip(id, session?.user?.id);

  const acceptedCount = members.filter(
    (m) => m.member.status === "accepted",
  ).length;

  const chatMembers = members
    .filter((m) => m.member.status === "accepted")
    .map((m) => ({
      name: m.user.name,
      budgetCents: m.member.budgetCents,
      ranges: m.member.availability?.ranges ?? [],
    }));

  const promptCount =
    session?.user?.id
      ? await getOpenPromptCount(session.user.id, { excludeTripId: id })
      : 0;

  let historyRows =
    session?.user?.id
      ? await db
          .select()
          .from(chatMessages)
          .where(
            and(
              eq(chatMessages.tripId, id),
              eq(chatMessages.userId, session.user.id),
            ),
          )
          .orderBy(asc(chatMessages.createdAt))
      : [];

  if (historyRows.length === 0 && session?.user?.id) {
    try {
      await ensureWelcomeMessage(id, session.user.id);
      historyRows = await db
        .select()
        .from(chatMessages)
        .where(
          and(
            eq(chatMessages.tripId, id),
            eq(chatMessages.userId, session.user.id),
          ),
        )
        .orderBy(asc(chatMessages.createdAt));
    } catch (e) {
      console.error("[trip] welcome generation failed", e);
    }
  }

  const initialMessages = dbMessagesToUIMessages(historyRows);

  return (
    <div className="flex h-screen flex-col bg-zinc-50">
      <TripHeader
        tripId={id}
        tripTitle={trip.title}
        activeTab="overview"
        promptCount={promptCount}
      />
      <div className="grid min-h-0 flex-1 grid-cols-1 xl:grid-cols-2">
        <TripChatBridgeProvider>
          <OverviewPanel
            trip={trip}
            members={members}
            recommendations={recommendations}
            tripIdeas={tripIdeas}
            groupSize={acceptedCount}
          />
          <ChatPanel
            tripId={id}
            members={chatMembers}
            initialMessages={initialMessages}
          />
        </TripChatBridgeProvider>
      </div>
    </div>
  );
}

import { notFound } from "next/navigation";
import { TripHeader } from "@/components/layout/trip-header";
import { TripForm } from "@/components/trip/trip-form";
import { getOpenPromptCount, getTripWithMembers } from "@/lib/actions/trips";
import { auth } from "@/auth";

export default async function TripSettingsPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const session = await auth();

  const { trip, members, owner } = await getTripWithMembers(id).catch(() => {
    notFound();
    return null!;
  });

  if (!trip) notFound();

  const isOwner = session?.user?.id === trip.ownerId;

  const promptCount =
    session?.user?.id ? await getOpenPromptCount(session.user.id) : 0;

  return (
    <div className="min-h-screen bg-zinc-50">
      <TripHeader
        tripId={id}
        tripTitle={trip.title}
        activeTab="settings"
        promptCount={promptCount}
      />
      <main className="p-6">
        <TripForm
          mode="edit"
          trip={{
            id: trip.id,
            title: trip.title,
            bookingDeadline: trip.bookingDeadline,
          }}
          owner={{ name: owner.name, email: owner.email }}
          isOwner={isOwner}
          members={members.map((m) => ({
            userId: m.user.id,
            email: m.user.email,
            name: m.user.name,
            status: m.member.status,
            role: m.member.role,
          }))}
        />
      </main>
    </div>
  );
}

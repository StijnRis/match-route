import Link from "next/link";
import { AppHeader } from "@/components/layout/app-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  getDashboardData,
  getOpenPromptCount,
  respondToInvite,
} from "@/lib/actions/trips";
import { auth } from "@/auth";

export default async function DashboardPage() {
  const session = await auth();
  const { pendingInvites, activeTrips } = await getDashboardData();
  const promptCount = session?.user?.id
    ? await getOpenPromptCount(session.user.id)
    : 0;

  return (
    <div className="min-h-screen bg-zinc-50">
      <AppHeader promptCount={promptCount} />
      <main className="mx-auto max-w-5xl space-y-8 p-6">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-bold">Your trips</h1>
            <p className="text-zinc-500">
              Coordinate vacations with your group.
            </p>
          </div>
          <Button asChild>
            <Link href="/trips/new">New trip</Link>
          </Button>
        </div>

        {pendingInvites.length > 0 && (
          <section className="space-y-3">
            <h2 className="font-semibold">Pending invitations</h2>
            {pendingInvites.map(({ trip, ownerName, member }) => (
              <Card key={trip.id}>
                <CardHeader className="pb-2">
                  <CardTitle className="text-lg">{trip.title}</CardTitle>
                  <CardDescription>Invited by {ownerName}</CardDescription>
                </CardHeader>
                <CardContent className="flex gap-2">
                  <form
                    action={async () => {
                      "use server";
                      await respondToInvite(trip.id, true);
                    }}
                  >
                    <Button type="submit" size="sm">
                      Accept
                    </Button>
                  </form>
                  <form
                    action={async () => {
                      "use server";
                      await respondToInvite(trip.id, false);
                    }}
                  >
                    <Button type="submit" size="sm" variant="outline">
                      Reject
                    </Button>
                  </form>
                </CardContent>
              </Card>
            ))}
          </section>
        )}

        <section className="space-y-3">
          <h2 className="font-semibold">Active trips</h2>
          {activeTrips.length === 0 ? (
            <p className="text-sm text-zinc-500">
              No trips yet. Create one and invite your friends!
            </p>
          ) : (
            <div className="grid gap-4 sm:grid-cols-2">
              {activeTrips.map(({ trip, ownerName }) => (
                <Link key={trip.id} href={`/trips/${trip.id}`}>
                  <Card className="transition-shadow hover:shadow-md">
                    <CardHeader>
                      <div className="flex items-start justify-between">
                        <CardTitle className="text-lg">{trip.title}</CardTitle>
                        <Badge variant="secondary">{trip.status}</Badge>
                      </div>
                      <CardDescription>Owner: {ownerName}</CardDescription>
                    </CardHeader>
                    <CardContent className="text-sm text-zinc-500">
                      Deadline:{" "}
                      {trip.bookingDeadline
                        ? trip.bookingDeadline.toLocaleDateString()
                        : "Not set"}
                    </CardContent>
                  </Card>
                </Link>
              ))}
            </div>
          )}
        </section>
      </main>
    </div>
  );
}

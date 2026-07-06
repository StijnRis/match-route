import { notFound } from "next/navigation";
import { asc, eq } from "drizzle-orm";
import { TripHeader } from "@/components/layout/trip-header";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { getOpenPromptCount, getTripWithMembers } from "@/lib/actions/trips";
import { auth } from "@/auth";
import { db } from "@/lib/db";
import { conflictActions, conflictEvents, users } from "@/lib/db/schema";
import {
  formatConflictActionLabel,
  formatConflictActionText,
} from "@/lib/trips/conflict-display";

export default async function ConflictsPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const session = await auth();

  const tripData = await getTripWithMembers(id).catch(() => null);
  if (!tripData) notFound();

  const promptCount =
    session?.user?.id ? await getOpenPromptCount(session.user.id) : 0;

  const conflicts = await db
    .select()
    .from(conflictEvents)
    .where(eq(conflictEvents.tripId, id))
    .orderBy(asc(conflictEvents.detectedAt));

  const timeline = await Promise.all(
    conflicts.map(async (conflict) => {
      const actions = await db
        .select({
          action: conflictActions,
          actor: users,
        })
        .from(conflictActions)
        .leftJoin(users, eq(conflictActions.actorId, users.id))
        .where(eq(conflictActions.conflictId, conflict.id))
        .orderBy(asc(conflictActions.createdAt));

      return { conflict, actions };
    }),
  );

  return (
    <div className="min-h-screen bg-zinc-50">
      <TripHeader
        tripId={id}
        tripTitle={tripData.trip.title}
        activeTab="conflicts"
        promptCount={promptCount}
      />
      <main className="mx-auto max-w-3xl space-y-6 p-6">
        <div>
          <h1 className="text-2xl font-bold">Conflict timeline</h1>
          <p className="text-zinc-500">
            All detected conflicts, actions taken, and resolutions for this trip.
          </p>
        </div>

        {timeline.length === 0 ? (
          <p className="text-sm text-zinc-500">No conflicts recorded yet.</p>
        ) : (
          <div className="relative space-y-6 border-l-2 border-zinc-200 pl-6">
            {timeline.map(({ conflict, actions }) => (
              <div key={conflict.id} className="relative space-y-3">
                <span className="absolute -left-[31px] top-1 h-4 w-4 rounded-full border-2 border-white bg-zinc-400" />
                <Card>
                  <CardContent className="space-y-3 pt-4">
                    <div className="flex items-center gap-2">
                      <Badge
                        variant={
                          conflict.status === "resolved" ? "success" : "warning"
                        }
                      >
                        {conflict.status}
                      </Badge>
                      <span className="text-xs text-zinc-500">
                        {conflict.detectedAt.toLocaleString()}
                      </span>
                    </div>
                    <p className="font-medium">{conflict.summary}</p>
                    <p className="text-xs uppercase text-zinc-400">
                      {conflict.type}
                    </p>

                    <div className="space-y-2 border-t pt-3">
                      {actions.map(({ action, actor }) => {
                        const actionText = formatConflictActionText(
                          action.actionType,
                          action.payload as Record<string, unknown> | null,
                        );
                        if (!actionText) return null;

                        return (
                          <div
                            key={action.id}
                            className="rounded-lg bg-zinc-50 p-3 text-sm"
                          >
                            <p className="font-medium text-zinc-700">
                              {formatConflictActionLabel(action.actionType)}
                            </p>
                            <p className="text-zinc-600">{actionText}</p>
                            <p className="mt-1 text-xs text-zinc-400">
                              {actor?.name ?? "System"} ·{" "}
                              {action.createdAt.toLocaleString()}
                            </p>
                          </div>
                        );
                      })}
                    </div>

                    {conflict.resolution && (
                      <div className="rounded-lg bg-emerald-50 p-3 text-sm text-emerald-800">
                        Resolved:{" "}
                        {(conflict.resolution as { text?: string }).text ??
                          JSON.stringify(conflict.resolution)}
                      </div>
                    )}
                  </CardContent>
                </Card>
              </div>
            ))}
          </div>
        )}
      </main>
    </div>
  );
}

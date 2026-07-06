"use client";

import { useActionState, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { createTrip, deleteTrip, removeTripMember, updateTrip } from "@/lib/actions/trips";

type MemberInfo = {
  userId: string;
  email: string;
  name: string;
  status: string;
  role: string;
};

type TripFormProps = {
  mode: "create" | "edit";
  trip?: {
    id: string;
    title: string;
    bookingDeadline: Date | null;
  };
  owner?: { name: string; email: string };
  members?: MemberInfo[];
  isOwner?: boolean;
};

function RemoveMemberButton({
  tripId,
  member,
}: {
  tripId: string;
  member: MemberInfo;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  return (
    <div className="flex items-center gap-1">
      {error && <span className="text-xs text-red-600">{error}</span>}
      <Button
        type="button"
        variant="ghost"
        size="icon"
        className="h-7 w-7 text-zinc-400 hover:text-red-600"
        disabled={pending}
        aria-label={`Remove ${member.name}`}
        title={`Remove ${member.name}`}
        onClick={() => {
          setError(null);
          startTransition(async () => {
            const result = await removeTripMember(tripId, member.userId);
            if (result?.error) {
              setError(result.error);
              return;
            }
            router.refresh();
          });
        }}
      >
        <X className="h-4 w-4" />
      </Button>
    </div>
  );
}

function DeleteTripButton({ tripId, tripTitle }: { tripId: string; tripTitle: string }) {
  const [state, formAction, pending] = useActionState(
    async (_prev: { error?: string } | null) => {
      const result = await deleteTrip(tripId);
      return result ?? null;
    },
    null,
  );
  const [confirming, setConfirming] = useState(false);

  if (!confirming) {
    return (
      <Button
        type="button"
        variant="destructive"
        onClick={() => setConfirming(true)}
      >
        Delete trip
      </Button>
    );
  }

  return (
    <div className="space-y-2">
      <p className="text-sm text-red-700">
        Permanently delete &quot;{tripTitle}&quot;? This removes all chat history,
        ideas, conflicts, and member data for this trip.
      </p>
      {state?.error && <p className="text-sm text-red-600">{state.error}</p>}
      <div className="flex gap-2">
        <form action={formAction}>
          <Button type="submit" variant="destructive" disabled={pending}>
            {pending ? "Deleting…" : "Yes, delete permanently"}
          </Button>
        </form>
        <Button
          type="button"
          variant="outline"
          disabled={pending}
          onClick={() => setConfirming(false)}
        >
          Cancel
        </Button>
      </div>
    </div>
  );
}

export function TripForm({
  mode,
  trip,
  owner,
  members = [],
  isOwner = false,
}: TripFormProps) {
  const [editState, editAction, editPending] = useActionState(
    async (_prev: { notFound?: string[] } | null, formData: FormData) => {
      if (!trip) return null;
      return updateTrip(trip.id, formData);
    },
    null,
  );

  const isEdit = mode === "edit";

  return (
    <>
    <Card className="mx-auto max-w-2xl">
      <CardHeader>
        <CardTitle>{isEdit ? "Trip settings" : "Create a new trip"}</CardTitle>
      </CardHeader>
      <CardContent>
        <form
          action={isEdit ? editAction : createTrip}
          className="space-y-4"
        >
          <div className="space-y-2">
            <Label htmlFor="title">Title</Label>
            <Input
              id="title"
              name="title"
              defaultValue={trip?.title ?? ""}
              placeholder="Summer getaway 2026"
              required
            />
          </div>

          {isEdit && owner && (
            <div className="space-y-2">
              <Label>Owner</Label>
              <p className="text-sm text-zinc-600">
                {owner.name} ({owner.email})
              </p>
            </div>
          )}

          <div className="space-y-2">
            <Label htmlFor="bookingDeadline">Booking deadline</Label>
            <Input
              id="bookingDeadline"
              name="bookingDeadline"
              type="date"
              defaultValue={
                trip?.bookingDeadline
                  ? trip.bookingDeadline.toISOString().slice(0, 10)
                  : ""
              }
            />
          </div>

          {isEdit && members.length > 0 && (
            <div className="space-y-2">
              <Label>Members</Label>
              <ul className="space-y-1">
                {members.map((m) => (
                  <li
                    key={m.userId}
                    className="flex items-center justify-between gap-2 text-sm"
                  >
                    <div className="flex min-w-0 flex-wrap items-center gap-2">
                      <span className="truncate">
                        {m.name} ({m.email})
                      </span>
                      {m.role === "owner" && (
                        <Badge variant="secondary">Owner</Badge>
                      )}
                      <Badge
                        variant={
                          m.status === "accepted"
                            ? "success"
                            : m.status === "rejected"
                              ? "destructive"
                              : "warning"
                        }
                      >
                        {m.status}
                      </Badge>
                    </div>
                    {isOwner && m.role !== "owner" && trip && (
                      <RemoveMemberButton tripId={trip.id} member={m} />
                    )}
                  </li>
                ))}
              </ul>
            </div>
          )}

          <div className="space-y-2">
            <Label htmlFor="inviteEmails">
              {isEdit ? "Invite more people (emails)" : "Invite people (emails)"}
            </Label>
            <Textarea
              id="inviteEmails"
              name="inviteEmails"
              placeholder="alice@example.com, bob@example.com"
              rows={3}
            />
            <p className="text-xs text-zinc-500">
              Users must already have an account. No emails are sent — invites
              appear on their dashboard.
            </p>
          </div>

          {editState?.notFound && editState.notFound.length > 0 && (
            <p className="text-sm text-amber-700">
              Not registered yet: {editState.notFound.join(", ")} — ask them to
              sign up first.
            </p>
          )}

          <div className="flex gap-2">
            <Button type="submit" disabled={editPending}>
              {isEdit ? "Save changes" : "Create trip"}
            </Button>
            {isEdit && trip && (
              <Button variant="outline" asChild>
                <Link href={`/trips/${trip.id}`}>Back to trip</Link>
              </Button>
            )}
          </div>
        </form>
      </CardContent>
    </Card>

    {isEdit && isOwner && trip && (
      <Card className="mx-auto mt-6 max-w-2xl border-red-200">
        <CardHeader>
          <CardTitle className="text-base text-red-700">Danger zone</CardTitle>
        </CardHeader>
        <CardContent>
          <DeleteTripButton tripId={trip.id} tripTitle={trip.title} />
        </CardContent>
      </Card>
    )}
  </>
  );
}

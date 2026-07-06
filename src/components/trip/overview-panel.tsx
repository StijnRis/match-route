import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ConsensusCalendar } from "@/components/generative/consensus-calendar";
import { BudgetThermometer } from "@/components/generative/budget-thermometer";
import { TripIdeasPanel } from "@/components/trip/trip-ideas-panel";
import { UserAvatar } from "@/components/ui/user-avatar";
import { formatCurrency } from "@/lib/utils";
import type { Trip, TripIdea, TripMember, User } from "@/lib/db/schema";

type MemberRow = {
  member: TripMember;
  user: User;
};

type IdeaWithVote = TripIdea & {
  userVote: boolean | null;
  likeCount: number;
  dislikeCount: number;
};

export function OverviewPanel({
  trip,
  members,
  recommendations,
  tripIdeas,
  groupSize,
}: {
  trip: Trip;
  members: MemberRow[];
  recommendations: Array<{
    id: string;
    rank: number;
    title: string;
    summary: string;
    estimatedCostCents: number | null;
    routestackLinks: { hotelPaymentUrl?: string } | null;
  }>;
  tripIdeas: IdeaWithVote[];
  groupSize: number;
}) {
  const accepted = members.filter((m) => m.member.status === "accepted");

  const calendarMembers = accepted.map((m) => ({
    name: m.user.name,
    ranges: m.member.availability?.ranges ?? [],
  }));

  const memberBudgets = accepted.map((m) => ({
    name: m.user.name,
    cents: m.member.budgetCents,
  }));

  const statusLabel: Record<string, string> = {
    draft: "Draft",
    collecting: "Collecting preferences",
    planning: "Planning",
    ready: "Recommendations ready",
    booked: "Booked",
  };

  return (
    <div className="h-full min-h-0 overflow-y-auto space-y-4 p-3 sm:space-y-6 sm:p-4 lg:p-6">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0">
          <h1 className="truncate text-xl font-bold sm:text-2xl">{trip.title}</h1>
          <p className="text-sm text-zinc-500">
            Deadline:{" "}
            {trip.bookingDeadline
              ? trip.bookingDeadline.toLocaleDateString()
              : "Not set"}
          </p>
        </div>
        <Badge variant={trip.status === "ready" ? "success" : "secondary"}>
          {statusLabel[trip.status] ?? trip.status}
        </Badge>
      </div>

      <section className="space-y-3">
        <h2 className="font-semibold">Group members</h2>
        <div className="grid gap-3 grid-cols-1 sm:grid-cols-2">
          {accepted.map(({ member, user }) => (
            <Card key={member.id}>
              <CardHeader className="pb-2">
                <div className="flex items-center gap-3">
                  <UserAvatar
                    userId={user.id}
                    name={user.name}
                    avatarUrl={user.avatarUrl}
                    size={36}
                  />
                  <CardTitle className="text-base">{user.name}</CardTitle>
                </div>
              </CardHeader>
              <CardContent className="space-y-1 text-sm text-zinc-600">
                <p>
                  Budget:{" "}
                  {member.budgetCents
                    ? formatCurrency(member.budgetCents)
                    : "Not set"}
                </p>
                <p>
                  Must have:{" "}
                  {member.preferences?.mustHave?.join(", ") || "—"}
                </p>
                <p>
                  Should have:{" "}
                  {member.preferences?.shouldHave?.join(", ") || "—"}
                </p>
                <p>Pace: {member.preferences?.pace || "—"}</p>
                <p>
                  Available:{" "}
                  {member.availability?.ranges?.length
                    ? `${member.availability.ranges.length} range(s)`
                    : "Not set"}
                </p>
                {!member.onboardingComplete && (
                  <Badge variant="warning" className="mt-1">
                    Needs input
                  </Badge>
                )}
              </CardContent>
            </Card>
          ))}
        </div>
      </section>

      <section>
        <ConsensusCalendar members={calendarMembers} />
      </section>

      <section>
        <BudgetThermometer memberBudgets={memberBudgets} />
      </section>

      <TripIdeasPanel tripId={trip.id} ideas={tripIdeas} groupSize={groupSize} />

      {recommendations.length > 0 && (
        <section className="space-y-3">
          <h2 className="font-semibold">Final recommendations</h2>
          {recommendations.map((rec) => (
            <Card key={rec.id}>
              <CardHeader className="pb-2">
                <CardTitle className="text-base">
                  #{rec.rank} {rec.title}
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-2 text-sm">
                <p>{rec.summary}</p>
                {rec.estimatedCostCents && (
                  <p className="font-medium">
                    Est. {formatCurrency(rec.estimatedCostCents)} / person
                  </p>
                )}
                {rec.routestackLinks?.hotelPaymentUrl && (
                  <a
                    href={rec.routestackLinks.hotelPaymentUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-block text-blue-600 underline"
                  >
                    Book via RouteStack
                  </a>
                )}
              </CardContent>
            </Card>
          ))}
        </section>
      )}
    </div>
  );
}

import "server-only";

import { and, eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { tripMembers, users } from "@/lib/db/schema";

export type MemberPreferenceOverview = {
  userId: string;
  name: string;
  email: string;
  budgetCents: number | null;
  preferences: {
    mustHave?: string[];
    shouldHave?: string[];
    couldHave?: string[];
    wontHave?: string[];
    pace?: string;
    notes?: string;
  };
  availability: { ranges: Array<{ start: string; end: string }> };
  onboardingComplete: boolean;
};

export type PotentialConflict = {
  type: string;
  summary: string;
  involvedMembers: string[];
  details: string;
};

function normalize(value: string) {
  return value.trim().toLowerCase();
}

function rangesOverlap(
  a: { start: string; end: string },
  b: { start: string; end: string },
) {
  return a.start <= b.end && b.start <= a.end;
}

function detectConflicts(
  members: MemberPreferenceOverview[],
): PotentialConflict[] {
  const conflicts: PotentialConflict[] = [];

  const budgets = members
    .filter((m) => m.budgetCents != null && m.budgetCents > 0)
    .map((m) => ({ name: m.name, cents: m.budgetCents! }));

  if (budgets.length >= 2) {
    const min = Math.min(...budgets.map((b) => b.cents));
    const max = Math.max(...budgets.map((b) => b.cents));
    if (max > min * 1.3) {
      conflicts.push({
        type: "budget",
        summary: "Group budgets differ significantly",
        involvedMembers: budgets.map((b) => b.name),
        details: `Budgets range from $${(min / 100).toFixed(0)} to $${(max / 100).toFixed(0)} per person.`,
      });
    }
  }

  for (let i = 0; i < members.length; i++) {
    for (let j = i + 1; j < members.length; j++) {
      const a = members[i];
      const b = members[j];
      const aMust = (a.preferences.mustHave ?? []).map(normalize);
      const bWont = (b.preferences.wontHave ?? []).map(normalize);
      const bMust = (b.preferences.mustHave ?? []).map(normalize);
      const aWont = (a.preferences.wontHave ?? []).map(normalize);

      for (const item of aMust) {
        if (bWont.some((w) => w.includes(item) || item.includes(w))) {
          conflicts.push({
            type: "preference",
            summary: `${a.name}'s must-have conflicts with ${b.name}'s won't-have`,
            involvedMembers: [a.name, b.name],
            details: `"${item}" appears in both lists.`,
          });
        }
      }
      for (const item of bMust) {
        if (aWont.some((w) => w.includes(item) || item.includes(w))) {
          conflicts.push({
            type: "preference",
            summary: `${b.name}'s must-have conflicts with ${a.name}'s won't-have`,
            involvedMembers: [a.name, b.name],
            details: `"${item}" appears in both lists.`,
          });
        }
      }
    }
  }

  const paces = members
    .filter((m) => m.preferences.pace)
    .map((m) => ({ name: m.name, pace: normalize(m.preferences.pace!) }));

  if (paces.length >= 2) {
    const unique = new Set(paces.map((p) => p.pace));
    if (unique.size > 1) {
      conflicts.push({
        type: "pace",
        summary: "Group members prefer different travel paces",
        involvedMembers: paces.map((p) => p.name),
        details: paces.map((p) => `${p.name}: ${p.pace}`).join("; "),
      });
    }
  }

  const withRanges = members.filter((m) => m.availability.ranges.length > 0);
  if (withRanges.length >= 2) {
    let shared = false;
    outer: for (const a of withRanges) {
      for (const b of withRanges) {
        if (a.userId === b.userId) continue;
        for (const ra of a.availability.ranges) {
          for (const rb of b.availability.ranges) {
            if (rangesOverlap(ra, rb)) {
              shared = true;
              break outer;
            }
          }
        }
      }
    }
    if (!shared) {
      conflicts.push({
        type: "availability",
        summary: "No overlapping availability windows found",
        involvedMembers: withRanges.map((m) => m.name),
        details:
          "Members have availability ranges but none overlap for the whole group.",
      });
    }
  }

  const incomplete = members.filter((m) => !m.onboardingComplete);
  if (incomplete.length > 0) {
    conflicts.push({
      type: "onboarding",
      summary: "Some members have not finished sharing preferences",
      involvedMembers: incomplete.map((m) => m.name),
      details: `${incomplete.length} member(s) still need budget, availability, or preferences.`,
    });
  }

  return conflicts;
}

export async function getParticipantPreferencesOverview(tripId: string) {
  const rows = await db
    .select({ member: tripMembers, user: users })
    .from(tripMembers)
    .innerJoin(users, eq(tripMembers.userId, users.id))
    .where(
      and(eq(tripMembers.tripId, tripId), eq(tripMembers.status, "accepted")),
    );

  const members: MemberPreferenceOverview[] = rows.map(({ member, user }) => ({
    userId: user.id,
    name: user.name,
    email: user.email,
    budgetCents: member.budgetCents,
    preferences: member.preferences ?? {},
    availability: member.availability ?? { ranges: [] },
    onboardingComplete: member.onboardingComplete,
  }));

  return {
    members,
    potentialConflicts: detectConflicts(members),
    groupSize: members.length,
  };
}

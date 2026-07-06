import { tool } from "ai";
import { and, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import {
  conflictActions,
  conflictEvents,
  tripMembers,
  trips,
  users,
  userPrompts,
} from "@/lib/db/schema";
import { searchDestinations, searchHotels } from "@/lib/routestack/client";
import { searchCarOffers } from "@/lib/routestack/cars";
import { searchFlightOffers } from "@/lib/routestack/flights";
import { withResolvedImage } from "@/lib/images/unsplash";
import { saveTripIdea } from "@/lib/trips/ideas";
import { getParticipantPreferencesOverview } from "@/lib/trips/preference-conflicts";
import {
  getOpenConflictsForTrip,
  getParticipantsStatus,
  getTripStatusOverview,
} from "@/lib/trips/trip-status";
import { generativeToolSchemas } from "./prompts";

export function createTripTools(
  tripId: string,
  userId: string,
) {
  return {
    showMap: tool({
      description: "Display a map with location pins",
      inputSchema: generativeToolSchemas.showMap,
      execute: async ({ locations }) => {
        const resolved = await Promise.all(
          locations.map((loc) => withResolvedImage(loc)),
        );
        await db
          .update(trips)
          .set({ interestingLocations: resolved })
          .where(eq(trips.id, tripId));
        return { type: "showMap", locations: resolved };
      },
    }),

    showActivityCards: tool({
      description: "Show activity cards with images",
      inputSchema: generativeToolSchemas.showActivityCards,
      execute: async ({ activities }) => {
        const resolved = await Promise.all(activities.map((a) => withResolvedImage(a)));
        return { type: "showActivityCards", activities: resolved };
      },
    }),

    showConsensusCalendar: tool({
      description: "Show group availability calendar",
      inputSchema: generativeToolSchemas.showConsensusCalendar,
      execute: async (data) => ({ type: "showConsensusCalendar", ...data }),
    }),

    showBudgetThermometer: tool({
      description: "Show budget vs estimated costs",
      inputSchema: generativeToolSchemas.showBudgetThermometer,
      execute: async (data) => ({ type: "showBudgetThermometer", ...data }),
    }),

    showVibeSlider: tool({
      description: "Show a vibe slider survey",
      inputSchema: generativeToolSchemas.showVibeSlider,
      execute: async (data) => ({
        type: "showVibeSlider",
        awaitingUserInput: true,
        ...data,
      }),
    }),

    showWeatherChart: tool({
      description: "Show weather forecast chart",
      inputSchema: generativeToolSchemas.showWeatherChart,
      execute: async ({ lat, lng, locationName }) => {
        try {
          const url = `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lng}&daily=temperature_2m_max,temperature_2m_min,weathercode&timezone=auto`;
          const res = await fetch(url);
          const weather = await res.json();
          return { type: "showWeatherChart", locationName, weather };
        } catch {
          return { type: "showWeatherChart", locationName, weather: null };
        }
      },
    }),

    showPoll: tool({
      description: "Show a poll for group decisions",
      inputSchema: generativeToolSchemas.showPoll,
      execute: async (data) => ({
        type: "showPoll",
        awaitingUserInput: true,
        ...data,
      }),
    }),

    showSwipeDeck: tool({
      description: "Show swipeable option cards",
      inputSchema: generativeToolSchemas.showSwipeDeck,
      execute: async (data) => {
        const cards = await Promise.all(data.cards.map((c) => withResolvedImage(c)));
        return {
          type: "showSwipeDeck",
          awaitingUserInput: true,
          ...data,
          cards,
        };
      },
    }),

    updateMemberPreferences: tool({
      description: "Save current user preferences, budget, availability",
      inputSchema: generativeToolSchemas.updateMemberPreferences,
      execute: async (data) => {
        const [current] = await db
          .select()
          .from(tripMembers)
          .where(
            and(eq(tripMembers.tripId, tripId), eq(tripMembers.userId, userId)),
          )
          .limit(1);

        const mergedPreferences = data.preferences
          ? { ...(current?.preferences ?? {}), ...data.preferences }
          : current?.preferences;

        await db
          .update(tripMembers)
          .set({
            budgetCents: data.budgetCents ?? current?.budgetCents,
            preferences: mergedPreferences,
            availability: data.availability ?? current?.availability,
            onboardingComplete: data.onboardingComplete ?? current?.onboardingComplete,
          })
          .where(
            and(eq(tripMembers.tripId, tripId), eq(tripMembers.userId, userId)),
          );
        return {
          type: "updateMemberPreferences",
          saved: true,
          ...data,
          preferences: mergedPreferences,
        };
      },
    }),

    createUserPrompt: tool({
      description: "Send a prompt to another trip member requiring their response",
      inputSchema: generativeToolSchemas.createUserPrompt,
      execute: async ({
        toUserEmail,
        prompt,
        conflictType,
        conflictSummary,
        expiresInHours,
      }) => {
        const [target] = await db
          .select()
          .from(users)
          .where(eq(users.email, toUserEmail.toLowerCase()))
          .limit(1);

        if (!target) return { error: "User not found" };

        const expiresAt = new Date(
          Date.now() + (expiresInHours ?? 48) * 60 * 60 * 1000,
        );

        const [conflict] = await db
          .insert(conflictEvents)
          .values({
            tripId,
            type: conflictType,
            summary: conflictSummary,
            participants: [userId, target.id],
          })
          .returning();

        await db.insert(userPrompts).values({
          tripId,
          fromUserId: userId,
          toUserId: target.id,
          prompt,
          context: { conflictId: conflict.id },
          expiresAt,
        });

        await db.insert(conflictActions).values({
          conflictId: conflict.id,
          actorId: userId,
          actionType: "prompt_sent",
          payload: { prompt, toUserEmail },
        });

        return {
          type: "createUserPrompt",
          conflictId: conflict.id,
          toUserEmail,
          prompt,
        };
      },
    }),

    resolveConflict: tool({
      description: "Mark a conflict as resolved",
      inputSchema: generativeToolSchemas.resolveConflict,
      execute: async ({ conflictId, resolution }) => {
        await db
          .update(conflictEvents)
          .set({
            status: "resolved",
            resolution: { text: resolution },
            resolvedAt: new Date(),
          })
          .where(eq(conflictEvents.id, conflictId));

        await db.insert(conflictActions).values({
          conflictId,
          actorId: userId,
          actionType: "resolved",
          payload: { resolution },
        });

        return { type: "resolveConflict", conflictId, resolution };
      },
    }),

    logConflictAction: tool({
      description: "Log an action taken during conflict resolution",
      inputSchema: generativeToolSchemas.logConflictAction,
      execute: async ({ conflictId, actionType, description }) => {
        await db.insert(conflictActions).values({
          conflictId,
          actorId: userId,
          actionType,
          payload: { description },
        });
        return { type: "logConflictAction", logged: true };
      },
    }),

    searchHotels: tool({
      description:
        "Search hotels via RouteStack for a destination. Returns real nightly prices.",
      inputSchema: generativeToolSchemas.searchHotels,
      execute: async ({ query, checkIn, checkOut }) => {
        const members = await db
          .select()
          .from(tripMembers)
          .where(
            and(eq(tripMembers.tripId, tripId), eq(tripMembers.status, "accepted")),
          );
        const adults = Math.max(members.length, 1);

        try {
          const destRes = await searchDestinations(query);
          const dest = destRes.result?.[0];
          if (!dest?.coordinates) {
            return {
              type: "searchHotels",
              success: false,
              message: `No destination found for "${query}"`,
            };
          }

          const hotelRes = await searchHotels({
            destinationId: dest.id,
            lat: dest.coordinates.lat,
            long: dest.coordinates.long,
            checkIn,
            checkOut,
            adults,
          });

          if (!hotelRes.result?.hotels?.length) {
            return {
              type: "searchHotels",
              success: false,
              message: "No hotels found for these dates",
            };
          }

          if (hotelRes.result?.token && hotelRes.result?.correlationId) {
            await db
              .update(trips)
              .set({
                routestackContext: {
                  token: hotelRes.result.token,
                  correlationId: hotelRes.result.correlationId,
                  lastDestinationId: dest.id,
                },
                interestingLocations: [
                  {
                    id: dest.id,
                    name: dest.fullName,
                    lat: dest.coordinates.lat,
                    lng: dest.coordinates.long,
                    imageUrl: hotelRes.result.hotels?.[0]?.heroImage,
                  },
                ],
              })
              .where(eq(trips.id, tripId));
          }

          return {
            type: "searchHotels",
            success: true,
            destination: dest.fullName,
            checkIn,
            checkOut,
            hotels: hotelRes.result?.hotels?.slice(0, 5) ?? [],
          };
        } catch (e) {
          return {
            type: "searchHotels",
            success: false,
            message: e instanceof Error ? e.message : "Hotel search failed",
          };
        }
      },
    }),

    searchFlights: tool({
      description:
        "Search round-trip flights via RouteStack. Returns real per-person prices.",
      inputSchema: generativeToolSchemas.searchFlights,
      execute: async ({
        origin,
        destination,
        departureDate,
        returnDate,
      }) => {
        const members = await db
          .select()
          .from(tripMembers)
          .where(
            and(eq(tripMembers.tripId, tripId), eq(tripMembers.status, "accepted")),
          );
        const adults = Math.max(members.length, 1);

        try {
          const result = await searchFlightOffers({
            origin,
            destination,
            departureDate,
            returnDate,
            adults,
          });
          return {
            type: "searchFlights",
            success: true,
            ...result,
            groupSize: adults,
          };
        } catch (e) {
          return {
            type: "searchFlights",
            success: false,
            message: e instanceof Error ? e.message : "Flight search failed",
          };
        }
      },
    }),

    searchCars: tool({
      description:
        "Search car rentals via RouteStack. Returns real total rental prices.",
      inputSchema: generativeToolSchemas.searchCars,
      execute: async ({ pickupLocation, pickupDate, dropoffDate }) => {
        try {
          const result = await searchCarOffers({
            pickupLocation,
            pickupDate,
            dropoffDate,
          });
          return {
            type: "searchCars",
            success: true,
            ...result,
          };
        } catch (e) {
          return {
            type: "searchCars",
            success: false,
            message: e instanceof Error ? e.message : "Car search failed",
          };
        }
      },
    }),

    getParticipantPreferences: tool({
      description:
        "Get an overview of all trip members' preferences, budgets, availability, and detected conflicts",
      inputSchema: generativeToolSchemas.getParticipantPreferences,
      execute: async () => {
        const overview = await getParticipantPreferencesOverview(tripId);
        return {
          type: "getParticipantPreferences",
          ...overview,
        };
      },
    }),

    getTripStatus: tool({
      description: "Get the current trip status, member counts, and planning progress",
      inputSchema: generativeToolSchemas.getTripStatus,
      execute: async () => ({
        type: "getTripStatus",
        ...(await getTripStatusOverview(tripId)),
      }),
    }),

    getOpenConflicts: tool({
      description: "List all unresolved conflicts for this trip",
      inputSchema: generativeToolSchemas.getOpenConflicts,
      execute: async () => ({
        type: "getOpenConflicts",
        conflicts: await getOpenConflictsForTrip(tripId),
      }),
    }),

    getParticipantsStatus: tool({
      description:
        "Get onboarding and preference completion status for each trip member",
      inputSchema: generativeToolSchemas.getParticipantsStatus,
      execute: async () => ({
        type: "getParticipantsStatus",
        members: await getParticipantsStatus(tripId),
      }),
    }),

    notifyGroupOfConflict: tool({
      description:
        "Create a conflict record and notify trip members via their action-item inbox",
      inputSchema: generativeToolSchemas.notifyGroupOfConflict,
      execute: async ({
        conflictType,
        summary,
        message,
        memberEmails,
      }) => {
        const rows = await db
          .select({ member: tripMembers, user: users })
          .from(tripMembers)
          .innerJoin(users, eq(tripMembers.userId, users.id))
          .where(
            and(eq(tripMembers.tripId, tripId), eq(tripMembers.status, "accepted")),
          );

        const emailSet =
          memberEmails?.map((e) => e.toLowerCase()) ?? null;
        const targets = rows.filter((row) =>
          emailSet ? emailSet.includes(row.user.email.toLowerCase()) : true,
        );

        if (targets.length === 0) {
          return { type: "notifyGroupOfConflict", error: "No members to notify" };
        }

        const existing = await getOpenConflictsForTrip(tripId);
        const duplicate = existing.find(
          (c) =>
            c.type === conflictType &&
            c.summary.toLowerCase() === summary.toLowerCase(),
        );
        if (duplicate) {
          return {
            type: "notifyGroupOfConflict",
            conflictId: duplicate.id,
            alreadyExists: true,
            summary: duplicate.summary,
          };
        }

        const participantIds = targets.map((t) => t.user.id);
        const expiresAt = new Date(Date.now() + 48 * 60 * 60 * 1000);

        const [conflict] = await db
          .insert(conflictEvents)
          .values({
            tripId,
            type: conflictType,
            summary,
            participants: participantIds,
          })
          .returning();

        for (const { user } of targets) {
          await db.insert(userPrompts).values({
            tripId,
            fromUserId: userId,
            toUserId: user.id,
            prompt: message,
            context: { conflictId: conflict.id, groupNotification: true },
            expiresAt,
          });
        }

        await db.insert(conflictActions).values({
          conflictId: conflict.id,
          actorId: userId,
          actionType: "group_notified",
          payload: { description: summary },
        });

        revalidatePath(`/trips/${tripId}`);
        revalidatePath(`/trips/${tripId}/conflicts`);

        return {
          type: "notifyGroupOfConflict",
          conflictId: conflict.id,
          notifiedCount: targets.length,
          summary,
        };
      },
    }),

    saveTripIdea: tool({
      description:
        "Save a trip idea with real RouteStack flight, hotel, and car prices. Call searchFlights, searchHotels, and searchCars first.",
      inputSchema: generativeToolSchemas.saveTripIdea,
      execute: async (data) => {
        const openConflicts = await getOpenConflictsForTrip(tripId);
        if (openConflicts.length > 0) {
          return {
            type: "saveTripIdea",
            saved: false,
            error: "Unresolved conflicts must be resolved before saving trip ideas",
            openConflicts: openConflicts.map((c) => ({
              id: c.id,
              summary: c.summary,
            })),
          };
        }

        const members = await db
          .select()
          .from(tripMembers)
          .where(
            and(eq(tripMembers.tripId, tripId), eq(tripMembers.status, "accepted")),
          );

        const groupSize = Math.max(members.length, 1);

        try {
          const row = await saveTripIdea(tripId, groupSize, data);

          revalidatePath(`/trips/${tripId}`);

          return {
            type: "saveTripIdea",
            saved: true,
            ideaId: row.id,
            title: row.title,
            flightCents: row.flightCents,
            hotelCents: row.hotelCents,
            carRentalCents: row.carRentalCents,
            totalGroupCostCents:
              row.flightCents + row.hotelCents + row.carRentalCents,
            flightPaymentUrl: row.flightPaymentUrl,
            hotelPaymentUrl: row.hotelPaymentUrl,
            carPaymentUrl: row.carPaymentUrl,
          };
        } catch (e) {
          return {
            type: "saveTripIdea",
            saved: false,
            error:
              e instanceof Error
                ? e.message
                : "Failed to fetch RouteStack prices for this trip idea",
          };
        }
      },
    }),
  };
}

export async function answerUserPrompt(
  promptId: string,
  userId: string,
  response: string,
) {
  const [prompt] = await db
    .select()
    .from(userPrompts)
    .where(eq(userPrompts.id, promptId))
    .limit(1);

  if (!prompt || prompt.toUserId !== userId || prompt.status !== "open") {
    return null;
  }

  await db
    .update(userPrompts)
    .set({ status: "answered", response })
    .where(eq(userPrompts.id, promptId));

  const conflictId = (prompt.context as { conflictId?: string })?.conflictId;
  if (conflictId) {
    await db.insert(conflictActions).values({
      conflictId,
      actorId: userId,
      actionType: "user_response",
      payload: { response },
    });
  }

  return prompt;
}

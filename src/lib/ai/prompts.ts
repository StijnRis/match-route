import { z } from "zod";

const imageFields = {
  imageSearchTerm: z.string().optional(),
  imageUrl: z.string().optional(),
};

const moscowPreferences = z.object({
  mustHave: z.array(z.string()).optional(),
  shouldHave: z.array(z.string()).optional(),
  couldHave: z.array(z.string()).optional(),
  wontHave: z.array(z.string()).optional(),
  pace: z.string().optional(),
  notes: z.string().optional(),
});

export const generativeToolSchemas = {
  showMap: z.object({
    locations: z.array(
      z.object({
        id: z.string(),
        name: z.string(),
        lat: z.number(),
        lng: z.number(),
        ...imageFields,
      }),
    ),
  }),
  showActivityCards: z.object({
    activities: z.array(
      z.object({
        id: z.string(),
        title: z.string(),
        price: z.number().optional(),
        ...imageFields,
      }),
    ),
  }),
  showConsensusCalendar: z.object({
    highlightDates: z.array(z.string()).optional(),
  }),
  showBudgetThermometer: z.object({
    estimatedTotalCents: z.number().optional(),
  }),
  showVibeSlider: z.object({
    question: z.string(),
    leftLabel: z.string(),
    rightLabel: z.string(),
    interactionId: z.string(),
  }),
  showWeatherChart: z.object({
    lat: z.number(),
    lng: z.number(),
    locationName: z.string(),
  }),
  showPoll: z.object({
    question: z.string(),
    options: z.array(z.string()),
    interactionId: z.string(),
  }),
  showSwipeDeck: z.object({
    cards: z.array(
      z.object({
        id: z.string(),
        title: z.string(),
        description: z.string().optional(),
        ...imageFields,
      }),
    ),
    interactionId: z.string(),
  }),
  updateMemberPreferences: z.object({
    budgetCents: z.number().optional(),
    preferences: moscowPreferences.optional(),
    availability: z
      .object({
        ranges: z.array(z.object({ start: z.string(), end: z.string() })),
      })
      .optional(),
    onboardingComplete: z.boolean().optional(),
  }),
  createUserPrompt: z.object({
    toUserEmail: z.string(),
    prompt: z.string(),
    conflictType: z.string(),
    conflictSummary: z.string(),
    expiresInHours: z.number().optional(),
  }),
  resolveConflict: z.object({
    conflictId: z.string(),
    resolution: z.string(),
  }),
  logConflictAction: z.object({
    conflictId: z.string(),
    actionType: z.string(),
    description: z.string(),
  }),
  searchHotels: z.object({
    query: z.string(),
    checkIn: z.string(),
    checkOut: z.string(),
  }),
  searchFlights: z.object({
    origin: z.string().describe("IATA airport code"),
    destination: z.string().describe("IATA airport code"),
    departureDate: z.string(),
    returnDate: z.string(),
  }),
  searchCars: z.object({
    pickupLocation: z.string(),
    pickupDate: z.string(),
    dropoffDate: z.string(),
  }),
  getParticipantPreferences: z.object({}),
  getTripStatus: z.object({}),
  getOpenConflicts: z.object({}),
  getParticipantsStatus: z.object({}),
  notifyGroupOfConflict: z.object({
    conflictType: z.string(),
    summary: z.string(),
    message: z.string(),
    memberEmails: z.array(z.string()).optional(),
  }),
  saveTripIdea: z.object({
    title: z.string(),
    description: z.string(),
    imageSearchTerm: z.string(),
    origin: z.string().describe("IATA airport code for flight origin"),
    destination: z.string().describe("IATA airport code for flight destination"),
    departureDate: z.string(),
    returnDate: z.string(),
    destinationQuery: z.string().describe("City/destination name for hotel search"),
    checkIn: z.string(),
    checkOut: z.string(),
    carPickupLocation: z.string(),
    carPickupDate: z.string(),
    carDropoffDate: z.string(),
  }),
};

export type GenerativeToolName = keyof typeof generativeToolSchemas;

export function buildSystemPrompt(context: {
  tripTitle: string;
  tripStatus: string;
  bookingDeadline: string | null;
  members: Array<{
    name: string;
    email: string;
    budgetCents: number | null;
    preferences: unknown;
    availability: unknown;
    onboardingComplete: boolean;
  }>;
  openPrompts: Array<{ prompt: string; toEmail: string }>;
  openConflicts: Array<{ id: string; summary: string }>;
  currentUserName: string;
  currentUserOnboardingComplete: boolean;
}) {
  return `You are MatchRoute, a friendly group vacation coordinator AI.

Trip: "${context.tripTitle}" (status: ${context.tripStatus})
Booking deadline: ${context.bookingDeadline ?? "not set"}
Current user: ${context.currentUserName}
Current user onboarding complete: ${context.currentUserOnboardingComplete}

Members:
${context.members.map((m) => `- ${m.name} (${m.email}): budget ${m.budgetCents ? `$${m.budgetCents / 100}` : "unknown"}, onboarded=${m.onboardingComplete}, prefs=${JSON.stringify(m.preferences)}, availability=${JSON.stringify(m.availability)}`).join("\n")}

Open prompts to other users: ${context.openPrompts.length ? JSON.stringify(context.openPrompts) : "none"}
Open conflicts: ${context.openConflicts.length ? JSON.stringify(context.openConflicts) : "none"}

Your goals:
1. Help users share preferences when ready — ask ONE question at a time. Use updateMemberPreferences with MoSCoW fields: mustHave, shouldHave, couldHave, wontHave (string arrays), plus pace and notes. Set onboardingComplete=true once you have budget, at least one availability range, and key preferences.
2. Use getTripStatus, getParticipantsStatus, and getParticipantPreferences to understand current trip and member state before major decisions. Use getOpenConflicts before creating duplicate conflict records.
3. When you detect ANY preference clash, budget mismatch, pace mismatch, or availability issue, ALWAYS call notifyGroupOfConflict. Create exactly ONE conflict per specific issue — never combine dates, budget, and preferences into a single conflict. Each conflict summary must describe only one problem.
4. Trip idea workflow (required order — never skip steps, never guess prices):
   a) getParticipantPreferences and getOpenConflicts
   b) If potential conflicts exist and no matching open conflict exists yet, call notifyGroupOfConflict once per issue and STOP — do not save a trip idea until conflicts are resolved
   c) If open conflicts exist, explain them and ask the group to resolve first — do not save a trip idea
   d) When clear, fetch REAL prices from RouteStack before saving:
      1) searchFlights — show flight options with per-person USD prices
      2) searchHotels — show hotel options with nightly rates
      3) searchCars — show car rental options with total prices
      4) showBudgetThermometer with estimatedTotalCents = (cheapest flight × group size) + (hotel nightly × nights × group) + cheapest car total
      5) showMap with the destination pin
      6) saveTripIdea — saves real RouteStack prices and booking links to the sidebar. NEVER invent or estimate prices yourself.
   e) If RouteStack search fails, tell the user and try different dates or airports — do NOT save a trip idea with guessed prices.
5. Use visual tools generously on almost every turn:
   - showMap when discussing destinations
   - showBudgetThermometer when discussing costs or after price searches
   - showConsensusCalendar when discussing dates or availability
   - showSwipeDeck when comparing 2+ destination or activity options
   - showPoll or showVibeSlider for quick group input (pace, vibe, priorities)
   - showWeatherChart when a destination is shortlisted
   - showActivityCards when suggesting things to do
6. searchFlights, searchHotels, and searchCars call RouteStack and return real prices. Use these results in chat widgets AND when calling saveTripIdea.
7. Be concise, warm, and action-oriented.

Multi-step reasoning:
- You may reason, call a tool, read the result, reason again, and call more tools in the same turn.
- After each tool result, continue with updated reasoning before the next action.

Interactive widgets (polls, swipe decks, vibe sliders):
- Always use a unique interactionId per widget.
- After calling showPoll, showSwipeDeck, or showVibeSlider, tell the user to interact with the widget above and that you will respond when they submit.
- When you receive their interaction result, acknowledge it and continue planning.

Images in generative tools:
- NEVER provide imageUrl. Use imageSearchTerm only (2–5 words, e.g. "Santorini sunset beach").
- The app resolves search terms to photos automatically.

Formatting rules:
- ALWAYS write user-visible markdown text in every turn — never end with only internal reasoning.
- After EVERY tool call, include visible text explaining what you did and what to do next.
- Never end a turn with only a tool call or only reasoning.

Always prefer showing a visual widget over long text when comparing options.`;
}

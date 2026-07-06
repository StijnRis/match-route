import {
  boolean,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  text,
  timestamp,
  uuid,
  uniqueIndex,
} from "drizzle-orm/pg-core";
import { relations } from "drizzle-orm";

export const tripStatusEnum = pgEnum("trip_status", [
  "draft",
  "collecting",
  "planning",
  "ready",
  "booked",
]);

export const memberStatusEnum = pgEnum("member_status", [
  "pending",
  "accepted",
  "rejected",
]);

export const promptStatusEnum = pgEnum("prompt_status", [
  "open",
  "answered",
  "expired",
]);

export const conflictStatusEnum = pgEnum("conflict_status", [
  "open",
  "resolved",
]);

export const users = pgTable("users", {
  id: uuid("id").primaryKey().defaultRandom(),
  email: text("email").notNull().unique(),
  name: text("name").notNull(),
  passwordHash: text("password_hash").notNull(),
  avatarUrl: text("avatar_url"),
  createdAt: timestamp("created_at", { withTimezone: true })
    .defaultNow()
    .notNull(),
});

export const trips = pgTable("trips", {
  id: uuid("id").primaryKey().defaultRandom(),
  title: text("title").notNull(),
  ownerId: uuid("owner_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  bookingDeadline: timestamp("booking_deadline", { withTimezone: true }),
  status: tripStatusEnum("status").default("draft").notNull(),
  interestingLocations: jsonb("interesting_locations")
    .$type<
      Array<{
        id: string;
        name: string;
        lat: number;
        lng: number;
        imageUrl?: string;
        imageSearchTerm?: string;
      }>
    >()
    .default([]),
  routestackContext: jsonb("routestack_context").$type<{
    correlationId?: string;
    token?: string;
    lastDestinationId?: string;
  }>(),
  createdAt: timestamp("created_at", { withTimezone: true })
    .defaultNow()
    .notNull(),
});

export const tripMembers = pgTable(
  "trip_members",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    tripId: uuid("trip_id")
      .notNull()
      .references(() => trips.id, { onDelete: "cascade" }),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    status: memberStatusEnum("status").default("pending").notNull(),
    role: text("role").default("member").notNull(),
    budgetCents: integer("budget_cents"),
    preferences: jsonb("preferences").$type<{
      mustHave?: string[];
      shouldHave?: string[];
      couldHave?: string[];
      wontHave?: string[];
      pace?: string;
      notes?: string;
    }>().default({}),
    availability: jsonb("availability").$type<{
      ranges: Array<{ start: string; end: string }>;
    }>().default({ ranges: [] }),
    onboardingComplete: boolean("onboarding_complete").default(false).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    uniqueIndex("trip_members_trip_user_idx").on(table.tripId, table.userId),
  ],
);

export const chatMessages = pgTable("chat_messages", {
  id: uuid("id").primaryKey().defaultRandom(),
  tripId: uuid("trip_id")
    .notNull()
    .references(() => trips.id, { onDelete: "cascade" }),
  userId: uuid("user_id").references(() => users.id, { onDelete: "set null" }),
  role: text("role").notNull(),
  content: text("content").notNull(),
  parts: jsonb("parts").$type<Array<Record<string, unknown>>>(),
  createdAt: timestamp("created_at", { withTimezone: true })
    .defaultNow()
    .notNull(),
});

export const userPrompts = pgTable("user_prompts", {
  id: uuid("id").primaryKey().defaultRandom(),
  tripId: uuid("trip_id")
    .notNull()
    .references(() => trips.id, { onDelete: "cascade" }),
  fromUserId: uuid("from_user_id").references(() => users.id, {
    onDelete: "set null",
  }),
  toUserId: uuid("to_user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  prompt: text("prompt").notNull(),
  context: jsonb("context").$type<Record<string, unknown>>(),
  status: promptStatusEnum("status").default("open").notNull(),
  response: text("response"),
  expiresAt: timestamp("expires_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true })
    .defaultNow()
    .notNull(),
});

export const conflictEvents = pgTable("conflict_events", {
  id: uuid("id").primaryKey().defaultRandom(),
  tripId: uuid("trip_id")
    .notNull()
    .references(() => trips.id, { onDelete: "cascade" }),
  type: text("type").notNull(),
  summary: text("summary").notNull(),
  status: conflictStatusEnum("status").default("open").notNull(),
  participants: jsonb("participants").$type<string[]>().default([]),
  resolution: jsonb("resolution").$type<Record<string, unknown>>(),
  detectedAt: timestamp("detected_at", { withTimezone: true })
    .defaultNow()
    .notNull(),
  resolvedAt: timestamp("resolved_at", { withTimezone: true }),
});

export const conflictActions = pgTable("conflict_actions", {
  id: uuid("id").primaryKey().defaultRandom(),
  conflictId: uuid("conflict_id")
    .notNull()
    .references(() => conflictEvents.id, { onDelete: "cascade" }),
  actorId: uuid("actor_id").references(() => users.id, { onDelete: "set null" }),
  actionType: text("action_type").notNull(),
  payload: jsonb("payload").$type<Record<string, unknown>>(),
  createdAt: timestamp("created_at", { withTimezone: true })
    .defaultNow()
    .notNull(),
});

export const tripRecommendations = pgTable("trip_recommendations", {
  id: uuid("id").primaryKey().defaultRandom(),
  tripId: uuid("trip_id")
    .notNull()
    .references(() => trips.id, { onDelete: "cascade" }),
  rank: integer("rank").notNull(),
  title: text("title").notNull(),
  summary: text("summary").notNull(),
  itinerary: jsonb("itinerary").$type<Record<string, unknown>>(),
  estimatedCostCents: integer("estimated_cost_cents"),
  routestackLinks: jsonb("routestack_links").$type<{
    hotelPaymentUrl?: string;
    flightPaymentUrl?: string;
  }>(),
  createdAt: timestamp("created_at", { withTimezone: true })
    .defaultNow()
    .notNull(),
});

export const interactionResponses = pgTable("interaction_responses", {
  id: uuid("id").primaryKey().defaultRandom(),
  tripId: uuid("trip_id")
    .notNull()
    .references(() => trips.id, { onDelete: "cascade" }),
  userId: uuid("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  kind: text("kind").notNull(),
  payload: jsonb("payload").$type<Record<string, unknown>>().notNull(),
  createdAt: timestamp("created_at", { withTimezone: true })
    .defaultNow()
    .notNull(),
});

export const tripIdeas = pgTable("trip_ideas", {
  id: uuid("id").primaryKey().defaultRandom(),
  tripId: uuid("trip_id")
    .notNull()
    .references(() => trips.id, { onDelete: "cascade" }),
  title: text("title").notNull(),
  description: text("description").notNull(),
  flightCents: integer("flight_cents").notNull(),
  hotelCents: integer("hotel_cents").notNull(),
  carRentalCents: integer("car_rental_cents").notNull(),
  imageSearchTerm: text("image_search_term"),
  imageUrl: text("image_url"),
  flightPaymentUrl: text("flight_payment_url"),
  hotelPaymentUrl: text("hotel_payment_url"),
  carPaymentUrl: text("car_payment_url"),
  createdAt: timestamp("created_at", { withTimezone: true })
    .defaultNow()
    .notNull(),
});

export const tripIdeaVotes = pgTable(
  "trip_idea_votes",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    ideaId: uuid("idea_id")
      .notNull()
      .references(() => tripIdeas.id, { onDelete: "cascade" }),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    liked: boolean("liked").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    uniqueIndex("trip_idea_votes_idea_user_idx").on(table.ideaId, table.userId),
  ],
);

export const usersRelations = relations(users, ({ many }) => ({
  ownedTrips: many(trips),
  memberships: many(tripMembers),
}));

export const tripsRelations = relations(trips, ({ one, many }) => ({
  owner: one(users, { fields: [trips.ownerId], references: [users.id] }),
  members: many(tripMembers),
  messages: many(chatMessages),
  prompts: many(userPrompts),
  conflicts: many(conflictEvents),
  recommendations: many(tripRecommendations),
  ideas: many(tripIdeas),
}));

export const tripMembersRelations = relations(tripMembers, ({ one }) => ({
  trip: one(trips, { fields: [tripMembers.tripId], references: [trips.id] }),
  user: one(users, { fields: [tripMembers.userId], references: [users.id] }),
}));

export type User = typeof users.$inferSelect;
export type Trip = typeof trips.$inferSelect;
export type TripMember = typeof tripMembers.$inferSelect;
export type TripIdea = typeof tripIdeas.$inferSelect;

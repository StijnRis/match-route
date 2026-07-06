# MatchRoute — Group Trip Coordinator

AI-powered group vacation planner built for the RouteStack hackathon.

## Stack

- **Next.js 16** + TypeScript + pnpm
- **Auth.js** (email/password credentials)
- **Neon** Postgres + Drizzle ORM
- **Google Gemini** via Vercel AI SDK (generative UI tools)
- **RouteStack** hotels/flights/cars (OpenAPI client from `routestack.yaml`)
- **Leaflet** + OpenStreetMap maps
- **Open-Meteo** weather (free, no key)
- **Tailwind CSS** + shadcn-style components

## Setup

1. Copy `.env.example` to `.env.local` and fill in values.
2. Install dependencies:

```bash
pnpm install
```

3. Push database schema to Neon:

```bash
pnpm db:push
```

4. Generate RouteStack types (after editing `routestack.yaml`):

```bash
pnpm routestack:types
```

5. Run the dev server:

```bash
pnpm dev
```

## Features

- Login / register (no invite emails — in-app invitations)
- Dashboard with trips and pending invites
- Shared trip create/settings form
- 50/50 trip overview + AI chat
- Generative UI: maps, calendar, budget thermometer, polls, swipe deck, weather
- Cross-user prompt queue for conflict resolution
- Conflict timeline page
- 5 final RouteStack-powered trip recommendations

## Demo flow

1. Register 2–3 users with different emails.
2. Create a trip and invite the other emails.
3. Accept invites from each dashboard.
4. Open the trip and chat with the AI to set budget, dates, and preferences.
5. When everyone is onboarded and conflicts resolved, click **Generate 5 trip recommendations**.

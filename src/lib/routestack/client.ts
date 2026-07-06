import { createHmac, randomBytes } from "crypto";

let cachedToken: { token: string; expiresAt: number } | null = null;

function getConfig() {
  const apiKey = process.env.ROUTESTACK_API_KEY;
  const secret = process.env.ROUTESTACK_SECRET;
  const baseUrl = process.env.ROUTESTACK_BASE_URL?.replace(/\/$/, "");

  if (!apiKey || !secret || !baseUrl) {
    throw new Error(
      "Missing ROUTESTACK_API_KEY, ROUTESTACK_SECRET, or ROUTESTACK_BASE_URL",
    );
  }

  return { apiKey, secret, baseUrl };
}

export async function getPartnerToken(): Promise<string> {
  if (cachedToken && cachedToken.expiresAt > Date.now()) {
    return cachedToken.token;
  }

  const { apiKey, secret, baseUrl } = getConfig();
  const timestamp = Math.floor(Date.now() / 1000);
  const nonce = randomBytes(16).toString("base64url");
  const message = `${apiKey}:${timestamp}:${nonce}`;
  const hmac = createHmac("sha256", secret).update(message).digest("base64url");

  const res = await fetch(`${baseUrl}/mcp/auth/partner-token`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ apiKey, timestamp, nonce, hmac }),
  });

  if (!res.ok) {
    const text = await res.text();
    throw new Error(`RouteStack auth failed: ${res.status} ${text}`);
  }

  const data = (await res.json()) as { token: string; expiresIn?: string };
  cachedToken = {
    token: data.token,
    expiresAt: Date.now() + 23 * 60 * 60 * 1000,
  };

  return data.token;
}

export async function routestackFetch<T>(
  path: string,
  body?: unknown,
): Promise<T> {
  const { baseUrl } = getConfig();
  const token = await getPartnerToken();

  const res = await fetch(`${baseUrl}${path}`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
    },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });

  if (!res.ok) {
    const text = await res.text();
    throw new Error(`RouteStack ${path} failed: ${res.status} ${text}`);
  }

  return res.json() as Promise<T>;
}

export async function searchDestinations(query: string) {
  return routestackFetch<{
    success: boolean;
    result?: Array<{
      id: string;
      fullName: string;
      country: string;
      coordinates?: { lat: number; long: number };
    }>;
  }>("/mcp/hotel/search-destinations", { query, type: "DESTINATION" });
}

export async function searchHotels(params: {
  destinationId: string;
  lat: number;
  long: number;
  checkIn: string;
  checkOut: string;
  adults?: number;
}) {
  return routestackFetch<{
    success: boolean;
    result?: {
      token?: string;
      correlationId?: string;
      hotels?: Array<{
        id: string;
        name: string;
        heroImage?: string;
        ourprice?: number;
        starRating?: number;
        contact?: { address?: { city?: { name?: string } } };
      }>;
    };
  }>("/mcp/hotel/search-hotels", {
    destinationId: params.destinationId,
    destinationType: params.destinationId,
    lat: params.lat,
    long: params.long,
    checkIn: params.checkIn,
    checkOut: params.checkOut,
    currency: "USD",
    rooms: [{ adults: params.adults ?? 1, children: 0, childAges: [] }],
  });
}

export async function getHotelDetailsAndRates(params: {
  hotelId: string;
  token: string;
  correlationId: string;
}) {
  return routestackFetch<{
    success: boolean;
    result?: Record<string, unknown>;
  }>("/mcp/hotel/get-hotel-details-and-rates", {
    hotelId: params.hotelId,
    token: params.token,
    correlationId: params.correlationId,
  });
}

export async function getHotelPaymentUrl(params: {
  hotelId: string;
  token: string;
  correlationId: string;
}) {
  return routestackFetch<{ success: boolean; url?: string }>(
    "/mcp/hotel/get-payment-url",
    params,
  );
}

export async function searchFlightLocations(term: string) {
  await routestackFetch("/mcp/flight/session", {});
  return routestackFetch<{
    success: boolean;
    result?: Array<{ code: string; name: string; city: string; country: string }>;
  }>("/mcp/flight/locations", { term });
}

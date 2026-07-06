import "server-only";

import {
  routestackFetch,
  searchFlightLocations,
} from "@/lib/routestack/client";

type FlightResult = {
  fareSourceCode?: string;
  showOurprice?: number | { amount?: number };
  [key: string]: unknown;
};

function readPrice(value: unknown): number | null {
  if (typeof value === "number") return value;
  if (value && typeof value === "object" && "amount" in value) {
    const amount = (value as { amount?: number }).amount;
    return typeof amount === "number" ? amount : null;
  }
  return null;
}

export async function searchFlightOffers(params: {
  origin: string;
  destination: string;
  departureDate: string;
  returnDate: string;
  adults: number;
}) {
  const session = await routestackFetch<{ sessionId?: string }>(
    "/mcp/flight/session",
    {},
  );
  const sessionId = session.sessionId;
  if (!sessionId) {
    throw new Error("Flight session unavailable");
  }

  await searchFlightLocations(params.origin).catch(() => null);

  const search = await routestackFetch<{
    success?: boolean;
    result?: FlightResult[];
  }>("/mcp/flight/search", {
    sessionId,
    departureDate: params.departureDate,
    origin: params.origin.toUpperCase(),
    destination: params.destination.toUpperCase(),
    searchFilterObj: {
      departureDate: params.departureDate,
      returnDate: params.returnDate,
      adults: params.adults,
      cabinClass: "Economy",
    },
  });

  if (!search.result) {
    throw new Error("Flight search failed");  
  }

  const flights = search.result
    .slice(0, 5)
    .map((flight, index) => {
      const pricePerPerson =
        readPrice(flight.showOurprice) ??
        readPrice((flight as { ourprice?: unknown }).ourprice);
      if (pricePerPerson == null) return null;
      return {
        index,
        origin: params.origin.toUpperCase(),
        destination: params.destination.toUpperCase(),
        departureDate: params.departureDate,
        returnDate: params.returnDate,
        pricePerPerson,
        pricePerPersonCents: Math.round(pricePerPerson * 100),
        fareSourceCode: flight.fareSourceCode,
      };
    })
    .filter((f): f is NonNullable<typeof f> => f != null);

  if (flights.length === 0) {
    throw new Error("No flights with pricing found");
  }

  return {
    origin: params.origin.toUpperCase(),
    destination: params.destination.toUpperCase(),
    departureDate: params.departureDate,
    returnDate: params.returnDate,
    adults: params.adults,
    flights,
  };
}

export async function bookFlightQuote(params: {
  origin: string;
  destination: string;
  departureDate: string;
  returnDate: string;
  adults: number;
}) {
  const session = await routestackFetch<{ sessionId?: string }>(
    "/mcp/flight/session",
    {},
  );
  const sessionId = session.sessionId;
  if (!sessionId) {
    throw new Error("Flight session unavailable");
  }

  await searchFlightLocations(params.origin).catch(() => null);

  const search = await routestackFetch<{
    success?: boolean;
    result?: FlightResult[];
  }>("/mcp/flight/search", {
    sessionId,
    departureDate: params.departureDate,
    origin: params.origin.toUpperCase(),
    destination: params.destination.toUpperCase(),
    searchFilterObj: {
      departureDate: params.departureDate,
      returnDate: params.returnDate,
      adults: params.adults,
      cabinClass: "Economy",
    },
  });

  const flight = search.result?.[0];
  if (!flight?.fareSourceCode) {
    throw new Error("No flights found");
  }

  const price =
    readPrice(flight.showOurprice) ??
    readPrice((flight as { ourprice?: unknown }).ourprice);
  if (price == null) {
    throw new Error("Flight price unavailable");
  }

  const filterString = JSON.stringify({
    departureDate: params.departureDate,
    returnDate: params.returnDate,
    adults: params.adults,
  });

  await routestackFetch("/mcp/flight/revalidate", {
    fareSourceCode: flight.fareSourceCode,
    searchFilterObj: filterString,
    searchListPrice: flight.showOurprice ?? price,
  }).catch(() => null);

  const payment = await routestackFetch<{ success?: boolean; url?: string }>(
    "/mcp/flight/get-payment-url",
    {
      origin: params.origin.toUpperCase(),
      destination: params.destination.toUpperCase(),
      departureDate: params.departureDate,
      adults: params.adults,
      flight,
    },
  );

  if (!payment.url) {
    throw new Error("Flight payment link unavailable");
  }

  return {
    paymentUrl: payment.url,
    pricePerPersonCents: Math.round(price * 100),
    flight,
  };
}

import "server-only";

import { routestackFetch } from "@/lib/routestack/client";

type CarResult = {
  price?: number | { amount?: number };
  totalPrice?: number;
  [key: string]: unknown;
};

function readCarPrice(car: CarResult): number | null {
  if (typeof car.totalPrice === "number") return car.totalPrice;
  if (typeof car.price === "number") return car.price;
  if (car.price && typeof car.price === "object" && "amount" in car.price) {
    const amount = (car.price as { amount?: number }).amount;
    return typeof amount === "number" ? amount : null;
  }
  return null;
}

export async function searchCarOffers(params: {
  pickupLocation: string;
  pickupDate: string;
  dropoffDate: string;
}) {
  const loc = await routestackFetch<{
    success?: boolean;
    result?: Array<{ code: string; name: string }>;
  }>("/mcp/car/locations", { term: params.pickupLocation });

  const location = loc.result?.[0];
  if (!location) {
    throw new Error("Car pickup location not found");
  }

  const search = await routestackFetch<{
    success?: boolean;
    result?: { cars?: CarResult[] };
  }>("/mcp/car/search", {
    filter: {
      pickup: {
        name: location.name,
        code: location.code,
        date: params.pickupDate,
        time: "10:00",
      },
      dropoff: {
        name: location.name,
        code: location.code,
        date: params.dropoffDate,
        time: "23:59",
      },
      sortBy: {},
      findData: {},
      page: 1,
      limit: 20,
    },
  });

  const cars = (search.result?.cars ?? [])
    .slice(0, 5)
    .map((car, index) => {
      const totalPrice = readCarPrice(car);
      return {
        index,
        name:
          typeof car.name === "string"
            ? car.name
            : typeof car.category === "string"
              ? car.category
              : `Option ${index + 1}`,
        pickupLocation: location.name,
        pickupDate: params.pickupDate,
        dropoffDate: params.dropoffDate,
        totalPrice,
        totalPriceCents: totalPrice ? Math.round(totalPrice * 100) : null,
      };
    })
    .filter((c) => c.totalPriceCents != null);

  if (cars.length === 0) {
    throw new Error("No cars with pricing found");
  }

  return {
    pickupLocation: location.name,
    pickupLocationCode: location.code,
    pickupDate: params.pickupDate,
    dropoffDate: params.dropoffDate,
    cars,
  };
}

export async function bookCarQuote(params: {
  pickupLocation: string;
  pickupDate: string;
  dropoffDate: string;
}) {
  const loc = await routestackFetch<{
    success?: boolean;
    result?: Array<{ code: string; name: string }>;
  }>("/mcp/car/locations", { term: params.pickupLocation });

  const location = loc.result?.[0];
  if (!location) {
    throw new Error("Car pickup location not found");
  }

  const search = await routestackFetch<{
    success?: boolean;
    result?: { cars?: CarResult[] };
  }>("/mcp/car/search", {
    filter: {
      pickup: {
        name: location.name,
        code: location.code,
        date: params.pickupDate,
        time: "10:00",
      },
      dropoff: {
        name: location.name,
        code: location.code,
        date: params.dropoffDate,
        time: "23:59",
      },
      sortBy: {},
      findData: {},
      page: 1,
      limit: 20,
    },
  });

  const car = search.result?.cars?.[0];
  if (!car) {
    throw new Error("No cars found");
  }

  const payment = await routestackFetch<{ success?: boolean; url?: string }>(
    "/mcp/car/get-payment-url",
    {
      car,
      pickupDate: params.pickupDate,
      dropoffDate: params.dropoffDate,
      pickup: { locationCode: String(location.code) },
      dropoff: { locationCode: String(location.code) },
      portalUrl: "https://evolve.routestack.ai/carTraveller",
    },
  );

  const totalPrice = readCarPrice(car);
  if (totalPrice == null) {
    throw new Error("Car price unavailable");
  }

  if (!payment.url) {
    throw new Error("Car payment link unavailable");
  }

  return {
    paymentUrl: payment.url,
    totalPriceCents: Math.round(totalPrice * 100),
    car,
  };
}

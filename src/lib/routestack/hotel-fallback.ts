import "server-only";

import { generateObject } from "ai";
import { z } from "zod";
import { getTripModel } from "@/lib/ai/model";

const mockHotelSchema = z.object({
  token: z.string(),
  correlationId: z.string(),
  hotels: z.array(
    z.object({
      id: z.string(),
      name: z.string(),
      heroImage: z.string().optional(),
      ourprice: z.number(),
      starRating: z.number().optional(),
    }),
  ),
});

export async function generateMockHotelSearch(params: {
  destinationQuery: string;
  checkIn: string;
  checkOut: string;
  adults: number;
}) {
  const { object } = await generateObject({
    model: getTripModel(),
    schema: mockHotelSchema,
    prompt: `Generate realistic mock hotel search results for RouteStack API format.
Destination: ${params.destinationQuery}
Check-in: ${params.checkIn}, Check-out: ${params.checkOut}
Guests: ${params.adults}
Return 2-3 hotels with ourprice as nightly USD rate (not cents). Include plausible token and correlationId strings.`,
  });

  return {
    success: true,
    result: {
      token: object.token,
      correlationId: object.correlationId,
      hotels: object.hotels.map((h) => ({
        id: h.id,
        name: h.name,
        heroImage: h.heroImage,
        ourprice: h.ourprice,
        starRating: h.starRating,
      })),
    },
    mocked: true as const,
  };
}

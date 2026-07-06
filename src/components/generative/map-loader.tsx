"use client";

import dynamic from "next/dynamic";

export const TripMap = dynamic(() => import("./trip-map").then((m) => m.TripMap), {
  ssr: false,
  loading: () => (
    <div className="flex h-36 items-center justify-center rounded-lg bg-zinc-100 text-sm text-zinc-500 sm:h-48">
      Loading map…
    </div>
  ),
});

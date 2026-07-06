"use client";

function weatherInfo(code: number | undefined): { icon: string; label: string } {
  if (code == null) return { icon: "•", label: "" };
  if (code === 0) return { icon: "☀️", label: "Clear" };
  if (code <= 2) return { icon: "🌤️", label: "Partly cloudy" };
  if (code === 3) return { icon: "☁️", label: "Overcast" };
  if (code <= 48) return { icon: "🌫️", label: "Fog" };
  if (code <= 57) return { icon: "🌦️", label: "Drizzle" };
  if (code <= 67) return { icon: "🌧️", label: "Rain" };
  if (code <= 77) return { icon: "🌨️", label: "Snow" };
  if (code <= 82) return { icon: "🌧️", label: "Showers" };
  if (code <= 86) return { icon: "🌨️", label: "Snow showers" };
  return { icon: "⛈️", label: "Thunderstorm" };
}

function dayLabel(date: string) {
  const parsed = new Date(date);
  if (Number.isNaN(parsed.getTime())) return date.slice(5);
  return parsed.toLocaleDateString(undefined, { weekday: "short" });
}

export function WeatherChart({
  locationName,
  weather,
}: {
  locationName: string;
  weather: {
    daily?: {
      time?: string[];
      temperature_2m_max?: number[];
      temperature_2m_min?: number[];
      weathercode?: number[];
    };
  } | null;
}) {
  if (!weather?.daily?.time?.length) {
    return (
      <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800">
        Weather unavailable for {locationName}.
      </div>
    );
  }

  const days = weather.daily.time.slice(0, 7);
  const maxTemps = weather.daily.temperature_2m_max?.slice(0, 7) ?? [];
  const minTemps = weather.daily.temperature_2m_min?.slice(0, 7) ?? [];
  const codes = weather.daily.weathercode?.slice(0, 7) ?? [];

  const allTemps = [...maxTemps, ...minTemps].filter((t) => typeof t === "number");
  const overallMax = allTemps.length ? Math.max(...allTemps) : 0;
  const overallMin = allTemps.length ? Math.min(...allTemps) : 0;
  const span = Math.max(overallMax - overallMin, 1);

  return (
    <div className="max-w-full overflow-x-auto rounded-xl border bg-gradient-to-b from-sky-50 to-white p-3 sm:p-4">
      <div className="flex items-center gap-2">
        <span className="text-lg">🌍</span>
        <p className="font-medium text-zinc-800">7-day forecast — {locationName}</p>
      </div>
      <div className="mt-3 grid min-w-[320px] grid-cols-7 gap-1 sm:gap-2">
        {days.map((day, i) => {
          const info = weatherInfo(codes[i]);
          const max = Math.round(maxTemps[i] ?? 0);
          const min = Math.round(minTemps[i] ?? 0);
          const topPct = ((overallMax - (maxTemps[i] ?? 0)) / span) * 100;
          const heightPct = (((maxTemps[i] ?? 0) - (minTemps[i] ?? 0)) / span) * 100;
          return (
            <div
              key={day}
              className="flex flex-col items-center gap-1 rounded-lg bg-white/70 p-2 text-center"
              title={info.label}
            >
              <p className="text-[11px] font-medium text-zinc-600">
                {dayLabel(day)}
              </p>
              <span className="text-base" aria-label={info.label}>
                {info.icon}
              </span>
              <div className="relative h-16 w-2 rounded-full bg-sky-100">
                <div
                  className="absolute w-2 rounded-full bg-gradient-to-b from-orange-400 to-sky-400"
                  style={{
                    top: `${Math.max(0, Math.min(100, topPct))}%`,
                    height: `${Math.max(8, Math.min(100, heightPct))}%`,
                  }}
                />
              </div>
              <div className="text-[10px] sm:text-xs">
                <p className="font-semibold text-orange-600">{max}°</p>
                <p className="text-sky-600">{min}°</p>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

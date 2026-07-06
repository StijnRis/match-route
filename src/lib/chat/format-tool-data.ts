import { formatCurrency } from "@/lib/utils";

const FIELD_LABELS: Record<string, string> = {
  budgetCents: "Budget",
  onboardingComplete: "Onboarding complete",
  estimatedTotalCents: "Estimated total",
  destination: "Destination",
  checkIn: "Check-in",
  checkOut: "Check-out",
  query: "Search",
  prompt: "Message",
  toUserEmail: "Sent to",
  conflictType: "Conflict type",
  conflictSummary: "Summary",
  expiresInHours: "Expires in (hours)",
  question: "Question",
  options: "Options",
  leftLabel: "From",
  rightLabel: "To",
  locationName: "Location",
  lat: "Latitude",
  lng: "Longitude",
  option: "Selected option",
  cardId: "Card",
  liked: "Liked",
  value: "Rating",
  saved: "Saved",
  success: "Success",
  type: "Type",
  pace: "Pace",
  notes: "Notes",
  mustHave: "Must have",
  shouldHave: "Should have",
  couldHave: "Could have",
  wontHave: "Won't have",
  imageSearchTerm: "Image search",
  ranges: "Date ranges",
  start: "From",
  end: "Until",
  rank: "Rank",
  title: "Title",
  summary: "Summary",
};

function humanizeKey(key: string): string {
  return key
    .replace(/([A-Z])/g, " $1")
    .replace(/_/g, " ")
    .replace(/^\w/, (c) => c.toUpperCase())
    .trim();
}

function formatScalar(key: string, value: unknown): string {
  if (value === null || value === undefined || value === "") return "";
  if (key === "budgetCents" && typeof value === "number") {
    return formatCurrency(value);
  }
  if (key === "estimatedTotalCents" && typeof value === "number") {
    return formatCurrency(value);
  }
  if (typeof value === "boolean") return value ? "Yes" : "No";
  if (Array.isArray(value)) {
    if (value.length === 0) return "";
    if (typeof value[0] === "object") {
      return value
        .map((item) => formatToolData(item).join(", "))
        .filter(Boolean)
        .join(" · ");
    }
    return value.join(", ");
  }
  if (typeof value === "number") return String(value);
  return String(value);
}

export function formatToolData(data: unknown, depth = 0): string[] {
  if (data == null) return [];
  if (depth > 3) return [];

  if (typeof data !== "object") {
    return [String(data)];
  }

  if (Array.isArray(data)) {
    return data.flatMap((item) => formatToolData(item, depth + 1));
  }

  const obj = data as Record<string, unknown>;
  const lines: string[] = [];

  for (const [key, value] of Object.entries(obj)) {
    if (value === null || value === undefined || value === "") continue;
    if (key === "type" && typeof value === "string" && key in obj) {
      // skip redundant type field when we show other fields
      if (Object.keys(obj).length > 2) continue;
    }

    const label = FIELD_LABELS[key] ?? humanizeKey(key);

    if (typeof value === "object" && !Array.isArray(value)) {
      const nested = formatToolData(value, depth + 1);
      if (nested.length === 1) {
        lines.push(`${label}: ${nested[0]}`);
      } else if (nested.length > 1) {
        lines.push(label);
        nested.forEach((n) => lines.push(`  ${n}`));
      }
      continue;
    }

    const formatted = formatScalar(key, value);
    if (formatted) lines.push(`${label}: ${formatted}`);
  }

  return lines;
}

export function hasToolDetails(data: unknown): boolean {
  return formatToolData(data).length > 0;
}

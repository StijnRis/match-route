import Link from "next/link";
import { signOut } from "@/auth";
import { MatchRouteLogo } from "@/components/layout/match-route-logo";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

type TripTab = "overview" | "settings" | "conflicts";

export function TripHeader({
  tripId,
  tripTitle,
  activeTab,
  promptCount = 0,
}: {
  tripId: string;
  tripTitle: string;
  activeTab: TripTab;
  promptCount?: number;
}) {
  const tabs: { id: TripTab; label: string; href: string }[] = [
    { id: "overview", label: "Overview", href: `/trips/${tripId}` },
    { id: "settings", label: "Settings", href: `/trips/${tripId}/settings` },
    { id: "conflicts", label: "Conflicts", href: `/trips/${tripId}/conflicts` },
  ];

  return (
    <header className="shrink-0 border-b bg-white">
      <div className="mx-auto flex max-w-7xl flex-col gap-2 px-3 py-2 sm:flex-row sm:items-center sm:justify-between sm:gap-4 sm:px-4 sm:py-0 sm:h-14">
        <div className="flex min-w-0 items-center gap-2 sm:gap-4">
          <MatchRouteLogo href="/dashboard" />
          <span className="hidden text-zinc-300 sm:inline">/</span>
          <span className="truncate text-sm font-medium text-zinc-700">
            {tripTitle}
          </span>
        </div>

        <nav className="flex flex-wrap items-center gap-1">
          {tabs.map((tab) => (
            <Link
              key={tab.id}
              href={tab.href}
              className={cn(
                "rounded-md px-2.5 py-1 text-xs transition-colors sm:px-3 sm:py-1.5 sm:text-sm",
                activeTab === tab.id
                  ? "bg-zinc-900 text-white"
                  : "text-zinc-600 hover:bg-zinc-100 hover:text-zinc-900",
              )}
            >
              {tab.label}
            </Link>
          ))}
        </nav>

        <div className="flex items-center gap-2 sm:gap-3">
          {promptCount > 0 && (
            <span className="rounded-full bg-amber-100 px-2 py-0.5 text-xs font-medium text-amber-800">
              {promptCount} action{promptCount !== 1 ? "s" : ""}
            </span>
          )}
          <Link
            href="/dashboard"
            className="text-xs text-zinc-600 hover:text-zinc-900 sm:text-sm"
          >
            Dashboard
          </Link>
          <form
            action={async () => {
              "use server";
              await signOut({ redirectTo: "/login" });
            }}
          >
            <Button variant="ghost" size="sm" type="submit" className="h-8 px-2 text-xs sm:h-9 sm:px-3 sm:text-sm">
              Sign out
            </Button>
          </form>
        </div>
      </div>
    </header>
  );
}

import Link from "next/link";
import { signOut } from "@/auth";
import { MatchRouteLogo } from "@/components/layout/match-route-logo";
import { Button } from "@/components/ui/button";

export function AppHeader({
  promptCount = 0,
}: {
  promptCount?: number;
}) {
  return (
    <header className="border-b bg-white">
      <div className="mx-auto flex h-14 max-w-7xl items-center justify-between px-4">
        <MatchRouteLogo href="/dashboard" />
        <nav className="flex items-center gap-4">
          {promptCount > 0 && (
            <span className="rounded-full bg-amber-100 px-2 py-0.5 text-xs font-medium text-amber-800">
              {promptCount} action{promptCount !== 1 ? "s" : ""} needed
            </span>
          )}
          <Link href="/dashboard" className="text-sm text-zinc-600 hover:text-zinc-900">
            Dashboard
          </Link>
          <form
            action={async () => {
              "use server";
              await signOut({ redirectTo: "/login" });
            }}
          >
            <Button variant="ghost" size="sm" type="submit">
              Sign out
            </Button>
          </form>
        </nav>
      </div>
    </header>
  );
}

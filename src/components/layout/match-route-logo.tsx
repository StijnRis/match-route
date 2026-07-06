import Image from "next/image";
import Link from "next/link";
import { cn } from "@/lib/utils";

export function MatchRouteLogo({
  href = "/dashboard",
  showText = true,
  className,
}: {
  href?: string;
  showText?: boolean;
  className?: string;
}) {
  return (
    <Link
      href={href}
      className={cn("flex shrink-0 items-center gap-2", className)}
    >
      <Image src="/logo.svg" alt="" width={28} height={28} className="h-7 w-7" />
      {showText && (
        <span className="text-base font-bold tracking-tight sm:text-lg">
          MatchRoute
        </span>
      )}
    </Link>
  );
}

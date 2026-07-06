import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { routestackFetch } from "@/lib/routestack/client";

export async function POST(
  req: Request,
  { params }: { params: Promise<{ path: string[] }> },
) {
  const session = await auth();
  if (!session?.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { path } = await params;
  const endpoint = `/mcp/${path.join("/")}`;
  const body = await req.json().catch(() => ({}));

  try {
    const data = await routestackFetch(endpoint, body);
    return NextResponse.json(data);
  } catch (e) {
    return NextResponse.json(
      { error: e instanceof Error ? e.message : "RouteStack error" },
      { status: 502 },
    );
  }
}

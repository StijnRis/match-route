import { searchUnsplashImage } from "@/lib/images/unsplash";

export async function GET(req: Request) {
  const query = new URL(req.url).searchParams.get("q")?.trim();
  if (!query) {
    return Response.json({ url: null }, { status: 400 });
  }

  const url = await searchUnsplashImage(query);
  return Response.json({ url: url ?? null });
}

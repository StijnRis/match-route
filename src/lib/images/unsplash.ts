const UNSPLASH_API = "https://api.unsplash.com";

export async function searchUnsplashImage(query: string): Promise<string | undefined> {
  const accessKey = process.env.UNSPLASH_ACCESS_KEY;
  if (!accessKey || !query.trim()) return undefined;

  try {
    const url = new URL("/search/photos", UNSPLASH_API);
    url.searchParams.set("query", query.trim());
    url.searchParams.set("per_page", "1");
    url.searchParams.set("orientation", "landscape");

    const res = await fetch(url.toString(), {
      headers: { Authorization: `Client-ID ${accessKey}` },
      next: { revalidate: 86400 },
    });

    if (!res.ok) {
      console.warn("[unsplash] search failed", res.status, query);
      return undefined;
    }

    const data = (await res.json()) as {
      results?: Array<{ urls?: { regular?: string; small?: string } }>;
    };

    const photo = data.results?.[0];
    return photo?.urls?.regular ?? photo?.urls?.small;
  } catch (error) {
    console.warn("[unsplash] error", query, error);
    return undefined;
  }
}

export async function resolveImageSearchTerm(
  searchTerm?: string,
  existingUrl?: string,
): Promise<string | undefined> {
  if (existingUrl) return existingUrl;
  if (!searchTerm) return undefined;
  return searchUnsplashImage(searchTerm);
}

export async function withResolvedImage<T extends { imageUrl?: string; imageSearchTerm?: string }>(
  item: T,
): Promise<T & { imageUrl?: string }> {
  const imageUrl = await resolveImageSearchTerm(item.imageSearchTerm, item.imageUrl);
  return imageUrl ? { ...item, imageUrl } : item;
}

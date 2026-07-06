type SwipeCard = {
  id: string;
  title: string;
  description?: string;
  imageUrl?: string;
  imageSearchTerm?: string;
};

export function normalizeToolResult(result: unknown): Record<string, unknown> | null {
  if (!result || typeof result !== "object") return null;

  const data = result as Record<string, unknown>;

  if (
    data.type === "tool-result" &&
    data.output &&
    typeof data.output === "object"
  ) {
    return data.output as Record<string, unknown>;
  }

  return data;
}

export function mergeSwipeDeckCards(
  input: unknown,
  output: unknown,
): SwipeCard[] {
  const inputCards = extractCards(input);
  const outputCards = extractCards(output);
  if (outputCards.length === 0) return inputCards;

  return outputCards.map((card, index) => {
    const byId = inputCards.find((c) => c.id === card.id);
    const byIndex = inputCards[index];
    const source = byId ?? byIndex;
    return {
      ...card,
      imageUrl: card.imageUrl ?? source?.imageUrl,
      imageSearchTerm: card.imageSearchTerm ?? source?.imageSearchTerm,
      description: card.description ?? source?.description,
    };
  });
}

function extractCards(value: unknown): SwipeCard[] {
  if (!value || typeof value !== "object") return [];
  const data = value as Record<string, unknown>;
  const normalized = normalizeToolResult(value) ?? data;
  const cards = normalized.cards;
  return Array.isArray(cards) ? (cards as SwipeCard[]) : [];
}

export function placeholderImageUrl(seed: string) {
  const safe = seed.trim() || "trip";
  return `https://picsum.photos/seed/${encodeURIComponent(safe)}/800/400`;
}

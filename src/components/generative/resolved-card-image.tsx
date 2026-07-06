"use client";

import { useEffect, useMemo, useState } from "react";
import { placeholderImageUrl } from "@/lib/chat/tool-result";

export function ResolvedCardImage({
  alt,
  imageUrl,
  imageSearchTerm,
  className,
}: {
  alt: string;
  imageUrl?: string;
  imageSearchTerm?: string;
  className?: string;
}) {
  const seed = imageSearchTerm?.trim() || alt;
  const fallback = useMemo(() => placeholderImageUrl(seed), [seed]);
  const [src, setSrc] = useState(imageUrl || fallback);
  const [loading, setLoading] = useState(!imageUrl);

  useEffect(() => {
    if (imageUrl) {
      setSrc(imageUrl);
      setLoading(false);
      return;
    }

    setSrc(fallback);
    setLoading(true);

    if (!imageSearchTerm?.trim()) {
      setLoading(false);
      return;
    }

    let cancelled = false;
    fetch(`/api/images/search?q=${encodeURIComponent(imageSearchTerm.trim())}`)
      .then((r) => r.json())
      .then((data: { url?: string | null }) => {
        if (cancelled) return;
        if (data.url) setSrc(data.url);
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [imageUrl, imageSearchTerm, alt, fallback]);

  return (
    <div className={`relative overflow-hidden bg-zinc-100 ${className ?? ""}`}>
      {loading && (
        <div className="absolute inset-0 animate-pulse bg-zinc-200" aria-hidden />
      )}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={src}
        alt={alt}
        className="h-full w-full object-cover"
        onError={() => {
          if (src !== fallback) setSrc(fallback);
        }}
      />
    </div>
  );
}

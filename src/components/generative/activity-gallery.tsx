"use client";

export function ActivityGallery({
  activities,
}: {
  activities: Array<{
    id: string;
    title: string;
    imageUrl?: string;
    price?: number;
  }>;
}) {
  return (
    <div className="grid max-w-full grid-cols-1 gap-2 sm:grid-cols-2">
      {activities.map((a) => (
        <div key={a.id} className="overflow-hidden rounded-lg border">
          {a.imageUrl && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={a.imageUrl} alt={a.title} className="h-24 w-full object-cover" />
          )}
          <div className="p-2">
            <p className="text-sm font-medium">{a.title}</p>
            {a.price != null && (
              <p className="text-xs text-zinc-500">From ${a.price}</p>
            )}
          </div>
        </div>
      ))}
    </div>
  );
}

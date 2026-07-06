export function InteractionSubmitted({
  title,
  selection,
}: {
  title: string;
  selection: string;
}) {
  return (
    <div className="rounded-lg bg-emerald-50 p-3 text-sm text-emerald-800">
      <p className="font-medium">{title}</p>
      <p className="mt-1">
        You selected: <span className="font-semibold">{selection}</span>
      </p>
    </div>
  );
}

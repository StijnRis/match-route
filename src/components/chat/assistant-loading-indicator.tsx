export function AssistantLoadingIndicator() {
  return (
    <div className="mr-2 max-w-full overflow-visible rounded-lg border border-zinc-200 bg-zinc-50 p-3 text-sm sm:mr-6">
      <div className="flex items-center gap-2 text-zinc-500">
        <span className="inline-flex h-4 w-4 animate-spin rounded-full border-2 border-zinc-200 border-t-zinc-500" />
        <span className="font-medium">Loading…</span>
      </div>
    </div>
  );
}

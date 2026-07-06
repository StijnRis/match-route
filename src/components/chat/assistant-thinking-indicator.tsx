export function AssistantThinkingIndicator() {
  return (
    <div className="mr-2 max-w-full overflow-visible rounded-lg border border-zinc-200 bg-zinc-50 p-3 text-sm sm:mr-6">
      <div className="flex items-center gap-2 text-zinc-600">
        <span className="inline-flex h-4 w-4 animate-spin rounded-full border-2 border-zinc-300 border-t-zinc-700" />
        <span className="font-medium">Thinking…</span>
      </div>
    </div>
  );
}

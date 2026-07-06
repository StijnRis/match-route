"use client";

import { useState, useTransition } from "react";
import { Trash2 } from "lucide-react";
import type { UIMessage } from "ai";
import { Button } from "@/components/ui/button";
import { deleteChatMessage } from "@/lib/actions/chat";
import { MessageParts } from "./message-parts";

type ChatMember = {
  name: string;
  budgetCents: number | null;
  ranges: Array<{ start: string; end: string }>;
};

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function isPersistedMessageId(id: string) {
  return UUID_RE.test(id);
}

function localDeleteIds(messages: UIMessage[], messageId: string) {
  const index = messages.findIndex((m) => m.id === messageId);
  if (index < 0) return [messageId];

  const target = messages[index];
  const ids = [target.id];
  if (target.role === "user") {
    const next = messages[index + 1];
    if (next?.role === "assistant") ids.push(next.id);
  }
  return ids;
}

export function ChatMessageRow({
  tripId,
  message,
  messages,
  members,
  onDelete,
  footer,
}: {
  tripId: string;
  message: UIMessage;
  messages: UIMessage[];
  members: ChatMember[];
  onDelete: (deletedIds: string[]) => void;
  footer?: React.ReactNode;
}) {
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  const isUser = message.role === "user";
  const deleteHint = isUser
    ? "Delete this message and the assistant reply"
    : "Delete this message";

  function handleDelete() {
    if (pending) return;
    setError(null);

    startTransition(async () => {
      if (isPersistedMessageId(message.id)) {
        const result = await deleteChatMessage(tripId, message.id);
        if (result.error) {
          setError(result.error);
          return;
        }
        onDelete(result.deletedIds ?? [message.id]);
        return;
      }

      onDelete(localDeleteIds(messages, message.id));
    });
  }

  return (
    <div
      className={`group relative min-w-0 max-w-full ${
        isUser
          ? "ml-2 rounded-lg bg-zinc-100 p-3 text-sm sm:ml-6"
          : "mr-2 space-y-2 overflow-hidden rounded-lg border p-3 text-sm sm:mr-6"
      }`}
    >
      <div className="absolute right-2 top-2 opacity-0 transition-opacity group-hover:opacity-100 group-focus-within:opacity-100">
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="h-7 w-7 text-zinc-400 hover:text-red-600"
          disabled={pending}
          aria-label={deleteHint}
          title={deleteHint}
          onClick={handleDelete}
        >
          <Trash2 className="h-3.5 w-3.5" />
        </Button>
      </div>
      <MessageParts tripId={tripId} message={message} members={members} />
      {footer}
      {error && (
        <p className="mt-2 break-words text-xs text-red-600">{error}</p>
      )}
    </div>
  );
}

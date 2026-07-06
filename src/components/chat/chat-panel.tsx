"use client";

import { useChat } from "@ai-sdk/react";
import { DefaultChatTransport, type UIMessage } from "ai";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ScrollArea } from "@/components/ui/scroll-area";
import { dbMessagesToUIMessages } from "@/lib/chat/history";
import { consumeAssistantStream } from "@/lib/chat/parse-chat-stream";
import { ChatErrorBubble } from "./chat-error-bubble";
import { AssistantLoadingIndicator } from "./assistant-loading-indicator";
import {
  ChatInteractionProvider,
  type InteractionResponsePayload,
} from "./chat-interaction-context";
import { ChatMessageRow } from "./chat-message-row";
import { PromptQueueBanner } from "./prompt-queue-banner";
import { useTripChatBridge } from "@/components/trip/trip-chat-bridge";

type OpenPrompt = {
  id: string;
  prompt: string;
};

type ChatMember = {
  name: string;
  budgetCents: number | null;
  ranges: Array<{ start: string; end: string }>;
};

type ErrorSource = "chat" | "history" | null;

function messageHasText(message: UIMessage) {
  return message.parts.some(
    (p) => p.type === "text" && "text" in p && String(p.text).trim(),
  );
}

function getMessageText(message: UIMessage) {
  return message.parts
    .filter((p) => p.type === "text" && "text" in p)
    .map((p) => String((p as { text: string }).text))
    .join("")
    .trim();
}

function assistantHasReplyText(message: UIMessage | undefined) {
  if (!message || message.role !== "assistant") return false;
  return messageHasText(message);
}

function userMessageAlreadyShown(messages: UIMessage[], pendingText: string) {
  return messages.some(
    (m) => m.role === "user" && getMessageText(m) === pendingText.trim(),
  );
}

function getRespondingAssistant(messages: UIMessage[]): UIMessage | undefined {
  let lastUserIndex = -1;
  for (let i = messages.length - 1; i >= 0; i--) {
    if (messages[i].role === "user") {
      lastUserIndex = i;
      break;
    }
  }
  if (lastUserIndex < 0) return undefined;
  for (let i = lastUserIndex + 1; i < messages.length; i++) {
    if (messages[i].role === "assistant") return messages[i];
  }
  return undefined;
}

function ChatLoadingSpinner({ label }: { label: string }) {
  return (
    <div className="mt-2 flex items-center gap-2 text-xs text-zinc-500">
      <span className="inline-flex h-3.5 w-3.5 animate-spin rounded-full border-2 border-zinc-200 border-t-zinc-500" />
      <span>{label}</span>
    </div>
  );
}

function formatChatError(message: string | undefined) {
  if (!message) return "Something went wrong. Please try again.";
  if (
    message.includes("Stream interrupted") ||
    message.includes("Internal error") ||
    message.includes("temporary problem")
  ) {
    return "The AI service had a temporary problem. Please try again in a moment.";
  }
  return message;
}

async function reloadHistoryIfAssistantEmpty(
  tripId: string,
  setMessages: (messages: UIMessage[] | ((prev: UIMessage[]) => UIMessage[])) => void,
) {
  for (let attempt = 0; attempt < 8; attempt++) {
    if (attempt > 0) {
      await new Promise((resolve) => setTimeout(resolve, 300 + attempt * 200));
    }
    const r = await fetch(`/api/chat/${tripId}`);
    if (!r.ok) continue;
    const data = await r.json();
    const loaded = dbMessagesToUIMessages(data.history ?? []);
    const lastAssistant = [...loaded]
      .reverse()
      .find((m) => m.role === "assistant");
    if (lastAssistant && messageHasText(lastAssistant)) {
      setMessages(loaded);
      return;
    }
  }
}

export function ChatPanel({
  tripId,
  members,
  initialMessages,
}: {
  tripId: string;
  members: ChatMember[];
  initialMessages: UIMessage[];
}) {
  const { registerSend, setBusy } = useTripChatBridge();
  const router = useRouter();
  const [openPrompts, setOpenPrompts] = useState<OpenPrompt[]>([]);
  const [activePromptId, setActivePromptId] = useState<string | null>(null);
  const [historyLoaded, setHistoryLoaded] = useState(initialMessages.length > 0);
  const [historyError, setHistoryError] = useState<string | null>(null);
  const [errorSource, setErrorSource] = useState<ErrorSource>(null);
  const [interactionStreaming, setInteractionStreaming] = useState(false);
  const [pendingUserText, setPendingUserText] = useState<string | null>(null);
  const [isSending, setIsSending] = useState(false);
  const [chatError, setChatError] = useState<string | null>(null);
  const bottomRef = useRef<HTMLDivElement>(null);
  const streamSucceededRef = useRef(false);

  const scrollToBottom = useCallback(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, []);

  const transport = useMemo(
    () =>
      new DefaultChatTransport({
        api: `/api/chat/${tripId}`,
      }),
    [tripId],
  );

  const {
    messages,
    sendMessage,
    status,
    error,
    setMessages,
    regenerate,
    clearError,
  } = useChat({
    id: `trip-${tripId}`,
    messages: initialMessages,
    transport,
    onError: (err) => {
      if (streamSucceededRef.current) return;
      setIsSending(false);
      setPendingUserText(null);
      setChatError(formatChatError(err.message));
      setErrorSource("chat");
    },
    onFinish: async ({ message }) => {
      streamSucceededRef.current = true;
      setPendingUserText(null);
      setIsSending(false);
      setChatError(null);
      clearError();
      setErrorSource(null);

      if (!messageHasText(message)) {
        try {
          await reloadHistoryIfAssistantEmpty(tripId, setMessages);
        } catch (e) {
          console.error("[chat] failed to reload after empty text", e);
        }
      }

      router.refresh();
      console.info("[chat] client response finished", {
        id: message.id,
        parts: message.parts,
      });
    },
  });

  const [input, setInput] = useState("");

  const isStreaming = status === "streaming" || interactionStreaming;

  useEffect(() => {
    setBusy(isStreaming);
  }, [isStreaming, setBusy]);

  const sendUserMessage = useCallback(
    async (text: string) => {
      if (!text.trim() || status === "streaming" || interactionStreaming) return;
      clearError();
      setErrorSource(null);
      setChatError(null);
      setPendingUserText(text.trim());
      setIsSending(true);
      scrollToBottom();
      streamSucceededRef.current = false;

      await sendMessage({ text });
    },
    [
      status,
      interactionStreaming,
      sendMessage,
      clearError,
      scrollToBottom,
    ],
  );

  useEffect(() => {
    registerSend(sendUserMessage);
    return () => registerSend(null);
  }, [registerSend, sendUserMessage]);

  const loadHistory = useCallback(() => {
    setHistoryError(null);
    return fetch(`/api/chat/${tripId}`)
      .then((r) => {
        if (!r.ok) throw new Error(`Failed to load chat (${r.status})`);
        return r.json();
      })
      .then((data) => {
        const loaded = dbMessagesToUIMessages(data.history ?? []);
        if (loaded.length > 0) setMessages(loaded);
        setOpenPrompts(data.openPrompts ?? []);
        if (data.openPrompts?.[0]) {
          setActivePromptId(data.openPrompts[0].id);
        }
        setHistoryLoaded(true);
      });
  }, [tripId, setMessages]);

  useEffect(() => {
    if (historyLoaded) return;
    loadHistory().catch((e) => {
      setHistoryError(
        e instanceof Error ? e.message : "Failed to load chat history",
      );
      setErrorSource("history");
      setHistoryLoaded(true);
    });
  }, [historyLoaded, loadHistory]);

  useEffect(() => {
    fetch(`/api/chat/${tripId}`)
      .then((r) => r.json())
      .then((data) => {
        setOpenPrompts(data.openPrompts ?? []);
      })
      .catch(() => {});
  }, [tripId, messages.length]);

  useEffect(() => {
    scrollToBottom();
  }, [messages, isStreaming, scrollToBottom]);

  const handleSubmit = useCallback(
    async (e: React.FormEvent) => {
      e.preventDefault();
      if (!input.trim() || status === "streaming" || interactionStreaming) return;
      const text = input;
      setInput("");
      clearError();
      setErrorSource(null);
      setChatError(null);
      setPendingUserText(text.trim());
      setIsSending(true);
      scrollToBottom();
      streamSucceededRef.current = false;

      try {
        await sendMessage(
          { text },
          activePromptId
            ? { body: { promptResponseId: activePromptId } }
            : undefined,
        );

        if (activePromptId) {
          setOpenPrompts((prev) => prev.filter((p) => p.id !== activePromptId));
          setActivePromptId(null);
        }
      } catch (e) {
        setPendingUserText(null);
        setIsSending(false);
        setChatError(
          formatChatError(e instanceof Error ? e.message : "Send failed"),
        );
        setErrorSource("chat");
      }
    },
    [input, status, interactionStreaming, sendMessage, activePromptId, clearError, scrollToBottom],
  );

  const handleRetry = useCallback(async () => {
    if (errorSource === "history") {
      setHistoryLoaded(false);
      try {
        await loadHistory();
        setErrorSource(null);
      } catch (e) {
        setHistoryError(
          e instanceof Error ? e.message : "Failed to load chat history",
        );
      }
      return;
    }

    clearError();
    setErrorSource(null);
    setChatError(null);
    setIsSending(true);
    streamSucceededRef.current = false;
    try {
      await regenerate();
    } catch (e) {
      setChatError(
        formatChatError(e instanceof Error ? e.message : "Retry failed"),
      );
      setErrorSource("chat");
      setIsSending(false);
    }
  }, [errorSource, loadHistory, clearError, regenerate]);

  const inlineError =
    errorSource === "history"
      ? historyError
      : errorSource === "chat"
        ? chatError ?? formatChatError(error?.message)
        : null;

  const retrying =
    errorSource === "history"
      ? !historyLoaded
      : status === "streaming" || interactionStreaming;

  const notifyInteractionResponse = useCallback(
    async (interactionResponse: InteractionResponsePayload) => {
      if (status === "streaming" || interactionStreaming) return;
      setInteractionStreaming(true);
      setIsSending(true);
      clearError();
      setErrorSource(null);
      setChatError(null);
      setPendingUserText(interactionResponse.summary);
      streamSucceededRef.current = false;
      scrollToBottom();

      try {
        const res = await fetch(`/api/chat/${tripId}`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ messages, interactionResponse }),
        });

        if (!res.ok) {
          const data = await res.json().catch(() => ({}));
          throw new Error(data.error ?? `Request failed (${res.status})`);
        }

        if (!res.body) throw new Error("No response body");

        const responseMessageId = `interaction-assistant-${Date.now()}`;
        await consumeAssistantStream(res.body, responseMessageId, (message) => {
          console.info("[chat] interaction follow-up chunk", message);
          streamSucceededRef.current = true;
          clearError();
          setErrorSource(null);
          setMessages((prev) => {
            const idx = prev.findIndex((m) => m.id === message.id);
            if (idx >= 0) {
              const next = [...prev];
              next[idx] = message;
              return next;
            }
            return [...prev, message];
          });
          router.refresh();
        });

        try {
          await reloadHistoryIfAssistantEmpty(tripId, setMessages);
        } catch (e) {
          console.error("[chat] failed to reload after interaction", e);
        }
      } catch (e) {
        setChatError(
          formatChatError(e instanceof Error ? e.message : "Request failed"),
        );
        setErrorSource("chat");
      } finally {
        setPendingUserText(null);
        setInteractionStreaming(false);
        setIsSending(false);
      }
    },
    [
      status,
      interactionStreaming,
      messages,
      tripId,
      setMessages,
      clearError,
      scrollToBottom,
      router,
    ],
  );

  const respondingAssistant = useMemo(
    () => getRespondingAssistant(messages),
    [messages],
  );

  const isWaitingForAssistant =
    (isSending ||
      pendingUserText !== null ||
      status === "submitted" ||
      status === "streaming" ||
      interactionStreaming) &&
    !assistantHasReplyText(respondingAssistant);

  const handleDeleteMessages = useCallback(
    (deletedIds: string[]) => {
      const idSet = new Set(deletedIds);
      setMessages((prev) => prev.filter((m) => !idSet.has(m.id)));
    },
    [setMessages],
  );

  const showAssistantPlaceholder =
    (isSending ||
      status === "submitted" ||
      (status === "streaming" && !respondingAssistant) ||
      interactionStreaming) &&
    !respondingAssistant &&
    !chatError;

  const pendingVisible =
    pendingUserText != null &&
    !userMessageAlreadyShown(messages, pendingUserText);

  return (
    <div className="flex h-full min-h-[50vh] min-w-0 flex-col border-t bg-white lg:min-h-0 lg:border-l lg:border-t-0">
      <div className="shrink-0 border-b px-3 py-3 sm:px-4">
        <h2 className="font-semibold">Trip assistant</h2>
      </div>

      {openPrompts.length > 0 && (
        <PromptQueueBanner
          prompts={openPrompts}
          activeId={activePromptId}
          onSelect={setActivePromptId}
        />
      )}

      <ScrollArea className="min-h-0 flex-1 px-3 py-3 sm:px-4">
        <ChatInteractionProvider notifyInteractionResponse={notifyInteractionResponse}>
          <div className="min-w-0 max-w-full space-y-3 sm:space-y-4">
            {!historyLoaded && !inlineError && (
              <p className="text-sm text-zinc-500">Getting ready…</p>
            )}
            {pendingVisible && (
              <div className="ml-2 max-w-full rounded-lg bg-zinc-100 p-3 text-sm sm:ml-6">
                <p className="whitespace-pre-wrap">{pendingUserText}</p>
              </div>
            )}
            {messages.map((message) => (
              <ChatMessageRow
                key={message.id}
                tripId={tripId}
                message={message}
                messages={messages}
                members={members}
                onDelete={handleDeleteMessages}
                footer={
                  message.role === "assistant" &&
                  respondingAssistant?.id === message.id &&
                  isWaitingForAssistant ? (
                    <ChatLoadingSpinner label="Writing response…" />
                  ) : undefined
                }
              />
            ))}
            {showAssistantPlaceholder && <AssistantLoadingIndicator />}
            {inlineError && (
              <ChatErrorBubble
                message={inlineError}
                onRetry={handleRetry}
                retrying={retrying}
              />
            )}
            <div ref={bottomRef} aria-hidden />
          </div>
        </ChatInteractionProvider>
      </ScrollArea>

      <div className="shrink-0 border-t p-3 sm:p-4">
        <form onSubmit={handleSubmit} className="flex gap-2">
          <Input
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder={
              activePromptId
                ? "Respond to the action item above…"
                : "Message the trip assistant…"
            }
            disabled={isStreaming}
            className="min-w-0"
          />
          <Button
            type="submit"
            disabled={isStreaming}
            className="shrink-0"
          >
            Send
          </Button>
        </form>
      </div>
    </div>
  );
}

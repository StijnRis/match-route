"use client";

import { createContext, useContext } from "react";

export type InteractionResponsePayload = {
  kind: "poll" | "swipe" | "vibe";
  interactionId: string;
  summary: string;
};

type ChatInteractionContextValue = {
  notifyInteractionResponse: (payload: InteractionResponsePayload) => Promise<void>;
};

const ChatInteractionContext = createContext<ChatInteractionContextValue | null>(
  null,
);

export function ChatInteractionProvider({
  children,
  notifyInteractionResponse,
}: {
  children: React.ReactNode;
  notifyInteractionResponse: (payload: InteractionResponsePayload) => Promise<void>;
}) {
  return (
    <ChatInteractionContext.Provider value={{ notifyInteractionResponse }}>
      {children}
    </ChatInteractionContext.Provider>
  );
}

export function useChatInteraction() {
  return useContext(ChatInteractionContext);
}

/** @deprecated use notifyInteractionResponse */
export type PollResponsePayload = {
  question: string;
  option: string;
  interactionId: string;
};

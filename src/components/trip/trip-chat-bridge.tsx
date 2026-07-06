"use client";

import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useRef,
  useState,
} from "react";

type SendFn = (text: string) => Promise<void>;

type TripChatBridgeContextValue = {
  sendAssistantMessage: (text: string) => Promise<void>;
  isBusy: boolean;
  isReady: boolean;
  registerSend: (fn: SendFn | null) => void;
  setBusy: (busy: boolean) => void;
};

const TripChatBridgeContext = createContext<TripChatBridgeContextValue | null>(
  null,
);

export function TripChatBridgeProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const sendRef = useRef<SendFn | null>(null);
  const [isBusy, setBusy] = useState(false);
  const [isReady, setReady] = useState(false);

  const registerSend = useCallback((fn: SendFn | null) => {
    sendRef.current = fn;
    setReady(fn != null);
  }, []);

  const sendAssistantMessage = useCallback(async (text: string) => {
    if (!sendRef.current) {
      throw new Error("Chat is not ready yet");
    }
    await sendRef.current(text);
  }, []);

  const value = useMemo(
    () => ({
      sendAssistantMessage,
      isBusy,
      isReady,
      registerSend,
      setBusy,
    }),
    [sendAssistantMessage, isBusy, isReady, registerSend],
  );

  return (
    <TripChatBridgeContext.Provider value={value}>
      {children}
    </TripChatBridgeContext.Provider>
  );
}

export function useTripChatBridge() {
  const ctx = useContext(TripChatBridgeContext);
  if (!ctx) {
    throw new Error("useTripChatBridge must be used within TripChatBridgeProvider");
  }
  return ctx;
}

import { useEffect, useRef } from "react";
import type { WebSocketMessage } from "../types";
import { mockWebSocket } from "../mocks/websocket";

/**
 * Subscribe to real-time factory events via WebSocket.
 *
 * Usage:
 *   useFactoryWebSocket((message) => {
 *     if (message.type === "alert") { ... }
 *     if (message.type === "telemetry") { ... }
 *   });
 *
 * Connects on mount, unsubscribes on unmount.
 *
 * Fix: the original passed `onMessage` into an effect with `[]` deps, so the
 * first render's callback was used forever (stale closure). We keep the latest
 * callback in a ref and subscribe once.
 */
export function useFactoryWebSocket(
  onMessage: (message: WebSocketMessage) => void
) {
  const callbackRef = useRef(onMessage);
  useEffect(() => {
    callbackRef.current = onMessage;
  });

  useEffect(() => {
    mockWebSocket.connect();
    const unsubscribe = mockWebSocket.onMessage((message) => callbackRef.current(message));
    return () => {
      unsubscribe();
    };
  }, []);
}

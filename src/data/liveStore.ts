/**
 * In-memory store for everything that arrives over the socket.
 *
 *  - Live alerts are kept raw (newest first, capped at MAX_LIVE_ALERTS) and
 *    normalized at read time, so they pick up machine/zone lookups even if
 *    those finished loading after the alert arrived.
 *  - Telemetry keeps only the latest reading per machine.
 *  - Subscribers are notified at most every NOTIFY_MS so constant telemetry
 *    doesn't re-render the app several times a second.
 *  - When the feed recovers after a silence, "recover" listeners fire so REST
 *    data can be refetched to cover the gap.
 *
 * Nothing is persisted: on refresh REST reloads and the feed resumes.
 */
import { useQueryClient } from "@tanstack/react-query";
import { useEffect } from "react";
import { useFactoryWebSocket } from "../hooks/useFactoryWebSocket";
import type { MachineTelemetry, WebSocketMessage } from "../types";
import type { TelemetryReading } from "./types";

export const MAX_LIVE_ALERTS = 500;
/** Feed is "stale" after this much silence (telemetry normally every ~3s). */
export const FEED_STALE_MS = 10_000;
/** Feed is presumed "disconnected" after this much silence. */
export const FEED_DISCONNECTED_MS = 30_000;
const NOTIFY_MS = 500;
const MAX_LOG = 50;

export interface LiveAlertRecord {
  raw: unknown;
  receivedAt: number;
}

export interface LiveSnapshot {
  /** newest first */
  alerts: LiveAlertRecord[];
  telemetry: ReadonlyMap<string, TelemetryReading>;
  lastMessageAt: number | null;
  /** when the current connection started (for "connecting") */
  connectedSince: number | null;
  /** false only if the socket reported closed (the mock never does) */
  socketOpen: boolean;
  /** recent raw messages, newest first — for inspecting data */
  log: { receivedAt: number; message: WebSocketMessage }[];
  /** messages we couldn't use (unknown type, bad payload) */
  droppedMessages: number;
}

function isTelemetry(v: unknown): v is MachineTelemetry {
  if (!v || typeof v !== "object") return false;
  const t = v as Record<string, unknown>;
  return ["temperature", "vibration", "throughput", "powerDraw"].every(
    (k) => typeof t[k] === "number" && Number.isFinite(t[k])
  );
}

class LiveStore {
  private state: LiveSnapshot = {
    alerts: [],
    telemetry: new Map(),
    lastMessageAt: null,
    connectedSince: null,
    socketOpen: false,
    log: [],
    droppedMessages: 0,
  };
  private listeners = new Set<() => void>();
  private recoverListeners = new Set<() => void>();
  private notifyTimer: ReturnType<typeof setTimeout> | null = null;

  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  getSnapshot = () => this.state;

  onRecover = (listener: () => void) => {
    this.recoverListeners.add(listener);
    return () => {
      this.recoverListeners.delete(listener);
    };
  };

  setSocketOpen = (open: boolean, now = Date.now()) => {
    this.state = { ...this.state, socketOpen: open, connectedSince: open ? now : this.state.connectedSince };
    this.flush();
  };

  handleMessage = (message: WebSocketMessage, now = Date.now()) => {
    const prev = this.state;
    const next: LiveSnapshot = {
      ...prev,
      lastMessageAt: now,
      log: [{ receivedAt: now, message }, ...prev.log].slice(0, MAX_LOG),
    };
    const p = message?.payload as Record<string, unknown> | null | undefined;

    if (message?.type === "alert" && p && typeof p === "object") {
      next.alerts = [{ raw: p, receivedAt: now }, ...prev.alerts].slice(0, MAX_LIVE_ALERTS);
    } else if (message?.type === "telemetry" && p && typeof p.machineId === "string" && isTelemetry(p.telemetry)) {
      const telemetry = new Map(prev.telemetry);
      telemetry.set(p.machineId, { telemetry: p.telemetry, receivedAt: now });
      next.telemetry = telemetry;
    } else {
      next.droppedMessages = prev.droppedMessages + 1;
    }
    this.state = next;

    const wasSilent = prev.lastMessageAt !== null && now - prev.lastMessageAt >= FEED_STALE_MS;
    if (wasSilent) {
      for (const l of this.recoverListeners) l();
    }

    // New alerts show immediately; telemetry is batched.
    if (message?.type === "alert") this.flush();
    else this.scheduleNotify();
  };

  private scheduleNotify() {
    if (this.notifyTimer) return;
    this.notifyTimer = setTimeout(() => this.flush(), NOTIFY_MS);
  }

  private flush() {
    if (this.notifyTimer) clearTimeout(this.notifyTimer);
    this.notifyTimer = null;
    for (const l of this.listeners) l();
  }
}

export const liveStore = new LiveStore();

/**
 * Mount ONCE at the app root: pipes the socket into liveStore, and refetches
 * all REST data when the feed recovers from a silence.
 */
export function useLiveFeed() {
  const queryClient = useQueryClient();
  useEffect(() => {
    liveStore.setSocketOpen(true);
    return liveStore.onRecover(() => {
      queryClient.invalidateQueries();
    });
  }, [queryClient]);
  useFactoryWebSocket(liveStore.handleMessage);
}

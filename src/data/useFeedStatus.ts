/**
 * Connection + freshness. Kept separate from useFloorData because it re-renders
 * on a 1s clock; only freshness indicators should pay for that.
 */
import { useEffect, useState, useSyncExternalStore } from "react";
import { useAlerts } from "../hooks/useAlerts";
import { useFactoryStatus } from "../hooks/useFactoryStatus";
import { FEED_DISCONNECTED_MS, FEED_STALE_MS, liveStore, type LiveSnapshot } from "./liveStore";
import type { FeedStatus } from "./types";

export function useNow(intervalMs = 1000): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), intervalMs);
    return () => clearInterval(id);
  }, [intervalMs]);
  return now;
}

/**
 * Pure, so it can be tested:
 *  connecting   — just started, nothing received yet (first FEED_STALE_MS)
 *  connected    — message within FEED_STALE_MS
 *  stale        — silent FEED_STALE_MS .. FEED_DISCONNECTED_MS
 *  disconnected — silent ≥ FEED_DISCONNECTED_MS, or socket reported closed
 */
export function computeFeedStatus(
  live: Pick<LiveSnapshot, "socketOpen" | "connectedSince" | "lastMessageAt">,
  now: number
): FeedStatus {
  if (!live.socketOpen) return "disconnected";
  const heardSinceConnect =
    live.lastMessageAt !== null && live.connectedSince !== null && live.lastMessageAt >= live.connectedSince;
  const silentFor = heardSinceConnect
    ? now - live.lastMessageAt!
    : now - (live.connectedSince ?? now);
  if (!heardSinceConnect && silentFor < FEED_STALE_MS) return "connecting";
  if (silentFor < FEED_STALE_MS) return "connected";
  if (silentFor < FEED_DISCONNECTED_MS) return "stale";
  return "disconnected";
}

export interface FeedState {
  feed: FeedStatus;
  /** ms since the last socket message, null if none yet */
  feedAgeMs: number | null;
  /** can we reach the REST API? (status + alerts queries) */
  api: "loading" | "ok" | "error";
  /** the backend's own claim that it can reach the floor */
  floorConnected: boolean | null;
  /** ms since alerts were last fetched successfully, null if never */
  alertsAgeMs: number | null;
  now: number;
}

export function useFeedStatus(): FeedState {
  const now = useNow(1000);
  const live = useSyncExternalStore(liveStore.subscribe, liveStore.getSnapshot);
  const statusQ = useFactoryStatus();
  const alertsQ = useAlerts();

  let api: FeedState["api"] = "ok";
  if (statusQ.isError || alertsQ.isError) api = "error";
  else if (statusQ.isLoading || alertsQ.isLoading) api = "loading";

  return {
    feed: computeFeedStatus(live, now),
    feedAgeMs: live.lastMessageAt !== null ? now - live.lastMessageAt : null,
    api,
    floorConnected: statusQ.data ? statusQ.data.connected === true : null,
    alertsAgeMs: alertsQ.dataUpdatedAt ? now - alertsQ.dataUpdatedAt : null,
    now,
  };
}

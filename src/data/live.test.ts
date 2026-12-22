import { describe, expect, it } from "vitest";
import machinesData from "../mocks/data/machines.json";
import zonesData from "../mocks/data/zones.json";
import type { Machine, WebSocketMessage, Zone } from "../types";
import { FEED_DISCONNECTED_MS, FEED_STALE_MS, liveStore, MAX_LIVE_ALERTS } from "./liveStore";
import { buildLookups } from "./normalizeAlert";
import { computeFeedStatus } from "./useFeedStatus";
import { buildAlertList } from "./useFloorData";

const lookups = buildLookups(machinesData as unknown as Machine[], zonesData as unknown as Zone[]);
const NOW = Date.parse("2025-09-14T12:00:00Z");
const rawAlert = (id: string, over: Record<string, unknown> = {}) => ({
  id,
  machineId: "press-01",
  machineName: "Box Press #1",
  zoneId: "packaging",
  zoneName: "Packaging & Shipping",
  severity: "warning",
  message: "m",
  timestamp: "2025-09-14T11:00:00Z",
  acknowledged: false,
  ...over,
});
const live = (raw: unknown) => ({ raw, receivedAt: NOW });

describe("buildAlertList", () => {
  it("merges REST and live, REST winning on the same id", () => {
    const { alerts } = buildAlertList(
      [rawAlert("a", { message: "from rest" })],
      [live(rawAlert("a", { message: "from live" })), live(rawAlert("b"))],
      lookups,
      new Set(),
      NOW
    );
    expect(alerts.map((a) => [a.id, a.source, a.message])).toEqual([
      ["a", "api", "from rest"],
      ["b", "live", "m"],
    ]);
  });

  it("keeps the first of duplicate REST ids and reports them", () => {
    const r = buildAlertList([rawAlert("a"), rawAlert("a", { message: "dupe" })], [], lookups, new Set(), NOW);
    expect(r.alerts).toHaveLength(1);
    expect(r.duplicateIds).toEqual(["a"]);
  });

  it("counts unreadable records and flags a non-list response", () => {
    expect(buildAlertList([null, "x", rawAlert("a")], [], lookups, new Set(), NOW).unreadable).toBe(2);
    expect(buildAlertList({ oops: true }, [], lookups, new Set(), NOW).notAList).toBe(true);
    expect(buildAlertList(undefined, [], lookups, new Set(), NOW).notAList).toBe(false);
  });

  it("shows pending acknowledgements as acknowledged, REST and live alike", () => {
    const { alerts } = buildAlertList([rawAlert("a")], [live(rawAlert("b"))], lookups, new Set(["a", "b"]), NOW);
    expect(alerts.every((a) => a.acknowledged)).toBe(true);
  });
});

describe("computeFeedStatus", () => {
  const t0 = 1_000_000;
  it("connecting → connected → stale → disconnected", () => {
    const started = { socketOpen: true, connectedSince: t0, lastMessageAt: null };
    expect(computeFeedStatus(started, t0 + 1000)).toBe("connecting");
    expect(computeFeedStatus(started, t0 + FEED_STALE_MS)).toBe("stale");
    const heard = { ...started, lastMessageAt: t0 + 2000 };
    expect(computeFeedStatus(heard, t0 + 3000)).toBe("connected");
    expect(computeFeedStatus(heard, t0 + 2000 + FEED_STALE_MS)).toBe("stale");
    expect(computeFeedStatus(heard, t0 + 2000 + FEED_DISCONNECTED_MS)).toBe("disconnected");
  });

  it("is disconnected when the socket reports closed", () => {
    expect(computeFeedStatus({ socketOpen: false, connectedSince: t0, lastMessageAt: t0 }, t0)).toBe("disconnected");
  });
});

describe("liveStore", () => {
  const alertMsg = (id: string): WebSocketMessage => ({ type: "alert", payload: rawAlert(id) });

  it("caps live alerts at the newest MAX_LIVE_ALERTS", () => {
    for (let i = 0; i < MAX_LIVE_ALERTS + 5; i++) liveStore.handleMessage(alertMsg(`cap-${i}`), NOW + i);
    const { alerts } = liveStore.getSnapshot();
    expect(alerts).toHaveLength(MAX_LIVE_ALERTS);
    expect((alerts[0].raw as { id: string }).id).toBe(`cap-${MAX_LIVE_ALERTS + 4}`);
  });

  it("keeps the latest valid telemetry per machine and drops bad payloads", () => {
    const before = liveStore.getSnapshot().droppedMessages;
    const t = { temperature: 1, vibration: 2, throughput: 3, powerDraw: 4 };
    liveStore.handleMessage({ type: "telemetry", payload: { machineId: "press-01", telemetry: t } }, NOW + 10_000);
    liveStore.handleMessage(
      { type: "telemetry", payload: { machineId: "press-01", telemetry: { temperature: "hot" } } },
      NOW + 10_001
    );
    const s = liveStore.getSnapshot();
    expect(s.telemetry.get("press-01")?.telemetry).toEqual(t);
    expect(s.droppedMessages).toBe(before + 1);
  });

  it("fires recover listeners after a silence", () => {
    let recovered = 0;
    const off = liveStore.onRecover(() => recovered++);
    const last = liveStore.getSnapshot().lastMessageAt!;
    liveStore.handleMessage(alertMsg("r1"), last + 1000);
    expect(recovered).toBe(0);
    liveStore.handleMessage(alertMsg("r2"), last + 1000 + FEED_STALE_MS);
    expect(recovered).toBe(1);
    off();
  });
});

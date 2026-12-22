import { describe, expect, it } from "vitest";
import alertsData from "../mocks/data/alerts.json";
import alerts50Data from "../mocks/data/scenarios/alerts-50.json";
import machinesData from "../mocks/data/machines.json";
import zonesData from "../mocks/data/zones.json";
import type { Machine, Zone } from "../types";
import { buildLookups, normalizeAlert } from "./normalizeAlert";

const machines = machinesData as unknown as Machine[];
const zones = zonesData as unknown as Zone[];
const lookups = buildLookups(machines, zones);
const NOW = Date.parse("2025-09-14T12:00:00Z");

const byId = (id: string) => alertsData.find((a) => a.id === id)!;
const normalize = (raw: unknown, source: "api" | "live" = "api") => normalizeAlert(raw, source, lookups, NOW);

describe("normalizeAlert — known mock data", () => {
  it("passes a clean alert through with no issues (alt-001)", () => {
    const a = normalize(byId("alt-001"))!;
    expect(a).toMatchObject({
      id: "alt-001",
      machineName: "Box Press #1",
      zoneId: "packaging",
      zoneName: "Packaging & Shipping",
      severity: "critical",
      acknowledged: false,
      source: "api",
    });
    expect(a.timestamp?.toISOString()).toBe("2025-09-14T10:25:00.000Z");
    expect(a.issues).toEqual([]);
  });

  it("silently merges `machine_name` (alt-004)", () => {
    const a = normalize(byId("alt-004"))!;
    expect(a.machineName).toBe("Spot Welder #2");
    expect(a.issues).toEqual([]);
  });

  it("keeps a bogus 1969 timestamp as an issue, main field null (alt-005)", () => {
    const a = normalize(byId("alt-005"))!;
    expect(a.timestamp).toBeNull();
    expect(a.acknowledged).toBe(true);
    expect(a.issues).toHaveLength(1);
    expect(a.issues[0]).toMatchObject({ field: "timestamp", kind: "invalid", received: "1969-12-31T23:59:59Z" });
  });

  it("uses the zone list name and records the conflicting label (alt-006)", () => {
    const a = normalize(byId("alt-006"))!;
    expect(a.zoneId).toBe("assembly");
    expect(a.zoneName).toBe("Assembly Line");
    expect(a.issues).toHaveLength(1);
    expect(a.issues[0]).toMatchObject({
      field: "zoneName",
      kind: "conflict",
      received: "Welding Bay",
      used: "Assembly Line",
    });
  });

  it("only alt-005 and alt-006 carry issues in the default dataset", () => {
    const withIssues = alertsData.map((r) => normalize(r)!).filter((a) => a.issues.length).map((a) => a.id);
    expect(withIssues).toEqual(["alt-005", "alt-006"]);
  });

  it("normalizes all 50 stress-scenario alerts cleanly", () => {
    const cleaned = alerts50Data.map((r) => normalize(r));
    expect(cleaned.every((a) => a !== null)).toBe(true);
    expect(cleaned.filter((a) => a!.issues.length)).toEqual([]);
  });
});

describe("normalizeAlert — live alerts", () => {
  const liveAlert = {
    id: "ws-alt-1",
    machineId: "press-01",
    machineName: "Box Press #1",
    zoneId: "packaging",
    zoneName: "packaging", // socket sends the id as the name
    severity: "warning",
    message: "Coolant level running low",
    timestamp: "2025-09-14T11:59:00Z",
    acknowledged: false,
  };

  it("silently replaces a zoneName that is just the zone id", () => {
    const a = normalize(liveAlert, "live")!;
    expect(a.zoneName).toBe("Packaging & Shipping");
    expect(a.source).toBe("live");
    expect(a.issues).toEqual([]);
  });

  it("looks identical to the same alert from REST", () => {
    const live = normalize(liveAlert, "live")!;
    const rest = normalize({ ...liveAlert, zoneName: "Packaging & Shipping" }, "api")!;
    expect({ ...live, source: "x" }).toEqual({ ...rest, source: "x" });
  });

  it("does NOT stay silent when the id-like zoneName belongs to a different zone", () => {
    const a = normalize({ ...liveAlert, zoneId: "welding", zoneName: "welding" }, "live")!;
    expect(a.zoneId).toBe("packaging");
    expect(a.zoneName).toBe("Packaging & Shipping");
    expect(a.issues.map((i) => i.field)).toEqual(["zoneId", "zoneName"]);
  });
});

describe("normalizeAlert — edge cases", () => {
  const base = byId("alt-001");

  it("unknown severity becomes 'other' and keeps the received value", () => {
    const a = normalize({ ...base, severity: "URGENT!!" })!;
    expect(a.severity).toBe("other");
    expect(a.issues[0]).toMatchObject({ field: "severity", kind: "invalid", received: "URGENT!!" });
  });

  it("accepts severity with odd casing/whitespace without an issue", () => {
    const a = normalize({ ...base, severity: " Critical " })!;
    expect(a.severity).toBe("critical");
    expect(a.issues).toEqual([]);
  });

  it("keeps an alert for an unknown machine and flags it", () => {
    const a = normalize({ ...base, machineId: "ghost-99", machineName: "Ghost", zoneId: "packaging" })!;
    expect(a.machineName).toBe("Ghost");
    expect(a.zoneName).toBe("Packaging & Shipping");
    expect(a.issues[0]).toMatchObject({ field: "machineId", kind: "invalid", received: "ghost-99" });
  });

  it("names an unknown machine with no name 'Unknown machine (id)'", () => {
    const { machineName: _drop, ...rest } = base;
    const a = normalize({ ...rest, machineId: "ghost-99" })!;
    expect(a.machineName).toBe("Unknown machine (ghost-99)");
  });

  it("records a machine name that disagrees with the machine list", () => {
    const a = normalize({ ...base, machineName: "Box Press #9" })!;
    expect(a.machineName).toBe("Box Press #1");
    expect(a.issues[0]).toMatchObject({ field: "machineName", kind: "conflict", received: "Box Press #9" });
  });

  it("records two different names under both spellings", () => {
    const a = normalize({ ...base, machine_name: "Other Name" })!;
    expect(a.issues).toHaveLength(1);
    expect(a.issues[0]).toMatchObject({ field: "machineName", kind: "conflict" });
  });

  it("flags future and unparseable timestamps", () => {
    expect(normalize({ ...base, timestamp: "2030-01-01T00:00:00Z" })!.timestamp).toBeNull();
    expect(normalize({ ...base, timestamp: "yesterday-ish" })!.issues[0].kind).toBe("invalid");
    expect(normalize({ ...base, timestamp: undefined })!.issues[0].kind).toBe("missing");
  });

  it("treats a missing/invalid acknowledged flag as unacknowledged", () => {
    const a = normalize({ ...base, acknowledged: "yes" })!;
    expect(a.acknowledged).toBe(false);
    expect(a.issues[0]).toMatchObject({ field: "acknowledged", kind: "invalid", received: "yes" });
  });

  it("generates a stable id when missing", () => {
    const { id: _drop, ...rest } = base;
    const a1 = normalize(rest)!;
    const a2 = normalize(rest)!;
    expect(a1.id).toBe(a2.id);
    expect(a1.id.startsWith("generated:")).toBe(true);
    expect(a1.issues[0]).toMatchObject({ field: "id", kind: "missing" });
  });

  it("returns null for records that aren't objects", () => {
    for (const junk of [null, undefined, "alert", 42, ["a"]]) {
      expect(normalize(junk)).toBeNull();
    }
  });

  it("skips unknown-machine checks until lookups are ready", () => {
    const notReady = buildLookups(undefined, undefined);
    const a = normalizeAlert(base, "api", notReady, NOW)!;
    expect(a.machineName).toBe("Box Press #1");
    expect(a.zoneName).toBe("Packaging & Shipping");
    expect(a.issues).toEqual([]);
  });
});

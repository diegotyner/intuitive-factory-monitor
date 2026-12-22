import { describe, expect, it } from "vitest";
import machinesData from "../mocks/data/machines.json";
import zonesData from "../mocks/data/zones.json";
import { buildLookups, normalizeAlert } from "./normalizeAlert";
import { normalizeList, normalizeMachine, normalizeZone } from "./normalizeStructure";
import { UNASSIGNED_ZONE_ID } from "./types";

const zoneIds = new Set(zonesData.map((z) => z.id));
const goodZone = zonesData[0];
const goodMachine = machinesData[0];

describe("normalizeZone", () => {
  it("passes every mock zone through with no issues", () => {
    for (const z of zonesData) expect(normalizeZone(z)!.issues).toEqual([]);
  });

  it("maps an unrecognized or missing health to 'unknown' and keeps the received value", () => {
    const z = normalizeZone({ ...goodZone, health: "on fire" })!;
    expect(z.health).toBe("unknown");
    expect(z.issues[0]).toMatchObject({ field: "health", received: "on fire", used: "unknown" });
    expect(normalizeZone({ ...goodZone, health: undefined })!.health).toBe("unknown");
  });

  it("accepts health with odd casing", () => {
    expect(normalizeZone({ ...goodZone, health: " Faulted " })!).toMatchObject({ health: "faulted", issues: [] });
  });

  it("falls back to the id for a missing name", () => {
    const z = normalizeZone({ ...goodZone, name: "" })!;
    expect(z.name).toBe("assembly");
    expect(z.issues[0].field).toBe("name");
  });

  it("records an invalid machine count as null", () => {
    for (const bad of [-1, 2.5, "4", null]) {
      const z = normalizeZone({ ...goodZone, machineCount: bad })!;
      expect(z.reportedMachineCount).toBeNull();
      expect(z.issues[0].field).toBe("machineCount");
    }
  });

  it("returns null for records without an id or that aren't objects", () => {
    for (const junk of [null, "zone", 3, [], { name: "No id" }]) expect(normalizeZone(junk)).toBeNull();
  });
});

describe("normalizeMachine", () => {
  it("passes every mock machine through with no issues", () => {
    for (const m of machinesData) expect(normalizeMachine(m, zoneIds)!.issues).toEqual([]);
  });

  it("maps an unrecognized status to 'unknown' and keeps the received value", () => {
    const m = normalizeMachine({ ...goodMachine, status: "offline" }, zoneIds)!;
    expect(m.status).toBe("unknown");
    expect(m.issues[0]).toMatchObject({ field: "status", received: "offline" });
  });

  it("nulls invalid telemetry values individually and records them", () => {
    const m = normalizeMachine({ ...goodMachine, telemetry: { temperature: null, vibration: "x", throughput: 5, powerDraw: NaN } }, zoneIds)!;
    expect(m.restTelemetry).toEqual({ temperature: null, vibration: null, throughput: 5, powerDraw: null });
    expect(m.issues[0]).toMatchObject({ field: "telemetry", received: { temperature: null, vibration: "x", powerDraw: NaN } });
  });

  it("handles a missing telemetry object", () => {
    const m = normalizeMachine({ ...goodMachine, telemetry: undefined }, zoneIds)!;
    expect(Object.values(m.restTelemetry).every((v) => v === null)).toBe(true);
  });

  it("parses lastUpdated, or null + issue when unreadable", () => {
    expect(normalizeMachine(goodMachine, zoneIds)!.lastUpdated?.toISOString()).toBe("2025-09-14T10:30:00.000Z");
    const m = normalizeMachine({ ...goodMachine, lastUpdated: "garbage" }, zoneIds)!;
    expect(m.lastUpdated).toBeNull();
    expect(m.issues[0]).toMatchObject({ field: "lastUpdated", received: "garbage" });
  });

  it("sends a machine with an unknown or missing zone to Unassigned", () => {
    expect(normalizeMachine({ ...goodMachine, zoneId: "basement" }, zoneIds)!).toMatchObject({
      zoneId: UNASSIGNED_ZONE_ID,
      issues: [{ field: "zoneId", received: "basement" }],
    });
    expect(normalizeMachine({ ...goodMachine, zoneId: undefined }, zoneIds)!.zoneId).toBe(UNASSIGNED_ZONE_ID);
  });

  it("skips the unknown-zone check until zones have loaded", () => {
    expect(normalizeMachine({ ...goodMachine, zoneId: "basement" }, null)!).toMatchObject({ zoneId: "basement", issues: [] });
  });

  it("returns null for records without an id", () => {
    expect(normalizeMachine({ ...goodMachine, id: undefined }, zoneIds)).toBeNull();
  });
});

describe("normalizeList", () => {
  it("skips unreadable records and duplicate ids, reporting both", () => {
    const r = normalizeList([goodZone, { ...goodZone, name: "Dupe" }, null, { name: "no id" }], normalizeZone, "zone");
    expect(r.items.map((z) => z.name)).toEqual(["Assembly Line"]);
    expect(r.issues.map((i) => i.note)).toEqual([
      "2 zone record(s) were unreadable (no id) and skipped",
      "Duplicate zone ids (kept the first): assembly",
    ]);
  });

  it("flags a response that isn't a list", () => {
    const r = normalizeList({ oops: true }, normalizeZone, "zone");
    expect(r.items).toEqual([]);
    expect(r.issues[0].note).toBe("The zone response was not a list");
  });

  it("returns nothing (and no issues) while not loaded", () => {
    expect(normalizeList(undefined, normalizeZone, "zone")).toEqual({ items: [], issues: [] });
  });
});

describe("alerts on unassigned machines / unknown zones", () => {
  const orphan = normalizeMachine({ ...goodMachine, id: "orphan-1", name: "Orphan", zoneId: "basement" }, zoneIds)!;
  const zones = zonesData.map((z) => normalizeZone(z)!);
  const lookups = buildLookups([orphan], zones);
  const NOW = Date.parse("2025-09-14T12:00:00Z");
  const base = { id: "a", severity: "warning", message: "m", timestamp: "2025-09-14T11:00:00Z", acknowledged: false };

  it("an alert on an orphan machine lands in Unassigned without a spurious zone conflict", () => {
    const a = normalizeAlert({ ...base, machineId: "orphan-1", machineName: "Orphan", zoneId: "basement", zoneName: "Basement" }, "api", lookups, NOW)!;
    expect(a.zoneId).toBe(UNASSIGNED_ZONE_ID);
    expect(a.zoneName).toBe("Unassigned");
    expect(a.issues.map((i) => i.field)).toEqual(["zoneId"]); // one issue: zone not in list
  });

  it("an alert with an unknown machine and unknown zone lands in Unassigned", () => {
    const a = normalizeAlert({ ...base, machineId: "ghost", zoneId: "attic" }, "api", lookups, NOW)!;
    expect(a.zoneId).toBe(UNASSIGNED_ZONE_ID);
    expect(a.issues.map((i) => i.field)).toEqual(["machineId", "zoneId"]);
  });
});

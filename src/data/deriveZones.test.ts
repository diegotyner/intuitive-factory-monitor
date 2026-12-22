import { describe, expect, it } from "vitest";
import alertsData from "../mocks/data/alerts.json";
import machinesData from "../mocks/data/machines.json";
import zonesData from "../mocks/data/zones.json";
import type { Machine, Zone } from "../types";
import { buildMachineViews, buildZoneViews, countOpen, deriveZoneHealth } from "./deriveZones";
import { buildLookups, normalizeAlert } from "./normalizeAlert";
import type { CleanAlert, TelemetryReading } from "./types";

const machines = machinesData as unknown as Machine[];
const zones = zonesData as unknown as Zone[];
const lookups = buildLookups(machines, zones);
const NOW = Date.parse("2025-09-14T12:00:00Z");
const alerts = alertsData.map((a) => normalizeAlert(a, "api", lookups, NOW)!);

const machine = (id: string) => machines.find((m) => m.id === id)!;
const alert = (over: Partial<CleanAlert>): CleanAlert => ({
  id: "x",
  machineId: "cnc-mill-01",
  machineName: "CNC Mill #1",
  zoneId: "assembly",
  zoneName: "Assembly Line",
  severity: "info",
  message: "m",
  timestamp: null,
  acknowledged: false,
  source: "api",
  issues: [],
  ...over,
});

describe("deriveZoneHealth", () => {
  const running = machine("cnc-mill-01");

  it("is healthy with running machines and only info alerts", () => {
    expect(deriveZoneHealth([running], [alert({ severity: "info" })])).toEqual({ health: "healthy", reasons: [] });
  });

  it("ignores idle machines", () => {
    expect(deriveZoneHealth([machine("spray-02")], []).health).toBe("healthy");
  });

  it("is degraded by maintenance or an open warning", () => {
    expect(deriveZoneHealth([machine("conveyor-04")], []).health).toBe("degraded");
    expect(deriveZoneHealth([running], [alert({ severity: "warning" })]).health).toBe("degraded");
  });

  it("is faulted by a machine in error, an open critical, or an open 'other'", () => {
    expect(deriveZoneHealth([machine("welder-02")], []).health).toBe("faulted");
    expect(deriveZoneHealth([running], [alert({ severity: "critical" })]).health).toBe("faulted");
    expect(deriveZoneHealth([running], [alert({ severity: "other" })]).health).toBe("faulted");
  });

  it("does not count acknowledged alerts", () => {
    expect(deriveZoneHealth([running], [alert({ severity: "critical", acknowledged: true })]).health).toBe("healthy");
  });

  it("explains itself", () => {
    const { reasons } = deriveZoneHealth(
      [machine("welder-02"), machine("conveyor-04")],
      [alert({ severity: "critical" }), alert({ severity: "warning" }), alert({ severity: "warning" })]
    );
    expect(reasons).toEqual([
      "Spot Welder #2 is in error",
      "1 unacknowledged critical alert",
      "Shipping Conveyor is in maintenance",
      "2 unacknowledged warnings",
    ]);
  });
});

describe("countOpen", () => {
  it("counts unacknowledged alerts by severity", () => {
    expect(countOpen(alerts)).toEqual({ critical: 2, warning: 2, info: 1, other: 0, total: 5 });
  });
});

describe("buildMachineViews", () => {
  it("overlays live telemetry and keeps the REST baseline", () => {
    const reading: TelemetryReading = {
      telemetry: { temperature: 99, vibration: 1, throughput: 2, powerDraw: 3 },
      receivedAt: 123,
    };
    const views = buildMachineViews(machines, new Map([["press-01", reading]]));
    const press = views.find((m) => m.id === "press-01")!;
    expect(press.currentTelemetry.temperature).toBe(99);
    expect(press.restTelemetry.temperature).toBe(78.9);
    expect(press.live?.receivedAt).toBe(123);

    const mill = views.find((m) => m.id === "cnc-mill-01")!;
    expect(mill.live).toBeNull();
    expect(mill.currentTelemetry).toBe(mill.restTelemetry);
  });
});

describe("buildZoneViews — default mock data", () => {
  const views = buildZoneViews(zones, buildMachineViews(machines, new Map()), alerts);
  const zone = (id: string) => views.find((z) => z.id === id)!;

  it("keeps the API health as the main field", () => {
    expect(views.map((z) => [z.id, z.health])).toEqual([
      ["assembly", "healthy"],
      ["welding", "degraded"],
      ["painting", "healthy"],
      ["packaging", "faulted"],
    ]);
  });

  it("flags Welding: API says degraded, data says faulted", () => {
    const w = zone("welding");
    expect(w.derivedHealth).toBe("faulted");
    expect(w.healthMismatch).toBe(true);
    expect(w.issues.find((i) => i.field === "health")).toMatchObject({ received: "degraded" });
  });

  it("agrees with the API for the other zones", () => {
    for (const id of ["assembly", "painting", "packaging"]) expect(zone(id).healthMismatch).toBe(false);
  });

  it("counts Painting's machines from the list (3), keeping the reported 4", () => {
    const p = zone("painting");
    expect(p.machineCount).toBe(3);
    expect(p.reportedMachineCount).toBe(4);
    expect(p.issues.find((i) => i.field === "machineCount")).toMatchObject({ received: 4, used: 3 });
  });

  it("totals 14 machines across zones", () => {
    expect(views.reduce((n, z) => n + z.machineCount, 0)).toBe(14);
  });

  it("assigns alt-006 to Assembly (machine's zone), not Welding", () => {
    expect(zone("assembly").openAlerts.info).toBe(1);
    expect(zone("welding").openAlerts).toEqual({ critical: 1, warning: 2, info: 0, other: 0, total: 3 });
  });
});

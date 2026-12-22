import { describe, expect, it } from "vitest";
import type { CleanAlert } from "../data/types";
import { groupAlerts } from "./alertGroups";

const a = (id: string, over: Partial<CleanAlert>): CleanAlert => ({
  id,
  machineId: "m1",
  machineName: "Machine 1",
  zoneId: "z1",
  zoneName: "Zone 1",
  severity: "info",
  message: "",
  timestamp: null,
  acknowledged: false,
  source: "api",
  issues: [],
  ...over,
});

describe("groupAlerts", () => {
  const alerts = [
    a("1", { severity: "info", machineId: "m1", machineName: "Press" }),
    a("2", { severity: "critical", machineId: "m2", machineName: "Welder" }),
    a("3", { severity: "warning", machineId: "m1", machineName: "Press" }),
    a("4", { severity: "critical", machineId: "m3", machineName: "Arm", acknowledged: true }),
  ];

  it("by severity: worst first, keeping input order inside groups", () => {
    const g = groupAlerts(alerts, "severity", []);
    expect(g.map((x) => [x.key, x.alerts.map((y) => y.id)])).toEqual([
      ["critical", ["2", "4"]],
      ["warning", ["3"]],
      ["info", ["1"]],
    ]);
  });

  it("by machine: worst OPEN alert first (acknowledged criticals don't count), then most open", () => {
    const g = groupAlerts(alerts, "machine", []);
    expect(g.map((x) => x.label)).toEqual(["Welder", "Press", "Arm"]);
  });
});

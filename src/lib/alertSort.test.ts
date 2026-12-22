import { describe, expect, it } from "vitest";
import type { CleanAlert } from "../data/types";
import { sortAlerts } from "./alertSort";

const a = (id: string, over: Partial<CleanAlert>): CleanAlert => ({
  id,
  machineId: "m",
  machineName: "M",
  zoneId: "z",
  zoneName: "Z",
  severity: "info",
  message: "",
  timestamp: new Date("2025-09-14T10:00:00Z"),
  acknowledged: false,
  source: "api",
  issues: [],
  ...over,
});

describe("sortAlerts", () => {
  it("orders open before acked, then other > critical > warning > info, newest first, unknown time last", () => {
    const sorted = sortAlerts([
      a("acked-crit", { severity: "critical", acknowledged: true }),
      a("info", { severity: "info" }),
      a("crit-old", { severity: "critical", timestamp: new Date("2025-09-14T09:00:00Z") }),
      a("crit-unknown", { severity: "critical", timestamp: null }),
      a("crit-new", { severity: "critical", timestamp: new Date("2025-09-14T11:00:00Z") }),
      a("other", { severity: "other" }),
      a("warn", { severity: "warning" }),
    ]);
    expect(sorted.map((x) => x.id)).toEqual([
      "other",
      "crit-new",
      "crit-old",
      "crit-unknown",
      "warn",
      "info",
      "acked-crit",
    ]);
  });
});

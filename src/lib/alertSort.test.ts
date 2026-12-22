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

describe("sortAlerts options", () => {
  const list = [
    a("old", { timestamp: new Date("2025-09-14T08:00:00Z"), severity: "critical" }),
    a("new", { timestamp: new Date("2025-09-14T12:00:00Z"), severity: "info" }),
    a("unknown", { timestamp: null, severity: "critical" }),
    a("acked-newest", { timestamp: new Date("2025-09-14T13:00:00Z"), acknowledged: true }),
  ];

  it("newest first, time unknown last, acked last by default", () => {
    expect(sortAlerts(list, { sort: "newest" }).map((x) => x.id)).toEqual(["new", "old", "unknown", "acked-newest"]);
  });

  it("oldest first still puts time unknown last", () => {
    expect(sortAlerts(list, { sort: "oldest" }).map((x) => x.id)).toEqual(["old", "new", "unknown", "acked-newest"]);
  });

  it("mixes acknowledged alerts in when ackedLast is off", () => {
    expect(sortAlerts(list, { sort: "newest", ackedLast: false }).map((x) => x.id)).toEqual([
      "acked-newest",
      "new",
      "old",
      "unknown",
    ]);
  });
});

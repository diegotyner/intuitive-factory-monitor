/**
 * Group an already-sorted alert list. Alerts keep their order inside each group.
 *  - severity: worst first (unclassified, critical, warning, info)
 *  - zone:     most urgent zone first (same order as the Overview)
 *  - machine:  machines with the worst open alert first, then most open alerts
 */
import type { CleanAlert, Severity, ZoneView } from "../data/types";
import { SEVERITY_ORDER } from "./alertSort";
import { compareZonesByUrgency } from "./zoneSort";

export type AlertGrouping = "severity" | "zone" | "machine";

export interface AlertGroup {
  key: string;
  label: string;
  /** set when grouping by severity */
  severity?: Severity;
  /** set when grouping by zone */
  zone?: ZoneView;
  /** set when grouping by machine: the machine's zone, for the subtitle */
  zoneName?: string;
  alerts: CleanAlert[];
}

const SEV_RANK = Object.fromEntries(SEVERITY_ORDER.map((s, i) => [s, i])) as Record<Severity, number>;

function worstOpenRank(alerts: CleanAlert[]): number {
  return Math.min(...alerts.filter((a) => !a.acknowledged).map((a) => SEV_RANK[a.severity]), 99);
}

export function groupAlerts(alerts: CleanAlert[], by: AlertGrouping, zones: ZoneView[]): AlertGroup[] {
  const buckets = new Map<string, CleanAlert[]>();
  const keyOf = (a: CleanAlert) => (by === "severity" ? a.severity : by === "zone" ? a.zoneId : a.machineId);
  for (const a of alerts) {
    const k = keyOf(a);
    const list = buckets.get(k);
    if (list) list.push(a);
    else buckets.set(k, [a]);
  }

  if (by === "severity") {
    return SEVERITY_ORDER.filter((s) => buckets.has(s)).map((s) => ({ key: s, label: s, severity: s, alerts: buckets.get(s)! }));
  }

  if (by === "zone") {
    const zoneById = new Map(zones.map((z) => [z.id, z]));
    return [...buckets.entries()]
      .map(([id, list]) => ({ key: id, label: zoneById.get(id)?.name ?? list[0].zoneName, zone: zoneById.get(id), alerts: list }))
      .sort((a, b) => (a.zone && b.zone ? compareZonesByUrgency(a.zone, b.zone) : a.zone ? -1 : b.zone ? 1 : a.label.localeCompare(b.label)));
  }

  return [...buckets.entries()]
    .map(([id, list]) => ({ key: id, label: list[0].machineName, zoneName: list[0].zoneName, alerts: list }))
    .sort(
      (a, b) =>
        worstOpenRank(a.alerts) - worstOpenRank(b.alerts) ||
        b.alerts.filter((x) => !x.acknowledged).length - a.alerts.filter((x) => !x.acknowledged).length ||
        a.label.localeCompare(b.label)
    );
}

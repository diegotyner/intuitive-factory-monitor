/**
 * Pure: combine machines, live telemetry and clean alerts into zone views.
 *
 * Rules (AGENT-PLAN.md):
 *  - Main `health` = API value; our derived health + reasons kept alongside, mismatch recorded.
 *  - Machine counts come from the machine list; the reported count is kept, mismatch recorded.
 *  - Telemetry: live reading if we have one, else REST; both kept.
 */
import type { Machine, Zone } from "../types";
import type {
  AlertCounts,
  CleanAlert,
  DataIssue,
  Health,
  MachineView,
  TelemetryReading,
  ZoneView,
} from "./types";

export function buildMachineViews(
  machines: Machine[],
  telemetry: ReadonlyMap<string, TelemetryReading>
): MachineView[] {
  return machines.map((m) => {
    const live = telemetry.get(m.id) ?? null;
    return {
      ...m,
      restTelemetry: m.telemetry,
      live,
      currentTelemetry: live?.telemetry ?? m.telemetry,
    };
  });
}

/** Unacknowledged alerts by severity. */
export function countOpen(alerts: CleanAlert[]): AlertCounts {
  const counts: AlertCounts = { critical: 0, warning: 0, info: 0, other: 0, total: 0 };
  for (const a of alerts) {
    if (a.acknowledged) continue;
    counts[a.severity]++;
    counts.total++;
  }
  return counts;
}

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

/**
 * - faulted:  any machine in error, or any unacknowledged critical (or unrecognized-severity) alert
 * - degraded: any machine in maintenance, or any unacknowledged warning
 * - healthy:  otherwise (idle machines and info alerts don't count)
 */
export function deriveZoneHealth(
  machines: Machine[],
  zoneAlerts: CleanAlert[]
): { health: Health; reasons: string[] } {
  const faulted: string[] = [];
  const degraded: string[] = [];

  for (const m of machines) {
    if (m.status === "error") faulted.push(`${m.name} is in error`);
    else if (m.status === "maintenance") degraded.push(`${m.name} is in maintenance`);
  }
  const open = countOpen(zoneAlerts);
  if (open.critical) faulted.push(`${plural(open.critical, "unacknowledged critical alert")}`);
  if (open.other) faulted.push(`${plural(open.other, "unacknowledged alert")} with unrecognized severity`);
  if (open.warning) degraded.push(`${plural(open.warning, "unacknowledged warning")}`);

  if (faulted.length) return { health: "faulted", reasons: [...faulted, ...degraded] };
  if (degraded.length) return { health: "degraded", reasons: degraded };
  return { health: "healthy", reasons: [] };
}

export function buildZoneViews(zones: Zone[], machines: MachineView[], alerts: CleanAlert[]): ZoneView[] {
  return zones.map((z) => {
    const zoneMachines = machines.filter((m) => m.zoneId === z.id);
    const zoneAlerts = alerts.filter((a) => a.zoneId === z.id);
    const { health: derivedHealth, reasons } = deriveZoneHealth(zoneMachines, zoneAlerts);

    const issues: DataIssue[] = [];
    if (z.machineCount !== zoneMachines.length) {
      issues.push({
        field: "machineCount",
        received: z.machineCount,
        used: zoneMachines.length,
        note: `${z.name} reports ${z.machineCount} machines; ${zoneMachines.length} found in the machine list`,
      });
    }
    if (z.health !== derivedHealth) {
      issues.push({
        field: "health",
        received: z.health,
        used: z.health,
        note: `API says ${z.name} is ${z.health}; machine and alert data suggest ${derivedHealth}`,
      });
    }

    return {
      id: z.id,
      name: z.name,
      health: z.health,
      derivedHealth,
      derivedHealthReasons: reasons,
      healthMismatch: z.health !== derivedHealth,
      machines: zoneMachines,
      machineCount: zoneMachines.length,
      reportedMachineCount: z.machineCount,
      openAlerts: countOpen(zoneAlerts),
      issues,
    };
  });
}

/**
 * Pure: combine clean zones, clean machines, live telemetry and clean alerts into zone views.
 *
 * Rules (AGENT-PLAN.md):
 *  - Main `health` = API value ("unknown" if unrecognized); our derived health + reasons
 *    kept alongside, mismatch recorded.
 *  - Machine counts come from the machine list; the reported count is kept, mismatch recorded.
 *  - Telemetry: live reading if we have one, else REST; both kept.
 *  - Machines whose zone isn't in the zone list appear in a synthetic "Unassigned" zone.
 */
import {
  UNASSIGNED_ZONE_ID,
  type AlertCounts,
  type CleanAlert,
  type CleanMachine,
  type CleanZone,
  type DataIssue,
  type DerivedHealth,
  type MachineView,
  type TelemetryReading,
  type ZoneView,
} from "./types";

export function buildMachineViews(
  machines: CleanMachine[],
  telemetry: ReadonlyMap<string, TelemetryReading>
): MachineView[] {
  return machines.map((m) => {
    const live = telemetry.get(m.id) ?? null;
    return { ...m, live, currentTelemetry: live?.telemetry ?? m.restTelemetry };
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
 * - degraded: any machine in maintenance or with an unrecognized status, or any unacknowledged warning
 * - healthy:  otherwise (idle machines and info alerts don't count)
 */
export function deriveZoneHealth(
  machines: Pick<CleanMachine, "name" | "status">[],
  zoneAlerts: CleanAlert[]
): { health: DerivedHealth; reasons: string[] } {
  const faulted: string[] = [];
  const degraded: string[] = [];

  for (const m of machines) {
    if (m.status === "error") faulted.push(`${m.name} is in error`);
    else if (m.status === "maintenance") degraded.push(`${m.name} is in maintenance`);
    else if (m.status === "unknown") degraded.push(`${m.name} has an unknown status`);
  }
  const open = countOpen(zoneAlerts);
  if (open.critical) faulted.push(plural(open.critical, "unacknowledged critical alert"));
  if (open.other) faulted.push(`${plural(open.other, "unacknowledged alert")} with unrecognized severity`);
  if (open.warning) degraded.push(plural(open.warning, "unacknowledged warning"));

  if (faulted.length) return { health: "faulted", reasons: [...faulted, ...degraded] };
  if (degraded.length) return { health: "degraded", reasons: degraded };
  return { health: "healthy", reasons: [] };
}

function zoneView(zone: CleanZone, unassigned: boolean, machines: MachineView[], alerts: CleanAlert[]): ZoneView {
  const zoneMachines = machines.filter((m) => m.zoneId === zone.id);
  const zoneAlerts = alerts.filter((a) => a.zoneId === zone.id);
  const { health: derivedHealth, reasons } = deriveZoneHealth(zoneMachines, zoneAlerts);

  const issues: DataIssue[] = [...zone.issues];
  if (zone.reportedMachineCount !== null && zone.reportedMachineCount !== zoneMachines.length) {
    issues.push({
      field: "machineCount",
      received: zone.reportedMachineCount,
      used: zoneMachines.length,
      note: `${zone.name} reports ${zone.reportedMachineCount} machines; ${zoneMachines.length} found in the machine list`,
    });
  }
  // Only compare when the API gave a recognizable health ("unknown" already has its own issue).
  const healthMismatch = zone.health !== "unknown" && zone.health !== derivedHealth;
  if (healthMismatch) {
    issues.push({
      field: "health",
      received: zone.health,
      used: zone.health,
      note: `API says ${zone.name} is ${zone.health}; machine and alert data suggest ${derivedHealth}`,
    });
  }

  return {
    id: zone.id,
    name: zone.name,
    health: zone.health,
    derivedHealth,
    unassigned,
    derivedHealthReasons: reasons,
    healthMismatch,
    machines: zoneMachines,
    machineCount: zoneMachines.length,
    reportedMachineCount: zone.reportedMachineCount,
    openAlerts: countOpen(zoneAlerts),
    issues,
  };
}

export function buildZoneViews(zones: CleanZone[], machines: MachineView[], alerts: CleanAlert[]): ZoneView[] {
  const views = zones.map((z) => zoneView(z, false, machines, alerts));

  // Synthetic zone so machines (and their alerts) with an unknown zone never disappear.
  const orphanMachines = machines.some((m) => m.zoneId === UNASSIGNED_ZONE_ID);
  const orphanAlerts = alerts.some((a) => a.zoneId === UNASSIGNED_ZONE_ID);
  if (orphanMachines || orphanAlerts) {
    views.push(
      zoneView(
        {
          id: UNASSIGNED_ZONE_ID,
          name: "Unassigned",
          health: "unknown",
          reportedMachineCount: null,
          issues: [
            {
              field: "zoneId",
              received: null,
              used: UNASSIGNED_ZONE_ID,
              note: "These machines reference a zone that isn't in the zone list",
            },
          ],
        },
        true,
        machines,
        alerts
      )
    );
  }
  return views;
}

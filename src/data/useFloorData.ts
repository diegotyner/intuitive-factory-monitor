/**
 * THE read API for pages: REST + live data, normalized and merged.
 * Every page reads from here, so numbers and labels agree everywhere.
 *
 * Alert order is not decided here (deferred to the UX phase): REST order, then
 * live alerts newest first.
 */
import { useMemo, useSyncExternalStore } from "react";
import { usePendingAcknowledgements } from "../hooks/useAcknowledgeAlert";
import { useAlerts } from "../hooks/useAlerts";
import { useFactoryStatus } from "../hooks/useFactoryStatus";
import { useMachines } from "../hooks/useMachines";
import { useZones } from "../hooks/useZones";
import type { FactoryStatus, Machine } from "../types";
import { buildMachineViews, buildZoneViews, countOpen } from "./deriveZones";
import { liveStore, type LiveAlertRecord } from "./liveStore";
import { buildLookups, normalizeAlert, type Lookups } from "./normalizeAlert";
import type { AlertCounts, CleanAlert, DataIssue, MachineView, ZoneView } from "./types";

/**
 * Pure: raw REST alerts + raw live alerts → one deduplicated CleanAlert list.
 *  - REST wins when an id appears in both; duplicate ids within REST keep the first.
 *  - Ids with an acknowledge request in flight are shown as acknowledged (optimistic).
 */
export function buildAlertList(
  rawApi: unknown,
  liveRecords: LiveAlertRecord[],
  lookups: Lookups,
  pendingAckIds: ReadonlySet<string>,
  now: number = Date.now()
): { alerts: CleanAlert[]; unreadable: number; duplicateIds: string[]; notAList: boolean } {
  const notAList = rawApi !== undefined && !Array.isArray(rawApi);
  const byId = new Map<string, CleanAlert>();
  const duplicateIds: string[] = [];
  let unreadable = 0;

  for (const raw of Array.isArray(rawApi) ? rawApi : []) {
    const a = normalizeAlert(raw, "api", lookups, now);
    if (!a) unreadable++;
    else if (byId.has(a.id)) duplicateIds.push(a.id);
    else byId.set(a.id, a);
  }
  for (const rec of liveRecords) {
    const a = normalizeAlert(rec.raw, "live", lookups, now);
    if (!a) unreadable++;
    else if (!byId.has(a.id)) byId.set(a.id, a);
  }

  const alerts = [...byId.values()].map((a) =>
    pendingAckIds.has(a.id) && !a.acknowledged ? { ...a, acknowledged: true } : a
  );
  return { alerts, unreadable, duplicateIds, notAList };
}

export interface FloorData {
  /** true until zones, machines and alerts have each loaded once */
  isLoading: boolean;
  errors: {
    zones: Error | null;
    machines: Error | null;
    alerts: Error | null;
    status: Error | null;
  };
  status: FactoryStatus | undefined;
  zones: ZoneView[];
  machines: MachineView[];
  alerts: CleanAlert[];
  /** ids with an acknowledge request in flight */
  pendingAckIds: ReadonlySet<string>;
  totals: {
    /** counted from the machine list */
    machines: number;
    /** counted from the zone list */
    zones: number;
    machinesByStatus: Record<Machine["status"], number>;
    openAlerts: AlertCounts;
    acknowledgedAlerts: number;
  };
  /** problems with zones or the dataset as a whole */
  datasetIssues: DataIssue[];
  /** client time (ms) of the last successful load per source; 0 / null = never */
  sync: { alerts: number; zones: number; machines: number; status: number; live: number | null };
}

export function useFloorData(): FloorData {
  const zonesQ = useZones();
  const statusQ = useFactoryStatus();
  const alertsQ = useAlerts();
  const machinesQ = useMachines(zonesQ.data?.map((z) => z.id));
  const live = useSyncExternalStore(liveStore.subscribe, liveStore.getSnapshot);

  // usePendingAcknowledgements returns a new Set every render; key it by contents
  // so the memos below only recompute when the pending ids actually change.
  const pendingSet = usePendingAcknowledgements();
  const pendingKey = [...pendingSet].sort().join("|");
  const pendingAckIds = useMemo(() => pendingSet, [pendingKey]);

  const lookups = useMemo(() => buildLookups(machinesQ.data, zonesQ.data), [machinesQ.data, zonesQ.data]);

  const alertResult = useMemo(
    () => buildAlertList(alertsQ.data, live.alerts, lookups, pendingAckIds),
    [alertsQ.data, live.alerts, lookups, pendingAckIds]
  );

  const machines = useMemo(
    () => buildMachineViews(machinesQ.data ?? [], live.telemetry),
    [machinesQ.data, live.telemetry]
  );

  const zones = useMemo(
    () => buildZoneViews(zonesQ.data ?? [], machines, alertResult.alerts),
    [zonesQ.data, machines, alertResult.alerts]
  );

  const derived = useMemo(() => {
    const machinesByStatus: Record<Machine["status"], number> = { running: 0, idle: 0, error: 0, maintenance: 0 };
    for (const m of machines) if (m.status in machinesByStatus) machinesByStatus[m.status]++;
    const openAlerts = countOpen(alertResult.alerts);

    const datasetIssues: DataIssue[] = [];
    const status = statusQ.data;
    if (status && machinesQ.data && status.totalMachines !== machines.length) {
      datasetIssues.push({
        field: "status.totalMachines",
        received: status.totalMachines,
        used: machines.length,
        note: `Status reports ${status.totalMachines} machines; ${machines.length} in the machine list`,
      });
    }
    if (status && zonesQ.data && status.zoneCount !== zonesQ.data.length) {
      datasetIssues.push({
        field: "status.zoneCount",
        received: status.zoneCount,
        used: zonesQ.data.length,
        note: `Status reports ${status.zoneCount} zones; ${zonesQ.data.length} in the zone list`,
      });
    }
    if (alertResult.notAList) {
      datasetIssues.push({ field: "alerts", received: alertsQ.data, used: [], note: "Alerts response was not a list" });
    }
    if (alertResult.unreadable) {
      datasetIssues.push({
        field: "alerts",
        received: alertResult.unreadable,
        used: null,
        note: `${alertResult.unreadable} alert record(s) were unreadable and skipped`,
      });
    }
    if (alertResult.duplicateIds.length) {
      datasetIssues.push({
        field: "alerts.id",
        received: alertResult.duplicateIds,
        used: null,
        note: `Duplicate alert ids from the API (kept the first): ${alertResult.duplicateIds.join(", ")}`,
      });
    }
    for (const z of zones) datasetIssues.push(...z.issues);

    return {
      totals: {
        machines: machines.length,
        zones: zones.length,
        machinesByStatus,
        openAlerts,
        acknowledgedAlerts: alertResult.alerts.length - openAlerts.total,
      },
      datasetIssues,
    };
  }, [machines, zones, alertResult, statusQ.data, machinesQ.data, zonesQ.data, alertsQ.data]);

  return {
    isLoading: zonesQ.isLoading || machinesQ.isLoading || alertsQ.isLoading,
    errors: {
      zones: zonesQ.error,
      machines: machinesQ.error,
      alerts: alertsQ.error,
      status: statusQ.error,
    },
    status: statusQ.data,
    zones,
    machines,
    alerts: alertResult.alerts,
    pendingAckIds,
    totals: derived.totals,
    datasetIssues: derived.datasetIssues,
    sync: {
      alerts: alertsQ.dataUpdatedAt,
      zones: zonesQ.dataUpdatedAt,
      machines: machinesQ.dataUpdatedAt,
      status: statusQ.dataUpdatedAt,
      live: live.lastMessageAt,
    },
  };
}

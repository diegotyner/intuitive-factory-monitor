/**
 * Cleaned data shapes. Pages consume these, never the raw API types.
 * See AGENT-PLAN.md for the rules behind each field.
 */
import type { Alert, Machine, MachineTelemetry, Zone } from "../types";

export type Severity = Alert["severity"] | "other";
export type Health = Zone["health"];

/**
 * A real problem we found in an alert: the main field shows what we used,
 * this keeps what was actually received. Format quirks that lose no
 * information (machine_name, zoneName sent as the zone id) are not recorded.
 */
export interface AlertIssue {
  field: string;
  kind: "missing" | "conflict" | "invalid";
  received: unknown;
  used: string | null;
  note: string;
}

export interface CleanAlert {
  id: string;
  machineId: string;
  machineName: string;
  zoneId: string;
  zoneName: string;
  severity: Severity;
  message: string;
  /** null = missing or implausible ("Time unknown") */
  timestamp: Date | null;
  acknowledged: boolean;
  source: "api" | "live";
  issues: AlertIssue[];
}

/** A problem with a zone or the dataset as a whole, not a single alert. */
export interface DataIssue {
  field: string;
  received: unknown;
  used: unknown;
  note: string;
}

export interface TelemetryReading {
  telemetry: MachineTelemetry;
  /** client clock (ms) when received, not the payload's timestamp */
  receivedAt: number;
}

export interface MachineView extends Machine {
  /** REST telemetry, kept as the baseline */
  restTelemetry: MachineTelemetry;
  /** latest live reading this session, if any */
  live: TelemetryReading | null;
  /** live reading if we have one, else REST */
  currentTelemetry: MachineTelemetry;
}

export interface AlertCounts {
  critical: number;
  warning: number;
  info: number;
  other: number;
  total: number;
}

export interface ZoneView {
  id: string;
  name: string;
  /** main field: health as reported by the API */
  health: Health;
  /** our calculation from machine status + open alerts */
  derivedHealth: Health;
  derivedHealthReasons: string[];
  healthMismatch: boolean;
  machines: MachineView[];
  /** main field: counted from the machine list */
  machineCount: number;
  /** what GET /api/zones claimed */
  reportedMachineCount: number;
  /** unacknowledged alerts by severity */
  openAlerts: AlertCounts;
  issues: DataIssue[];
}

export type FeedStatus = "connecting" | "connected" | "stale" | "disconnected";

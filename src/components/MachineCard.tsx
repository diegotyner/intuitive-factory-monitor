/**
 * One machine: status first, then live telemetry with its own freshness label,
 * so an operator can tell a live number from a stale one.
 */
import { Box, chakra, HStack, SimpleGrid, Text, Tooltip, VStack } from "@chakra-ui/react";
import type { MachineView } from "../data/types";
import { formatAge, formatAlertTime } from "../lib/format";
import { AlertCountChips, DataIssueBadge, MACHINE_STATUS_STYLE, MachineStatusBadge } from "./badges";
import type { AlertCounts } from "../data/types";

const TYPE_LABEL: Record<string, string> = {
  cnc_mill: "CNC mill",
  robotic_arm: "Robotic arm",
  conveyor: "Conveyor",
  press: "Press",
  welder: "Welder",
  spray_booth: "Spray booth",
};

// Units are assumed: the API doesn't specify them (noted in NOTES.md).
const METRICS = [
  { key: "temperature", label: "Temp", unit: "°C", digits: 1 },
  { key: "vibration", label: "Vibration", unit: "mm/s", digits: 1 },
  { key: "throughput", label: "Throughput", unit: "/h", digits: 0 },
  { key: "powerDraw", label: "Power", unit: "kW", digits: 1 },
] as const;

/** A live reading older than this is shown as stale. */
const LIVE_FRESH_MS = 30_000;

export function MachineCard({
  machine,
  openAlerts,
  now,
  selected = false,
  onSelect,
}: {
  machine: MachineView;
  openAlerts: AlertCounts;
  now: number;
  /** highlighted as the current alert filter */
  selected?: boolean;
  /** when given, the card toggles an alert filter for this machine */
  onSelect?: () => void;
}) {
  const style = MACHINE_STATUS_STYLE[machine.status];
  const liveAge = machine.live ? now - machine.live.receivedAt : null;
  const fresh = liveAge !== null && liveAge < LIVE_FRESH_MS;
  const t = machine.currentTelemetry;

  return (
    <Box
      bg={selected ? "blue.50" : "white"}
      borderWidth="1px"
      borderColor={selected ? "blue.400" : undefined}
      boxShadow={selected ? "0 0 0 1px var(--chakra-colors-blue-400)" : undefined}
      borderLeftWidth="4px"
      borderLeftColor={`${style.color}.500`}
      borderRadius="md"
      p={3}
      cursor={onSelect ? "pointer" : undefined}
      _hover={onSelect && !selected ? { borderColor: "gray.300", boxShadow: "sm" } : undefined}
      // Mouse convenience: click anywhere on the card. Clicks on inner controls
      // (e.g. the Data check popover) are left alone. The name button is the accessible control.
      onClick={
        onSelect
          ? (e) => {
              if ((e.target as HTMLElement).closest("button, a, [role=dialog]")) return;
              onSelect();
            }
          : undefined
      }
    >
      <VStack align="stretch" spacing={2}>
        <HStack justify="space-between" align="start">
          <Box>
            {onSelect ? (
              <chakra.button
                type="button"
                fontWeight="bold"
                textAlign="left"
                onClick={onSelect}
                aria-pressed={selected}
                title={selected ? "Show alerts for all machines" : "Show only this machine's alerts"}
                _hover={{ textDecoration: "underline" }}
                _focusVisible={{ outline: "2px solid", outlineColor: "blue.400", outlineOffset: "2px" }}
              >
                {machine.name}
              </chakra.button>
            ) : (
              <Text fontWeight="bold">{machine.name}</Text>
            )}
            <Text fontSize="xs" color="gray.500">{TYPE_LABEL[machine.type] ?? machine.type} · {machine.id}</Text>
          </Box>
          <HStack spacing={2}>
            <DataIssueBadge issues={machine.issues} />
            <MachineStatusBadge status={machine.status} size="sm" />
          </HStack>
        </HStack>

        <SimpleGrid columns={4} spacing={2}>
          {METRICS.map((m) => (
            <Box key={m.key}>
              <Text fontSize="2xs" color="gray.500" textTransform="uppercase">{m.label}</Text>
              <Text fontSize="sm" fontWeight="semibold" sx={{ fontVariantNumeric: "tabular-nums" }}>
                {t[m.key] === null ? (
                  <Text as="span" color="gray.400" title="No valid reading">—</Text>
                ) : (
                  <>
                    {t[m.key]!.toFixed(m.digits)}
                    <Text as="span" fontSize="xs" fontWeight="normal" color="gray.500"> {m.unit}</Text>
                  </>
                )}
              </Text>
            </Box>
          ))}
        </SimpleGrid>

        <HStack justify="space-between" fontSize="xs">
          <Tooltip
            hasArrow
            label={
              machine.live
                ? "Telemetry from the live feed."
                : "No live reading yet this session. Showing the last value reported by the server."
            }
          >
            <HStack spacing={1} color={fresh ? "green.700" : "gray.500"} tabIndex={0}>
              <Box w="6px" h="6px" borderRadius="full" bg={fresh ? "green.500" : "gray.400"} />
              <Text>
                {machine.live
                  ? `Live · ${formatAge(liveAge)}`
                  : `Server report · ${formatAlertTime(machine.lastUpdated, new Date(now))}`}
              </Text>
            </HStack>
          </Tooltip>
          <AlertCountChips counts={openAlerts} size="sm" />
        </HStack>
      </VStack>
    </Box>
  );
}

/**
 * Zone detail, the operator's page for one zone.
 * Health + why → machines (status + live telemetry + freshness) → this zone's alerts.
 *
 * Alert controls (small footprint, in the alerts header):
 *  - Mode: By severity (default) | By machine | Newest (one time-ordered feed)
 *  - Severity toggles (icon + open count)
 *  - Click a machine card → only that machine's alerts (chip with × to clear)
 */
import {
  Box,
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  Button,
  Collapse,
  Container,
  CloseButton,
  Flex,
  Heading,
  HStack,
  Icon,
  SimpleGrid,
  Stack,
  Tag,
  TagLabel,
  Text,
  Tooltip,
  Wrap,
} from "@chakra-ui/react";
import { useRef, useState } from "react";
import { Link as RouterLink, useParams } from "react-router-dom";
import { AlertList } from "../components/AlertList";
import { AlertCountChips, DataIssueBadge, HealthBadge, SEVERITY_STYLE } from "../components/badges";
import { InfoCircleIcon, WarningTriangleIcon } from "../components/icons";
import { MachineCard } from "../components/MachineCard";
import { Segmented } from "../components/Segmented";
import { EmptyBlock, ErrorBlock, LoadingBlock } from "../components/states";
import { countOpen } from "../data/deriveZones";
import { useNow } from "../data/useFeedStatus";
import type { CleanAlert, MachineView, Severity } from "../data/types";
import { useFloorData } from "../data/useFloorData";
import { groupAlerts } from "../lib/alertGroups";
import { SEVERITY_ORDER, sortAlerts } from "../lib/alertSort";
import { plural } from "../lib/format";

const STATUS_ORDER: Record<MachineView["status"], number> = { error: 0, unknown: 1, maintenance: 2, idle: 3, running: 4 };

type Mode = "severity" | "machine" | "newest";

const MODE_CAPTION: Record<Mode, string> = {
  severity: "Grouped by severity · newest first within each group",
  machine: "Grouped by machine (worst first) · severity, then newest within each",
  newest: "All alerts, newest first",
};

/** Alerts for the current mode: grouped with headings, or one flat newest-first list. */
function ModeList({
  alerts,
  mode,
  pendingAckIds,
}: {
  alerts: CleanAlert[];
  mode: Mode;
  pendingAckIds: ReadonlySet<string>;
}) {
  if (mode === "newest") {
    return <AlertList alerts={sortAlerts(alerts, { sort: "newest" })} showZone={false} pendingAckIds={pendingAckIds} />;
  }
  const groups = groupAlerts(sortAlerts(alerts), mode, []);
  return (
    <Stack spacing={4}>
      {groups.map((g) => {
        const sev = g.severity ? SEVERITY_STYLE[g.severity] : null;
        return (
          <Box key={g.key}>
            {sev ? (
              <HStack mb={2} color={`${sev.color}.700`}>
                <Icon as={sev.icon} />
                <Text fontWeight="bold" fontSize="sm" textTransform="uppercase" letterSpacing="wide">
                  {sev.label} · {g.alerts.length}
                </Text>
              </HStack>
            ) : (
              <HStack mb={2} spacing={3}>
                <Text fontWeight="bold">{g.label}</Text>
                <AlertCountChips counts={countOpen(g.alerts)} />
              </HStack>
            )}
            <AlertList alerts={g.alerts} showZone={false} showMachine={mode !== "machine"} pendingAckIds={pendingAckIds} />
          </Box>
        );
      })}
    </Stack>
  );
}

export function ZoneDetail() {
  const { zoneId } = useParams();
  const data = useFloorData();
  const now = useNow(1000);
  const [showAcked, setShowAcked] = useState(false);
  const [mode, setMode] = useState<Mode>("severity");
  const [severities, setSeverities] = useState<Set<Severity>>(new Set());
  const [machineId, setMachineId] = useState<string | null>(null);
  const alertsRef = useRef<HTMLDivElement>(null);

  const toggleSeverity = (s: Severity) =>
    setSeverities((prev) => {
      const next = new Set(prev);
      if (next.has(s)) next.delete(s);
      else next.add(s);
      return next;
    });

  const selectMachine = (id: string) => {
    const selecting = machineId !== id;
    setMachineId(selecting ? id : null);
    // Selecting a machine changes the list below; bring it into view if it's off-screen.
    const el = alertsRef.current;
    if (selecting && el && el.getBoundingClientRect().top > window.innerHeight - 120) {
      el.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  };

  const crumbs = (name?: string) => (
    <Breadcrumb fontSize="sm" color="gray.600" mb={2}>
      <BreadcrumbItem>
        <BreadcrumbLink as={RouterLink} to="/">Overview</BreadcrumbLink>
      </BreadcrumbItem>
      <BreadcrumbItem isCurrentPage>
        <Text>{name ?? zoneId}</Text>
      </BreadcrumbItem>
    </Breadcrumb>
  );

  if (data.isLoading) {
    return (
      <Container maxW="container.xl" py={6}>
        {crumbs()}
        <LoadingBlock lines={4} height="90px" />
      </Container>
    );
  }

  const zone = data.zones.find((z) => z.id === zoneId);
  if (!zone) {
    return (
      <Container maxW="container.xl" py={6}>
        {crumbs()}
        {data.errors.zones ? (
          <ErrorBlock title="Couldn't load zones" detail={data.errors.zones.message} />
        ) : (
          <EmptyBlock
            title="Zone not found"
            detail={`There is no zone "${zoneId}". It may have been renamed or removed.`}
            icon={InfoCircleIcon}
            color="gray"
            action={<Button as={RouterLink} to="/" size="sm">Back to overview</Button>}
          />
        )}
      </Container>
    );
  }

  const machines = [...zone.machines].sort(
    (a, b) => STATUS_ORDER[a.status] - STATUS_ORDER[b.status] || a.name.localeCompare(b.name)
  );
  const zoneAlerts = sortAlerts(data.alerts.filter((a) => a.zoneId === zone.id));
  // Machine filter first; severity toggle counts are computed on that subset.
  const machineScoped = machineId ? zoneAlerts.filter((a) => a.machineId === machineId) : zoneAlerts;
  const shown = severities.size ? machineScoped.filter((a) => severities.has(a.severity)) : machineScoped;
  const open = shown.filter((a) => !a.acknowledged);
  const acked = shown.filter((a) => a.acknowledged);
  const openBySeverity = countOpen(machineScoped);
  const selectedMachine = machineId ? zone.machines.find((m) => m.id === machineId) : undefined;
  const selectedName = selectedMachine?.name ?? zoneAlerts.find((a) => a.machineId === machineId)?.machineName ?? machineId;
  const filtersActive = severities.size > 0 || machineId !== null;
  const clearFilters = () => {
    setSeverities(new Set());
    setMachineId(null);
  };
  const zoneIssues = zone.issues.filter((i) => i.field !== "health");

  return (
    <Container maxW="container.xl" py={6}>
      {crumbs(zone.name)}
      <Stack spacing={6}>
        <Box>
          <Flex justify="space-between" align="center" wrap="wrap" gap={3}>
            <HStack spacing={3}>
              <Heading size="lg">{zone.name}</Heading>
              <HealthBadge health={zone.health} size="lg" />
            </HStack>
            <HStack>
              <DataIssueBadge issues={zoneIssues} />
              <Button as={RouterLink} to={`/alerts?zone=${zone.id}`} size="sm" variant="outline">
                Open in Alerts
              </Button>
            </HStack>
          </Flex>
          <Text color="gray.600" mt={1}>
            {plural(zone.machineCount, "machine")} · {plural(zone.openAlerts.total, "open alert")}
          </Text>

          {zone.healthMismatch ? (
            <HStack mt={3} p={3} bg="orange.50" borderWidth="1px" borderColor="orange.200" borderRadius="md" align="start">
              <Icon as={WarningTriangleIcon} color="orange.600" mt={0.5} />
              <Text fontSize="sm" color="orange.900">
                Server reports <b>{zone.health}</b>, but floor data suggests <b>{zone.derivedHealth}</b>:{" "}
                {zone.derivedHealthReasons.join("; ")}.
              </Text>
            </HStack>
          ) : (
            zone.derivedHealthReasons.length > 0 && (
              <Text mt={2} fontSize="sm" color="gray.700">Why: {zone.derivedHealthReasons.join("; ")}.</Text>
            )
          )}
        </Box>

        <Box>
          <Flex justify="space-between" align="baseline" mb={3}>
            <Heading size="md">Machines</Heading>
            {machines.length > 1 && (
              <Text fontSize="sm" color="gray.500">Click a machine to see only its alerts</Text>
            )}
          </Flex>
          {machines.length ? (
            <SimpleGrid columns={{ base: 1, md: 2, xl: 3 }} spacing={3}>
              {machines.map((m) => (
                <MachineCard
                  key={m.id}
                  machine={m}
                  now={now}
                  openAlerts={countOpen(zoneAlerts.filter((a) => a.machineId === m.id))}
                  selected={machineId === m.id}
                  onSelect={() => selectMachine(m.id)}
                />
              ))}
            </SimpleGrid>
          ) : (
            <EmptyBlock title="No machines in this zone" color="gray" icon={InfoCircleIcon} />
          )}
        </Box>

        <Box ref={alertsRef} scrollMarginTop={4}>
          <Flex justify="space-between" align="center" wrap="wrap" gap={3} mb={2}>
            <Heading size="md">
              Alerts{machineId ? ` · ${selectedName}` : ` in ${zone.name}`} ({open.length} open)
            </Heading>
            {zoneAlerts.length > 0 && (
              <HStack spacing={4} wrap="wrap">
                <HStack spacing={1} role="group" aria-label="Filter by severity">
                  {SEVERITY_ORDER.filter((s) => s !== "other" || openBySeverity.other > 0).map((s) => {
                    const st = SEVERITY_STYLE[s];
                    const on = severities.has(s);
                    return (
                      <Tooltip key={s} label={`${on ? "Showing" : "Show only"} ${st.label.toLowerCase()}`} openDelay={300}>
                        <Button
                          size="xs"
                          variant={on ? "solid" : "outline"}
                          colorScheme={st.color}
                          leftIcon={<Icon as={st.icon} />}
                          onClick={() => toggleSeverity(s)}
                          aria-pressed={on}
                          aria-label={`${st.label}: ${openBySeverity[s]} open`}
                        >
                          {openBySeverity[s]}
                        </Button>
                      </Tooltip>
                    );
                  })}
                </HStack>
                <Segmented
                  label="View"
                  value={mode}
                  onChange={setMode}
                  options={[
                    { value: "severity", label: "By severity" },
                    { value: "machine", label: "By machine" },
                    { value: "newest", label: "Newest" },
                  ]}
                />
              </HStack>
            )}
          </Flex>

          {zoneAlerts.length > 0 && (
            <Wrap spacing={2} align="center" mb={3}>
              <Text fontSize="sm" color="gray.600">{MODE_CAPTION[mode]}</Text>
              {machineId && (
                <Tag size="sm" colorScheme="blue" borderRadius="full">
                  <TagLabel>Machine: {selectedName}</TagLabel>
                  <CloseButton size="sm" ml={1} onClick={() => setMachineId(null)} aria-label={`Stop filtering to ${selectedName}`} />
                </Tag>
              )}
              {[...severities].map((s) => (
                <Tag key={s} size="sm" colorScheme={SEVERITY_STYLE[s].color} borderRadius="full">
                  <TagLabel>{SEVERITY_STYLE[s].label}</TagLabel>
                  <CloseButton size="sm" ml={1} onClick={() => toggleSeverity(s)} aria-label={`Stop filtering to ${SEVERITY_STYLE[s].label}`} />
                </Tag>
              ))}
              {filtersActive && (
                <Button size="xs" variant="link" colorScheme="blue" onClick={clearFilters}>Clear filters</Button>
              )}
            </Wrap>
          )}

          {open.length ? (
            <ModeList alerts={open} mode={mode} pendingAckIds={data.pendingAckIds} />
          ) : openBySeverity.total > 0 ? (
            // Open alerts exist for this zone/machine, but the severity toggles hide them all.
            <EmptyBlock
              title="No alerts match these filters"
              detail={`${plural(openBySeverity.total, "open alert")} hidden by the severity filter.`}
              icon={InfoCircleIcon}
              color="gray"
              action={<Button size="sm" onClick={() => setSeverities(new Set())}>Show all severities</Button>}
            />
          ) : (
            <EmptyBlock
              title={machineId ? `No open alerts for ${selectedName}` : "No open alerts in this zone"}
              detail="New alerts appear here automatically."
            />
          )}
          {acked.length > 0 && (
            <Box mt={3}>
              <Button variant="ghost" size="sm" px={0} onClick={() => setShowAcked((v) => !v)} aria-expanded={showAcked}>
                {showAcked ? "▾" : "▸"} Acknowledged ({acked.length})
              </Button>
              <Collapse in={showAcked} animateOpacity>
                <Box mt={2}>
                  <ModeList alerts={acked} mode={mode} pendingAckIds={data.pendingAckIds} />
                </Box>
              </Collapse>
            </Box>
          )}
        </Box>
      </Stack>
    </Container>
  );
}

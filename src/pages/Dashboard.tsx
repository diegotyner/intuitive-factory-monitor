/**
 * Factory overview (FE-TICKET-factory-overview).
 * Goal: fits one screen (1440×900) with the default data.
 *
 * Reading order:
 *  1. "N zones need attention" + the unhealthy zones with their status (server health),
 *     plus zones where floor data disagrees with a "healthy" server report.
 *  2. Compact boxes: open alerts · zones · machines (all counted from lists).
 *  3. Zones, most urgent first.
 *  4. The worst open alerts (compact rows), link to the full list.
 * Connection/freshness is in the nav bar on every page.
 */
import { Box, Button, Container, Flex, Heading, HStack, Icon, SimpleGrid, Stack, Text, Wrap, WrapItem } from "@chakra-ui/react";
import { useQueryClient } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { Link as RouterLink } from "react-router-dom";
import { AlertList } from "../components/AlertList";
import {
  AlertCountChips,
  DataIssueBadge,
  HEALTH_ORDER,
  HEALTH_STYLE,
  HealthBadge,
  MACHINE_STATUS_ORDER,
  MACHINE_STATUS_STYLE,
} from "../components/badges";
import { CheckCircleIcon, WarningTriangleIcon } from "../components/icons";
import { EmptyBlock, ErrorBlock, LoadingBlock } from "../components/states";
import { ZoneCard } from "../components/ZoneCard";
import type { ZoneView } from "../data/types";
import { useFloorData } from "../data/useFloorData";
import { sortAlerts } from "../lib/alertSort";
import { plural } from "../lib/format";
import { compareZonesByUrgency, isFlagged, needsAttention } from "../lib/zoneSort";

const TOP_ALERTS = 5;

function Headline({ zones }: { zones: ZoneView[] }) {
  const attention = zones.filter(needsAttention).sort(compareZonesByUrgency);
  const flagged = zones.filter(isFlagged).sort(compareZonesByUrgency);

  if (!attention.length) {
    return (
      <Stack spacing={1}>
        <HStack spacing={2} color="green.700">
          <Icon as={CheckCircleIcon} boxSize={6} />
          <Heading size="lg">All zones healthy</Heading>
        </HStack>
        {flagged.length > 0 && <FlaggedLine zones={flagged} />}
      </Stack>
    );
  }

  const worst = HEALTH_STYLE[attention[0].health];
  return (
    <Stack spacing={2}>
      <HStack spacing={2} color={`${worst.color}.700`}>
        <Icon as={worst.icon} boxSize={6} />
        <Heading size="lg">{plural(attention.length, "zone needs", "zones need")} attention</Heading>
      </HStack>
      <Wrap spacing={2}>
        {attention.map((z) => (
          <WrapItem key={z.id}>
            <Button as={RouterLink} to={`/zones/${z.id}`} size="sm" variant="outline" bg="white" rightIcon={<HealthBadge health={z.health} size="sm" />}>
              {z.name}
            </Button>
          </WrapItem>
        ))}
      </Wrap>
      {flagged.length > 0 && <FlaggedLine zones={flagged} />}
    </Stack>
  );
}

/** Zones the server calls healthy but our machine/alert data doesn't. */
function FlaggedLine({ zones }: { zones: ZoneView[] }) {
  return (
    <HStack spacing={2} color="orange.700" fontSize="sm" wrap="wrap">
      <Icon as={WarningTriangleIcon} />
      <Text>Server says healthy, but floor data disagrees:</Text>
      {zones.map((z) => (
        <Button key={z.id} as={RouterLink} to={`/zones/${z.id}`} size="xs" variant="link" colorScheme="orange" title={z.derivedHealthReasons.join("; ")}>
          {z.name} (suggests {z.derivedHealth})
        </Button>
      ))}
    </HStack>
  );
}

function StatBox({ label, children }: { label: string; children: ReactNode }) {
  return (
    <Box bg="white" borderWidth="1px" borderRadius="lg" px={4} py={3}>
      <Text fontSize="xs" color="gray.500" textTransform="uppercase" letterSpacing="wide" mb={1}>
        {label}
      </Text>
      {children}
    </Box>
  );
}

function BigNumber({ value, unit }: { value: number; unit: string }) {
  return (
    <HStack spacing={2} align="baseline">
      <Text fontSize="2xl" fontWeight="bold" lineHeight="1">{value}</Text>
      <Text fontSize="sm" color="gray.600">{unit}</Text>
    </HStack>
  );
}

export function Dashboard() {
  const data = useFloorData();
  const queryClient = useQueryClient();

  const coreError = data.errors.zones || data.errors.machines;
  if (data.isLoading && !coreError) {
    return (
      <Container maxW="container.xl" py={5}>
        <LoadingBlock lines={1} height="56px" />
        <SimpleGrid columns={{ base: 1, md: 3 }} spacing={3} mt={4}>
          <LoadingBlock lines={1} height="80px" />
          <LoadingBlock lines={1} height="80px" />
          <LoadingBlock lines={1} height="80px" />
        </SimpleGrid>
        <Box mt={4}><LoadingBlock lines={2} height="150px" /></Box>
      </Container>
    );
  }
  if (coreError && !data.zones.length) {
    return (
      <Container maxW="container.xl" py={5}>
        <ErrorBlock title="Couldn't load the factory layout" detail={coreError.message} onRetry={() => queryClient.invalidateQueries()} />
      </Container>
    );
  }

  const zones = [...data.zones].sort(compareZonesByUrgency);
  const realZones = data.zones.filter((z) => !z.unassigned);
  const openAlerts = sortAlerts(data.alerts.filter((a) => !a.acknowledged));
  const { totals } = data;

  return (
    <Container maxW="container.xl" py={5}>
      <Stack spacing={4}>
        <Flex justify="space-between" align="start" gap={4}>
          <Headline zones={data.zones} />
          <DataIssueBadge issues={data.datasetIssues} label="Data inconsistencies" />
        </Flex>

        <SimpleGrid columns={{ base: 1, md: 3 }} spacing={3}>
          <StatBox label="Alerts">
            <BigNumber value={totals.openAlerts.total} unit={totals.openAlerts.total === 1 ? "open alert" : "open alerts"} />
            <Box mt={1.5}><AlertCountChips counts={totals.openAlerts} /></Box>
            <Text fontSize="xs" color="gray.500" mt={1}>
              {data.alerts.length} total · {totals.acknowledgedAlerts} acknowledged
            </Text>
          </StatBox>

          <StatBox label="Zones">
            <BigNumber value={totals.zones} unit="zones" />
            <HStack spacing={3} wrap="wrap" fontSize="sm" mt={1.5}>
              {HEALTH_ORDER.map((h) => ({ h, n: realZones.filter((z) => z.health === h).length }))
                .filter((x) => x.n)
                .map(({ h, n }) => (
                  <HStack key={h} spacing={1} color={`${HEALTH_STYLE[h].color}.700`}>
                    <Icon as={HEALTH_STYLE[h].icon} />
                    <Text>{n} {HEALTH_STYLE[h].label.toLowerCase()}</Text>
                  </HStack>
                ))}
            </HStack>
          </StatBox>

          <StatBox label="Machines">
            <BigNumber value={totals.machines} unit="machines" />
            <HStack spacing={3} wrap="wrap" fontSize="sm" mt={1.5}>
              {MACHINE_STATUS_ORDER.filter((s) => totals.machinesByStatus[s]).map((s) => (
                <HStack key={s} spacing={1} color={`${MACHINE_STATUS_STYLE[s].color}.700`}>
                  <Icon as={MACHINE_STATUS_STYLE[s].icon} />
                  <Text>{totals.machinesByStatus[s]} {MACHINE_STATUS_STYLE[s].label.toLowerCase()}</Text>
                </HStack>
              ))}
            </HStack>
          </StatBox>
        </SimpleGrid>

        <Box>
          <Heading size="sm" mb={2}>
            Zones <Text as="span" color="gray.500" fontWeight="normal">· most urgent first</Text>
          </Heading>
          {zones.length ? (
            <SimpleGrid columns={{ base: 1, sm: 2, lg: 4 }} spacing={3}>
              {zones.map((z) => <ZoneCard key={z.id} zone={z} />)}
            </SimpleGrid>
          ) : (
            <EmptyBlock title="No zones configured" detail="The server returned no zones. Contact your administrator." color="gray" />
          )}
        </Box>

        <Box>
          <Flex justify="space-between" align="baseline" mb={2}>
            <Heading size="sm">
              Needs attention now{" "}
              {openAlerts.length > TOP_ALERTS && (
                <Text as="span" color="gray.500" fontWeight="normal">· top {TOP_ALERTS} of {openAlerts.length}</Text>
              )}
            </Heading>
            {openAlerts.length > 0 && (
              <Button as={RouterLink} to="/alerts" size="sm" variant="link" colorScheme="blue">
                View all {plural(openAlerts.length, "open alert")} →
              </Button>
            )}
          </Flex>
          {data.errors.alerts && !data.alerts.length ? (
            <ErrorBlock title="Couldn't load alerts" detail={data.errors.alerts.message} onRetry={() => queryClient.invalidateQueries({ queryKey: ["alerts"] })} />
          ) : openAlerts.length ? (
            <AlertList alerts={openAlerts.slice(0, TOP_ALERTS)} pendingAckIds={data.pendingAckIds} compact />
          ) : (
            <EmptyBlock
              title="No open alerts"
              detail={
                totals.acknowledgedAlerts
                  ? `All ${totals.acknowledgedAlerts} alerts are acknowledged. New alerts appear here automatically.`
                  : "Nothing needs attention right now. New alerts appear here automatically."
              }
            />
          )}
        </Box>
      </Stack>
    </Container>
  );
}

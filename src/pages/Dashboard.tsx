/**
 * Factory overview (FE-TICKET-factory-overview), DRAFT.
 *
 * Reading order, top to bottom:
 *  1. One-sentence verdict: is the floor OK, and if not, where to look.
 *  2. Key numbers: machines, zones, open alerts (all counted from lists).
 *  3. Zones, most urgent first.
 *  4. The worst open alerts, with a link to the full list.
 * Connection/freshness is in the global StatusBar above every page.
 */
import {
  Box,
  Button,
  Container,
  Flex,
  Heading,
  HStack,
  Icon,
  SimpleGrid,
  Stack,
  Text,
  VStack,
} from "@chakra-ui/react";
import { useQueryClient } from "@tanstack/react-query";
import { Link as RouterLink } from "react-router-dom";
import { AlertList } from "../components/AlertList";
import {
  AlertCountChips,
  DataIssueBadge,
  HEALTH_ORDER,
  HEALTH_STYLE,
  MACHINE_STATUS_ORDER,
  MACHINE_STATUS_STYLE,
} from "../components/badges";
import { CheckCircleIcon } from "../components/icons";
import { EmptyBlock, ErrorBlock, LoadingBlock } from "../components/states";
import { ZoneCard } from "../components/ZoneCard";
import { useFloorData } from "../data/useFloorData";
import { sortAlerts } from "../lib/alertSort";
import { plural } from "../lib/format";
import { compareZonesByUrgency, needsAttention } from "../lib/zoneSort";

const TOP_ALERTS = 5;

function Verdict({ zones }: { zones: ReturnType<typeof useFloorData>["zones"] }) {
  const urgent = zones.filter(needsAttention).sort(compareZonesByUrgency);
  if (!urgent.length) {
    return (
      <HStack spacing={3} color="green.800">
        <Icon as={CheckCircleIcon} boxSize={7} />
        <Heading size="lg">All zones healthy</Heading>
      </HStack>
    );
  }
  const worst = urgent[0];
  const style = HEALTH_STYLE[worst.health === "healthy" ? worst.derivedHealth : worst.health];
  return (
    <VStack align="start" spacing={1}>
      <HStack spacing={3} color={`${style.color}.700`}>
        <Icon as={style.icon} boxSize={7} />
        <Heading size="lg">
          {plural(urgent.length, "zone needs", "zones need")} attention
        </Heading>
      </HStack>
      <Text color="gray.700">
        Start with{" "}
        <Button as={RouterLink} to={`/zones/${worst.id}`} variant="link" colorScheme="blue">
          {worst.name}
        </Button>
        {worst.derivedHealthReasons.length > 0 && <>: {worst.derivedHealthReasons.slice(0, 2).join(", ")}</>}.
      </Text>
    </VStack>
  );
}

function StatTile({ label, value, children }: { label: string; value: number | string; children?: React.ReactNode }) {
  return (
    <Box bg="white" borderWidth="1px" borderRadius="lg" p={4}>
      <Text fontSize="xs" color="gray.500" textTransform="uppercase" letterSpacing="wide">
        {label}
      </Text>
      <Text fontSize="3xl" fontWeight="bold" lineHeight="1.2">
        {value}
      </Text>
      <Box mt={1}>{children}</Box>
    </Box>
  );
}

export function Dashboard() {
  const data = useFloorData();
  const queryClient = useQueryClient();

  const coreError = data.errors.zones || data.errors.machines;
  if (data.isLoading && !coreError) {
    return (
      <Container maxW="container.xl" py={6}>
        <LoadingBlock lines={1} height="48px" />
        <SimpleGrid columns={{ base: 1, md: 3 }} spacing={4} mt={6}>
          <LoadingBlock lines={1} height="110px" />
          <LoadingBlock lines={1} height="110px" />
          <LoadingBlock lines={1} height="110px" />
        </SimpleGrid>
        <Box mt={6}><LoadingBlock lines={2} height="160px" /></Box>
      </Container>
    );
  }
  if (coreError && !data.zones.length) {
    return (
      <Container maxW="container.xl" py={6}>
        <ErrorBlock
          title="Couldn't load the factory layout"
          detail={coreError.message}
          onRetry={() => queryClient.invalidateQueries()}
        />
      </Container>
    );
  }

  const zones = [...data.zones].sort(compareZonesByUrgency);
  const openAlerts = sortAlerts(data.alerts.filter((a) => !a.acknowledged));
  const healthCounts = HEALTH_ORDER.map((h) => ({
    h,
    n: data.zones.filter((z) => !z.unassigned && z.health === h).length,
  }));

  return (
    <Container maxW="container.xl" py={6}>
      <Stack spacing={6}>
        <Flex justify="space-between" align="start" gap={4} wrap="wrap">
          <Verdict zones={data.zones} />
          <DataIssueBadge issues={data.datasetIssues} label="Data inconsistencies" />
        </Flex>

        <SimpleGrid columns={{ base: 1, md: 3 }} spacing={4}>
          <StatTile label="Open alerts" value={data.totals.openAlerts.total}>
            <AlertCountChips counts={data.totals.openAlerts} />
            {data.totals.acknowledgedAlerts > 0 && (
              <Text fontSize="xs" color="gray.500" mt={1}>
                + {data.totals.acknowledgedAlerts} acknowledged
              </Text>
            )}
          </StatTile>
          <StatTile label="Zones" value={data.totals.zones}>
            <HStack spacing={3} wrap="wrap" fontSize="sm">
              {healthCounts.filter((x) => x.n).map(({ h, n }) => (
                <HStack key={h} spacing={1} color={`${HEALTH_STYLE[h].color}.700`}>
                  <Icon as={HEALTH_STYLE[h].icon} />
                  <Text>{n} {HEALTH_STYLE[h].label.toLowerCase()}</Text>
                </HStack>
              ))}
            </HStack>
          </StatTile>
          <StatTile label="Machines" value={data.totals.machines}>
            <HStack spacing={3} wrap="wrap" fontSize="sm">
              {MACHINE_STATUS_ORDER
                .filter((s) => data.totals.machinesByStatus[s])
                .map((s) => (
                  <HStack key={s} spacing={1} color={`${MACHINE_STATUS_STYLE[s].color}.700`}>
                    <Icon as={MACHINE_STATUS_STYLE[s].icon} />
                    <Text>{data.totals.machinesByStatus[s]} {MACHINE_STATUS_STYLE[s].label.toLowerCase()}</Text>
                  </HStack>
                ))}
            </HStack>
          </StatTile>
        </SimpleGrid>

        <Box>
          <Heading size="md" mb={3}>Zones <Text as="span" fontSize="sm" color="gray.500" fontWeight="normal">· most urgent first</Text></Heading>
          {zones.length ? (
            <SimpleGrid columns={{ base: 1, sm: 2, lg: 4 }} spacing={4}>
              {zones.map((z) => <ZoneCard key={z.id} zone={z} />)}
            </SimpleGrid>
          ) : (
            <EmptyBlock title="No zones configured" detail="The server returned no zones. Contact your administrator." color="gray" />
          )}
        </Box>

        <Box>
          <Flex justify="space-between" align="baseline" mb={3}>
            <Heading size="md">Needs attention now</Heading>
            {openAlerts.length > 0 && (
              <Button as={RouterLink} to="/alerts" size="sm" variant="link" colorScheme="blue">
                View all {plural(openAlerts.length, "open alert")} →
              </Button>
            )}
          </Flex>
          {data.errors.alerts && !data.alerts.length ? (
            <ErrorBlock title="Couldn't load alerts" detail={data.errors.alerts.message} onRetry={() => queryClient.invalidateQueries({ queryKey: ["alerts"] })} />
          ) : openAlerts.length ? (
            <AlertList alerts={openAlerts.slice(0, TOP_ALERTS)} pendingAckIds={data.pendingAckIds} />
          ) : (
            <EmptyBlock
              title="No open alerts"
              detail={
                data.totals.acknowledgedAlerts
                  ? `All ${data.totals.acknowledgedAlerts} alerts are acknowledged. New alerts will appear here automatically.`
                  : "Nothing needs attention right now. New alerts will appear here automatically."
              }
            />
          )}
        </Box>
      </Stack>
    </Container>
  );
}

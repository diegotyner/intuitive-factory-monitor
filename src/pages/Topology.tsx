/**
 * Factory topology (stretch), DRAFT.
 *
 * The API has no floor coordinates, so this is a schematic floor map: each zone
 * is a region, each machine a tile. Grid layouts (auto-fill) adapt as zones or
 * machines are added. Everything comes from useFloorData, so it agrees with the
 * other pages. Leaves out: physical position, flow between machines.
 */
import {
  Badge,
  Box,
  Container,
  Flex,
  Grid,
  Heading,
  HStack,
  Icon,
  LinkBox,
  LinkOverlay,
  Text,
  Tooltip,
  VStack,
} from "@chakra-ui/react";
import { Link as RouterLink } from "react-router-dom";
import { HEALTH_STYLE, HealthBadge, MACHINE_STATUS_ORDER, MACHINE_STATUS_STYLE } from "../components/badges";
import { WarningTriangleIcon } from "../components/icons";
import { EmptyBlock, ErrorBlock, LoadingBlock } from "../components/states";
import { countOpen } from "../data/deriveZones";
import type { CleanAlert, MachineView, ZoneView } from "../data/types";
import { useFloorData } from "../data/useFloorData";
import { plural } from "../lib/format";
import { compareZonesByUrgency } from "../lib/zoneSort";

function MachineTile({ machine, alerts }: { machine: MachineView; alerts: CleanAlert[] }) {
  const style = MACHINE_STATUS_STYLE[machine.status];
  const open = countOpen(alerts);
  const worst = open.other || open.critical ? "red" : open.warning ? "orange" : open.info ? "blue" : null;
  // Calm by default: running machines are neutral, color is reserved for exceptions.
  const quiet = machine.status === "running";
  return (
    <Tooltip
      hasArrow
      label={
        <Box>
          <Text fontWeight="bold">{machine.name}</Text>
          <Text>Status: {style.label}</Text>
          <Text>{plural(open.total, "open alert")}</Text>
          {alerts.filter((a) => !a.acknowledged).slice(0, 3).map((a) => (
            <Text key={a.id} fontSize="xs">• {a.message}</Text>
          ))}
        </Box>
      }
    >
      <Box
        position="relative"
        bg={quiet ? "white" : `${style.color}.50`}
        borderWidth="2px"
        borderColor={quiet ? "gray.200" : `${style.color}.400`}
        borderRadius="md"
        p={2}
        minH="72px"
        tabIndex={0}
        aria-label={`${machine.name}: ${style.label}, ${plural(open.total, "open alert")}`}
      >
        <HStack spacing={1} color={`${style.color}.700`}>
          <Icon as={style.icon} boxSize={4} />
          <Text fontSize="xs" fontWeight="bold" textTransform="uppercase">{style.label}</Text>
        </HStack>
        <Text fontSize="sm" fontWeight="semibold" mt={1} lineHeight="short" noOfLines={2}>
          {machine.name}
        </Text>
        {worst && (
          <Badge position="absolute" top={-2} right={-2} colorScheme={worst} variant="solid" borderRadius="full" px={1.5}>
            {open.total}
          </Badge>
        )}
      </Box>
    </Tooltip>
  );
}

function ZoneRegion({ zone, alerts }: { zone: ZoneView; alerts: CleanAlert[] }) {
  const style = HEALTH_STYLE[zone.health];
  const machines = [...zone.machines].sort((a, b) => a.name.localeCompare(b.name));
  return (
    <LinkBox
      bg="white"
      borderWidth={zone.health === "healthy" ? "2px" : "3px"}
      borderStyle={zone.health === "degraded" ? "dashed" : "solid"}
      borderColor={`${style.color}.400`}
      borderRadius="xl"
      p={4}
    >
      <Flex justify="space-between" align="center" mb={3} gap={2}>
        <LinkOverlay as={RouterLink} to={`/zones/${zone.id}`}>
          <Heading size="sm">{zone.name}</Heading>
        </LinkOverlay>
        <HStack spacing={2}>
          {zone.healthMismatch && (
            <Tooltip hasArrow label={`Floor data suggests ${zone.derivedHealth}: ${zone.derivedHealthReasons.join("; ")}`}>
              <Box position="relative" zIndex={1} tabIndex={0} color="orange.600"><Icon as={WarningTriangleIcon} /></Box>
            </Tooltip>
          )}
          <HealthBadge health={zone.health} size="sm" />
        </HStack>
      </Flex>
      <Grid templateColumns="repeat(auto-fill, minmax(120px, 1fr))" gap={3} position="relative" zIndex={1}>
        {machines.map((m) => (
          <MachineTile key={m.id} machine={m} alerts={alerts.filter((a) => a.machineId === m.id)} />
        ))}
      </Grid>
      {!machines.length && <Text fontSize="sm" color="gray.500">No machines</Text>}
    </LinkBox>
  );
}

function Legend() {
  return (
    <HStack spacing={5} wrap="wrap" fontSize="sm" color="gray.700">
      <Text fontWeight="semibold">Machines:</Text>
      {MACHINE_STATUS_ORDER.map((s) => (
        <HStack key={s} spacing={1}>
          <Icon as={MACHINE_STATUS_STYLE[s].icon} color={`${MACHINE_STATUS_STYLE[s].color}.500`} />
          <Text>{MACHINE_STATUS_STYLE[s].label}</Text>
        </HStack>
      ))}
      <Text fontWeight="semibold" pl={3}>Zone border:</Text>
      <Text>thick red = faulted · dashed orange = degraded · thin green = healthy</Text>
      <Text fontWeight="semibold" pl={3}>Bubble:</Text>
      <Text>open alerts</Text>
    </HStack>
  );
}

export function Topology() {
  const data = useFloorData();
  const zones = [...data.zones].sort(compareZonesByUrgency);

  return (
    <Container maxW="container.xl" py={6}>
      <VStack align="stretch" spacing={4}>
        <Heading size="lg">Floor map</Heading>
        <Legend />
        {data.isLoading ? (
          <LoadingBlock lines={2} height="200px" />
        ) : data.errors.zones || data.errors.machines ? (
          <ErrorBlock title="Couldn't load the floor layout" detail={(data.errors.zones ?? data.errors.machines)?.message} />
        ) : zones.length === 0 ? (
          <EmptyBlock title="No zones configured" color="gray" />
        ) : (
          <Grid templateColumns="repeat(auto-fit, minmax(320px, 1fr))" gap={4}>
            {zones.map((z) => (
              <ZoneRegion key={z.id} zone={z} alerts={data.alerts.filter((a) => a.zoneId === z.id)} />
            ))}
          </Grid>
        )}
      </VStack>
    </Container>
  );
}

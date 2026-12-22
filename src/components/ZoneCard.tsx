/**
 * Zone summary card: health first, then why, then machine + alert counts.
 * The whole card links to the zone's detail page.
 */
import { Box, HStack, Icon, LinkBox, LinkOverlay, Text, Tooltip, VStack } from "@chakra-ui/react";
import { Link as RouterLink } from "react-router-dom";
import type { ZoneView } from "../data/types";
import { plural } from "../lib/format";
import {
  AlertCountChips,
  DataIssueBadge,
  HEALTH_STYLE,
  HealthBadge,
  MACHINE_STATUS_ORDER,
  MACHINE_STATUS_STYLE,
} from "./badges";
import { WarningTriangleIcon } from "./icons";

export function ZoneCard({ zone }: { zone: ZoneView }) {
  const style = HEALTH_STYLE[zone.health];
  const statusCounts = MACHINE_STATUS_ORDER
    .map((s) => ({ s, n: zone.machines.filter((m) => m.status === s).length }))
    .filter((x) => x.n > 0);

  return (
    <LinkBox
      as="article"
      bg="white"
      borderWidth="1px"
      borderTopWidth="6px"
      borderTopColor={`${style.color}.500`}
      borderRadius="lg"
      p={3}
      _hover={{ shadow: "md" }}
      transition="box-shadow 0.15s"
    >
      <VStack align="stretch" spacing={2}>
        <HStack justify="space-between" align="start">
          <LinkOverlay as={RouterLink} to={`/zones/${zone.id}`}>
            <Text fontSize="lg" fontWeight="bold" lineHeight="short">
              {zone.name}
            </Text>
          </LinkOverlay>
          <HealthBadge health={zone.health} />
        </HStack>

        {zone.healthMismatch && (
          <Tooltip
            hasArrow
            label={`Server reports ${zone.health}. Based on machines and alerts: ${zone.derivedHealthReasons.join("; ")}.`}
          >
            <HStack spacing={1} color="orange.700" fontSize="sm" tabIndex={0} position="relative" zIndex={1}>
              <Icon as={WarningTriangleIcon} />
              <Text>
                Floor data suggests <b>{zone.derivedHealth}</b>
              </Text>
            </HStack>
          </Tooltip>
        )}

        {zone.derivedHealthReasons.length > 0 && !zone.healthMismatch && (
          <Text fontSize="sm" color="gray.700" noOfLines={1} title={zone.derivedHealthReasons.join(" · ")}>
            {zone.derivedHealthReasons.join(" · ")}
          </Text>
        )}

        <Box>
          <Text fontSize="xs" color="gray.500" textTransform="uppercase" letterSpacing="wide" mb={1}>
            {plural(zone.machineCount, "machine")}
          </Text>
          <HStack spacing={3} wrap="wrap" fontSize="sm">
            {statusCounts.map(({ s, n }) => (
              <HStack key={s} spacing={1} color={`${MACHINE_STATUS_STYLE[s].color}.700`}>
                <Icon as={MACHINE_STATUS_STYLE[s].icon} />
                <Text>
                  {n} {MACHINE_STATUS_STYLE[s].label.toLowerCase()}
                </Text>
              </HStack>
            ))}
          </HStack>
        </Box>

        <Box>
          <Text fontSize="xs" color="gray.500" textTransform="uppercase" letterSpacing="wide" mb={1}>
            Open alerts
          </Text>
          <AlertCountChips counts={zone.openAlerts} />
        </Box>

        {zone.issues.filter((i) => i.field !== "health").length > 0 && (
          <Box position="relative" zIndex={1}>
            <DataIssueBadge issues={zone.issues.filter((i) => i.field !== "health")} />
          </Box>
        )}
      </VStack>
    </LinkBox>
  );
}

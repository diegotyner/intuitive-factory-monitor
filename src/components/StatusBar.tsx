/**
 * Always-visible connection + freshness strip (realtime-awareness ticket).
 * Calm when everything is fine; escalates in color + wording when it isn't.
 */
import { Box, Container, HStack, Icon, Text, Tooltip } from "@chakra-ui/react";
import { useFeedStatus } from "../data/useFeedStatus";
import { formatAge } from "../lib/format";
import { CheckCircleIcon, OctagonIcon, WarningTriangleIcon } from "./icons";

type Level = "ok" | "warn" | "bad";

const LEVEL = {
  ok: { bg: "green.50", fg: "green.800", border: "green.200", icon: CheckCircleIcon },
  warn: { bg: "orange.50", fg: "orange.800", border: "orange.200", icon: WarningTriangleIcon },
  bad: { bg: "red.50", fg: "red.800", border: "red.300", icon: OctagonIcon },
} as const;

function Item({ level, label, detail, tip }: { level: Level; label: string; detail?: string; tip: string }) {
  const s = LEVEL[level];
  return (
    <Tooltip label={tip} hasArrow openDelay={300}>
      <HStack spacing={1.5} color={s.fg} tabIndex={0}>
        <Icon as={s.icon} boxSize={3.5} />
        <Text fontSize="sm" fontWeight="semibold">{label}</Text>
        {detail && <Text fontSize="sm" opacity={0.8}>{detail}</Text>}
      </HStack>
    </Tooltip>
  );
}

export function StatusBar() {
  const s = useFeedStatus();

  const live: { level: Level; label: string; tip: string } = {
    connecting: { level: "warn", label: "Connecting to live feed…", tip: "Waiting for the first live update." },
    connected: { level: "ok", label: "Live", tip: "Receiving live updates from the floor." },
    stale: {
      level: "warn",
      label: "Live feed delayed",
      tip: "No live update for over 10 seconds. What you see may be out of date.",
    },
    disconnected: {
      level: "bad",
      label: "Live feed lost",
      tip: "No live updates for over 30 seconds. Data on screen is NOT current.",
    },
  }[s.feed] as { level: Level; label: string; tip: string };

  const api: { level: Level; label: string; tip: string } =
    s.api === "error"
      ? { level: "bad", label: "Server unreachable", tip: "Couldn't reach the factory server. Retrying automatically." }
      : s.api === "loading"
        ? { level: "warn", label: "Loading…", tip: "Loading factory data." }
        : { level: "ok", label: "Server OK", tip: "Factory server reachable." };

  const floor: { level: Level; label: string; tip: string } =
    s.floorConnected === false
      ? { level: "bad", label: "Floor offline", tip: "The server reports it has lost connection to the floor." }
      : { level: "ok", label: "Floor connected", tip: "The server reports it is connected to the floor." };

  const worst: Level = [live.level, api.level, floor.level].includes("bad")
    ? "bad"
    : [live.level, api.level, floor.level].includes("warn")
      ? "warn"
      : "ok";
  const theme = LEVEL[worst];

  return (
    <Box bg={theme.bg} borderBottom="1px solid" borderColor={theme.border} aria-label="Connection status">
      <Container maxW="container.xl" py={1.5}>
        <HStack spacing={6} wrap="wrap">
          <Item
            level={live.level}
            label={live.label}
            detail={s.feed === "connecting" ? undefined : `last update ${formatAge(s.feedAgeMs)}`}
            tip={live.tip}
          />
          <Item level={api.level} label={api.label} detail={`alerts synced ${formatAge(s.alertsAgeMs)}`} tip={api.tip} />
          {s.floorConnected !== null && <Item level={floor.level} label={floor.label} tip={floor.tip} />}
        </HStack>
      </Container>
    </Box>
  );
}

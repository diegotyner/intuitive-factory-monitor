/**
 * Compact connection box in the nav bar, on every page (realtime-awareness ticket):
 * live feed · server · floor. Calm when fine; escalates in color + wording when not.
 * Hover / focus any item for an explanation and the exact freshness.
 * Deliberately not an aria-live region: it ticks every second.
 */
import { Box, HStack, Icon, Text, Tooltip } from "@chakra-ui/react";
import { useFeedStatus } from "../data/useFeedStatus";
import { formatAge } from "../lib/format";
import { CheckCircleIcon, OctagonIcon, WarningTriangleIcon } from "./icons";

type Level = "ok" | "warn" | "bad";
interface ItemState {
  level: Level;
  label: string;
  tip: string;
}

const LEVEL = {
  ok: { fg: "green.300", icon: CheckCircleIcon },
  warn: { fg: "orange.300", icon: WarningTriangleIcon },
  bad: { fg: "red.300", icon: OctagonIcon },
} as const;

function Item({ level, label, tip }: ItemState) {
  const s = LEVEL[level];
  return (
    <Tooltip label={tip} hasArrow openDelay={200}>
      <HStack spacing={1} tabIndex={0} aria-label={`${label}. ${tip}`}>
        <Icon as={s.icon} boxSize={3.5} color={s.fg} />
        <Text
          fontSize="sm"
          color={level === "ok" ? "whiteAlpha.900" : s.fg}
          fontWeight={level === "ok" ? "normal" : "bold"}
          whiteSpace="nowrap"
        >
          {label}
        </Text>
      </HStack>
    </Tooltip>
  );
}

export function ConnectionStatus() {
  const s = useFeedStatus();

  const live: ItemState = {
    connecting: { level: "warn" as Level, label: "Connecting…", tip: "Waiting for the first live update." },
    connected: { level: "ok" as Level, label: "Live", tip: `Receiving live updates. Last update ${formatAge(s.feedAgeMs)}.` },
    stale: {
      level: "warn" as Level,
      label: `Live delayed · ${formatAge(s.feedAgeMs)}`,
      tip: "No live update for over 10 seconds. What you see may be out of date.",
    },
    disconnected: {
      level: "bad" as Level,
      label: "Live feed lost",
      tip: `No live update for over 30 seconds (last ${formatAge(s.feedAgeMs)}). Data on screen is NOT current.`,
    },
  }[s.feed];

  const api: ItemState =
    s.api === "error"
      ? { level: "bad", label: "Server unreachable", tip: "Couldn't reach the factory server. Retrying automatically." }
      : s.api === "loading"
        ? { level: "warn", label: "Server…", tip: "Loading factory data." }
        : { level: "ok", label: "Server", tip: `Factory server reachable. Alerts synced ${formatAge(s.alertsAgeMs)}.` };

  const floor: ItemState =
    s.floorConnected === false
      ? { level: "bad", label: "Floor offline", tip: "The server reports it has lost connection to the floor." }
      : s.floorConnected === null
        ? { level: "warn", label: "Floor…", tip: "Waiting for the server's floor status." }
        : { level: "ok", label: "Floor", tip: "The server reports it is connected to the floor." };

  const levels = [live.level, api.level, floor.level];
  const worst: Level = levels.includes("bad") ? "bad" : levels.includes("warn") ? "warn" : "ok";
  const border = { ok: "whiteAlpha.300", warn: "orange.300", bad: "red.400" }[worst];
  const bg = { ok: "whiteAlpha.100", warn: "rgba(237,137,54,0.15)", bad: "rgba(229,62,62,0.25)" }[worst];

  return (
    <Box as="section" aria-label="Connection status" border="1px solid" borderColor={border} bg={bg} borderRadius="md" px={3} py={1}>
      <HStack spacing={4}>
        <Item {...live} />
        <Item {...api} />
        <Item {...floor} />
      </HStack>
    </Box>
  );
}

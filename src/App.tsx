import { ChakraProvider } from "@chakra-ui/react";
import { lazy, Suspense } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Link, NavLink, Route, Routes, useLocation } from "react-router-dom";
import { ErrorBoundary } from "./components/ErrorBoundary";
import { Badge, Box, Flex, Heading, HStack, Button } from "@chakra-ui/react";
import { ConnectionStatus } from "./components/ConnectionStatus";
import { useFloorData } from "./data/useFloorData";
import { ZoneDetail } from "./pages/ZoneDetail";
import { Dashboard } from "./pages/Dashboard";
import { Alerts } from "./pages/Alerts";
import { Topology } from "./pages/Topology";
import { useLiveFeed } from "./data/liveStore";

// Dev-only data inspector; compiled out of production builds.
const Dev = import.meta.env.DEV
  ? lazy(() => import("./pages/Dev").then((m) => ({ default: m.Dev })))
  : null;

/** Pipes the socket into the data layer. Mounted once, inside QueryClientProvider. */
function LiveFeed() {
  useLiveFeed();
  return null;
}

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 10000,
      retry: 1,
    },
  },
});

function NavItem({ to, children, end }: { to: string; children: React.ReactNode; end?: boolean }) {
  return (
    <Button
      as={NavLink}
      to={to}
      end={end}
      variant="ghost"
      colorScheme="whiteAlpha"
      color="whiteAlpha.800"
      size="sm"
      sx={{ "&.active": { bg: "whiteAlpha.300", color: "white" } }}
    >
      {children}
    </Button>
  );
}

function NavBar() {
  const { totals } = useFloorData();
  const urgent = totals.openAlerts.critical + totals.openAlerts.other;
  return (
    <Box bg="gray.800" color="white" px={6} py={3}>
      <Flex justify="space-between" align="center" gap={4} wrap="wrap">
        <HStack spacing={6}>
          <Heading size="md" as={Link} to="/" whiteSpace="nowrap">Factory Monitor</Heading>
          <HStack spacing={1} as="nav" aria-label="Main">
          <NavItem to="/" end>Overview</NavItem>
          <NavItem to="/alerts">
            Alerts
            {totals.openAlerts.total > 0 && (
              <Badge ml={2} colorScheme={urgent ? "red" : "gray"} variant="solid" borderRadius="full">
                {totals.openAlerts.total}
              </Badge>
            )}
          </NavItem>
          <NavItem to="/topology">Floor map</NavItem>
          {Dev && (
            <Button as={Link} to="/dev" variant="outline" colorScheme="whiteAlpha" size="sm">
              Dev
            </Button>
          )}
          </HStack>
        </HStack>
        <ConnectionStatus />
      </Flex>
    </Box>
  );
}

/** Routes inside an error boundary that resets when the user navigates elsewhere. */
function Pages() {
  const location = useLocation();
  return (
    <ErrorBoundary key={location.pathname}>
      <Routes>
        <Route path="/" element={<Dashboard />} />
        <Route path="/alerts" element={<Alerts />} />
        <Route path="/topology" element={<Topology />} />
        <Route path="/zones/:zoneId" element={<ZoneDetail />} />
        {Dev && (
          <Route
            path="/dev"
            element={
              <Suspense fallback={null}>
                <Dev />
              </Suspense>
            }
          />
        )}
      </Routes>
    </ErrorBoundary>
  );
}

function App() {
  return (
    <ChakraProvider>
      <QueryClientProvider client={queryClient}>
        <LiveFeed />
        <BrowserRouter>
          <Box minH="100vh" bg="gray.50">
            <NavBar />
            <Box as="main">
              <Pages />
            </Box>
          </Box>
        </BrowserRouter>
      </QueryClientProvider>
    </ChakraProvider>
  );
}

export default App;

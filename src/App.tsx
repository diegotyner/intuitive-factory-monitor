import { ChakraProvider } from "@chakra-ui/react";
import { lazy, Suspense } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Link, Route, Routes } from "react-router-dom";
import { Box, Flex, Heading, HStack, Button } from "@chakra-ui/react";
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

function NavBar() {
  return (
    <Box bg="gray.800" color="white" px={6} py={3}>
      <Flex justify="space-between" align="center">
        <Heading size="md">Factory Monitor</Heading>
        <HStack spacing={4}>
          <Button as={Link} to="/" variant="ghost" colorScheme="whiteAlpha" size="sm">
            Dashboard
          </Button>
          <Button as={Link} to="/alerts" variant="ghost" colorScheme="whiteAlpha" size="sm">
            Alerts
          </Button>
          <Button as={Link} to="/topology" variant="ghost" colorScheme="whiteAlpha" size="sm">
            Topology
          </Button>
          {Dev && (
            <Button as={Link} to="/dev" variant="outline" colorScheme="whiteAlpha" size="sm">
              Dev
            </Button>
          )}
        </HStack>
      </Flex>
    </Box>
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
              <Routes>
                <Route path="/" element={<Dashboard />} />
                <Route path="/alerts" element={<Alerts />} />
                <Route path="/topology" element={<Topology />} />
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
            </Box>
          </Box>
        </BrowserRouter>
      </QueryClientProvider>
    </ChakraProvider>
  );
}

export default App;

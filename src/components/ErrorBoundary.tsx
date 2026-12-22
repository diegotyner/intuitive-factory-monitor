/**
 * Last-resort safety net: an unexpected render error shows a message instead of
 * a blank screen. Data problems should never reach here (the data layer
 * validates everything); this is for bugs we didn't anticipate.
 */
import { Box, Button, Code, Container, Heading, Text, VStack } from "@chakra-ui/react";
import { Component, type ErrorInfo, type ReactNode } from "react";

interface State {
  error: Error | null;
}

export class ErrorBoundary extends Component<{ children: ReactNode }, State> {
  state: State = { error: null };

  static getDerivedStateFromError(error: Error): State {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error("Render error caught by ErrorBoundary", error, info.componentStack);
  }

  render() {
    if (!this.state.error) return this.props.children;
    return (
      <Container maxW="container.md" py={10}>
        <Box borderWidth="1px" borderColor="red.200" bg="red.50" borderRadius="md" p={6} role="alert">
          <VStack align="start" spacing={3}>
            <Heading size="md" color="red.800">This page hit an unexpected problem</Heading>
            <Text color="red.900">
              The rest of the app still works. Use the navigation above, or reload the page. If it keeps
              happening, report it with the message below.
            </Text>
            <Code fontSize="xs" whiteSpace="pre-wrap">{this.state.error.message}</Code>
            <Button colorScheme="red" variant="outline" size="sm" onClick={() => window.location.reload()}>
              Reload page
            </Button>
          </VStack>
        </Box>
      </Container>
    );
  }
}

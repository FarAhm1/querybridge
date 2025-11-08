
import { Box, VStack, Heading, Text, Button } from '@chakra-ui/react';
import { useState } from 'react';
import { ColorModeButton, useColorModeValue } from './components/ui/color-mode';
import AuthModal from './components/ui/AuthModal';
import ConvertForm from './components/ui/ConvertForm';
import SavedQueries from './components/ui/SavedQueries';

export default function Page() {
  const [authOpen, setAuthOpen] = useState(false);
  const [showDashboard, setShowDashboard] = useState(false);
  const headerBg = useColorModeValue('white', 'gray.900');
  const mainBg = useColorModeValue('gray.50', 'gray.800');

  return (
    <Box minH="100vh" bg={mainBg}>
      {/* Header */}
      <Box as="header" w="100%" px={{ base: 4, md: 8 }} py={4} bg={headerBg} boxShadow="sm" display="flex" alignItems="center" justifyContent="space-between" position="relative">
        <Box w="100%" display="flex" alignItems="center" justifyContent="center">
          <Heading size="xl" letterSpacing="tight" fontWeight="bold">
            QueryBridge
          </Heading>
        </Box>
        <Box display="flex" alignItems="center" gap={4} position="absolute" right={{ base: 4, md: 8 }} top={4}>
          <Button colorScheme="blue" variant="solid" size="md" onClick={() => setShowDashboard(true)}>
            My Queries
          </Button>
          <Button colorScheme="gray" variant="outline" size="md" onClick={() => setAuthOpen(true)}>
            Login / Signup
          </Button>
          <ColorModeButton />
        </Box>
      </Box>

      {/* Main Content */}
      <Box textAlign="center" pt="5vh">
        <VStack gap="4">
          <Heading size="2xl" letterSpacing="tight">
            Welcome to QueryBridge
          </Heading>
          <Text fontSize={'md'}>Bridge your query across databases!</Text>
          <ConvertForm onRequireAuth={() => setAuthOpen(true)} />
        </VStack>
      </Box>

      {/* Modals */}
      <AuthModal isOpen={authOpen} onClose={() => setAuthOpen(false)} />
      <SavedQueries isOpen={showDashboard} onClose={() => setShowDashboard(false)} />
    </Box>
  );
}

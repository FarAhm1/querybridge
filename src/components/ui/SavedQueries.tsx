import React, { useEffect, useState } from 'react';
import { Box, VStack, Text, Button, Spinner, Dialog, IconButton } from '@chakra-ui/react';
import { useColorModeValue } from './color-mode';
import { supabase } from '../../logic/supabaseClient';

interface Query {
  id: string;
  title: string;
  universal_query: string;
  converted_queries: Record<string, string>;
  filters: Record<string, string>;
  created_at: string;
  output: string;
};

interface SavedQueriesProps {
  isOpen: boolean;
  onClose: () => void;
}

const SavedQueries: React.FC<SavedQueriesProps> = ({ isOpen, onClose }) => {
  const [queries, setQueries] = useState<Query[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [editingQuery, setEditingQuery] = useState<Query | null>(null);

  const fetchQueries = async () => {
    setLoading(true);
    setError(null);
    const { data, error } = await supabase
      .from('queries')
      .select('*')
      .order('created_at', { ascending: false });
    
    if (error) {
      setError(error.message);
    } else {
      setQueries(data || []);
    }
    setLoading(false);
  };

  const deleteQuery = async (id: string) => {
    if (!window.confirm('Are you sure you want to delete this query?')) return;
    
    setLoading(true);
    const { error } = await supabase.from('queries').delete().eq('id', id);
    
    if (error) {
      setError(error.message);
    } else {
      setQueries(queries.filter(q => q.id !== id));
    }
    setLoading(false);
  };

  const editQuery = async (id: string, updates: Partial<Query>) => {
    setLoading(true);
    const { error } = await supabase
      .from('queries')
      .update(updates)
      .eq('id', id);
    
    if (error) {
      setError(error.message);
    } else {
      setQueries(queries.map(q => q.id === id ? { ...q, ...updates } : q));
      setEditingQuery(null);
    }
    setLoading(false);
  };

  useEffect(() => {
    fetchQueries();
  }, []);

  // Adaptive colors for dark/light mode
  const bg = useColorModeValue('white', 'gray.800');
  const cardBg = useColorModeValue('gray.50', 'gray.700');
  const textColor = useColorModeValue('gray.900', 'gray.100');
  const mutedText = useColorModeValue('gray.500', 'gray.400');
  const borderColor = useColorModeValue('#e2e8f0', '#444');

  return isOpen ? (
    <Box 
      position="fixed"
      top="0"
      left="0"
      right="0"
      bottom="0"
      bg="rgba(0,0,0,0.6)"
      backdropFilter="blur(2px)"
      display="flex"
      alignItems="center"
      justifyContent="center"
      zIndex={1000}
    >
      <Box 
        maxW="800px" 
        w="90%" 
        maxH="90vh" 
        overflowY="auto" 
        bg={bg} 
        borderRadius="lg" 
        boxShadow="xl"
        position="relative"
      >
        <Box p={6} borderBottomWidth={1} borderColor={borderColor}>
          <Text fontSize="xl" fontWeight="bold" color={textColor}>My Saved Queries</Text>
          <Button 
            position="absolute" 
            top={4} 
            right={4}
            onClick={onClose}
            variant="ghost"
            size="sm"
          >
            ✕
          </Button>
        </Box>
        
        <Box p={6}>
          {loading ? (
            <Box display="flex" justifyContent="center" py={8}>
              <Spinner size="lg" />
            </Box>
          ) : error ? (
            <Text color="red.500" textAlign="center">{error}</Text>
          ) : (
            <VStack gap={4} align="stretch">
              {queries.length === 0 ? (
                <Text color={mutedText} textAlign="center">No saved queries found.</Text>
              ) : (
                queries.map(q => (
                  <Box 
                    key={q.id} 
                    p={4} 
                    borderRadius="md" 
                    bg={cardBg} 
                    border={`1px solid ${borderColor}`}
                    transition="all 0.2s"
                    _hover={{ transform: 'translateY(-1px)', boxShadow: 'md' }}
                  >
                    <Text fontSize="lg" fontWeight="bold" color={textColor} mb={1}>
                      {q.title || 'Untitled Query'}
                    </Text>
                    <Text fontSize="sm" color={mutedText} mb={3}>
                      {new Date(q.created_at).toLocaleString()}
                    </Text>
                    
                    <Box p={3} borderRadius="md" bg={bg} borderWidth={1} borderColor={borderColor} mb={3}>
                      <Text fontWeight="medium" color={textColor} mb={1}>Universal Query:</Text>
                      <Text color={textColor}>{q.universal_query}</Text>
                    </Box>
                    
                    <Box>
                      <Box display="flex" gap={2} flexWrap="wrap" mb={2}>
                        <Button 
                          size="sm"
                          onClick={() => navigator.clipboard.writeText(q.universal_query)}
                          colorScheme="blue"
                        >
                          Copy Universal Query
                        </Button>
                        <Button 
                          size="sm"
                          onClick={() => navigator.clipboard.writeText(JSON.stringify(q.converted_queries, null, 2))}
                          colorScheme="teal"
                        >
                          Copy Converted Queries
                        </Button>
                      </Box>

                      {/* Edit and Delete buttons */}
                      <Box display="flex" gap={2} mt={3} pt={3} borderTopWidth={1} borderColor={borderColor}>
                        {editingQuery?.id === q.id ? (
                          <>
                            <Button 
                              size="sm"
                              onClick={() => editQuery(q.id, editingQuery)}
                              colorScheme="green"
                              flex="1"
                            >
                              Save Changes
                            </Button>
                            <Button 
                              size="sm"
                              onClick={() => setEditingQuery(null)}
                              variant="ghost"
                              flex="1"
                            >
                              Cancel
                            </Button>
                          </>
                        ) : (
                          <>
                            <Button 
                              size="sm"
                              onClick={() => setEditingQuery(q)}
                              colorScheme="blue"
                              variant="outline"
                              flex="1"
                            >
                              Edit
                            </Button>
                            <Button 
                              size="sm"
                              onClick={() => deleteQuery(q.id)}
                              colorScheme="red"
                              variant="outline"
                              flex="1"
                            >
                              Delete
                            </Button>
                          </>
                        )}
                      </Box>
                    </Box>
                  </Box>
                ))
              )}
            </VStack>
          )}
          {error && (
            <Box mt={4} p={3} bg="red.50" borderRadius="md" borderWidth={1} borderColor="red.200">
              <Text color="red.500">{error}</Text>
            </Box>
          )}
        </Box>
      </Box>
    </Box>
  ) : null;
};

export default SavedQueries;

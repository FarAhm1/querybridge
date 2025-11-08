
import React, { useState } from 'react';
import { Box, VStack, HStack, Input, Button, Text, Stack } from '@chakra-ui/react';
import { Checkbox } from '@chakra-ui/react';
import { saveUserQuery } from '../../logic/saveUserQuery';
import { supabase } from '../../logic/supabaseClient';
import { translateQuery } from '../../logic/translateQuery';
import { useColorModeValue } from './color-mode';

const DATABASES = [
  { label: 'PubMed', value: 'pubmed' },
  { label: 'ScienceDirect', value: 'sciencedirect' },
  { label: 'Scopus', value: 'scopus' },
  { label: 'IEEE Xplore', value: 'ieee' },
];

interface ConvertFormProps {
  onRequireAuth: () => void;
}

const ConvertForm: React.FC<ConvertFormProps> = ({ onRequireAuth }) => {
  const [fields, setFields] = useState([{ value: '', logic: 'AND', not: false, phrase: false, parenLeft: false, parenRight: false }]);
  const [filters, setFilters] = useState({ year: '', author: '', journal: '', subject: '' });
  const [showFilters, setShowFilters] = useState(false);
  const [selectedDbs, setSelectedDbs] = useState<string[]>([]);
  const [results, setResults] = useState<Record<string, string>>({});
  const [saveStatus, setSaveStatus] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [showSaveDialog, setShowSaveDialog] = useState(false);
  const [saveTitle, setSaveTitle] = useState('');

  const updateField = (idx: number, key: string, val: any) => {
    setFields((fields) => fields.map((f, i) => (i === idx ? { ...f, [key]: val } : f)));
  };

  const addField = () => {
    setFields((fields) => [...fields, { value: '', logic: 'AND', not: false, phrase: false, parenLeft: false, parenRight: false }]);
  };

  const removeField = (idx: number) => {
    setFields((fields) => fields.filter((_, i) => i !== idx));
  };

  const handleTranslate = () => {
    const newResults: Record<string, string> = {};
    selectedDbs.forEach((db) => {
      newResults[db] = translateQuery(fields, db, filters);
    });
    setResults(newResults);
  };

  const handleSave = async (input: string, output: string) => {
    setShowSaveDialog(true);
  };

  const confirmSave = async (input: string, output: string) => {
    setLoading(true);
    setSaveStatus(null);
    const { data: userData } = await supabase.auth.getUser();
    if (!userData?.user) {
      onRequireAuth();
      setLoading(false);
      return;
    }
    try {
      await saveUserQuery({
        title: saveTitle,
        universal_query: input,
        converted_queries: results,
        filters,
        output
      });
      setSaveStatus('Saved successfully!');
      setShowSaveDialog(false);
      setSaveTitle('');
    } catch (err: any) {
      setSaveStatus('Error saving: ' + err.message);
    } finally {
      setLoading(false);
    }
  };

  // Adaptive colors for light/dark mode
  const bg = useColorModeValue('white', 'gray.800');
  const cardBg = useColorModeValue('gray.50', 'gray.700');
  const textColor = useColorModeValue('gray.900', 'gray.100');
  const mutedText = useColorModeValue('gray.500', 'gray.400');

  return (
    <Box maxW="900px" mx="auto" mt={8} p={4} borderRadius={8} boxShadow="md" bg={bg}>
      <Text fontSize="xl" fontWeight="bold" mb={4} color={textColor}>Build Your Query</Text>
      <HStack align="start" gap={8}>
        {/* Input Section */}
        <Box flex={1} minW="320px">
          <VStack gap={4} align="stretch">
            {fields.map((field, idx) => (
              <HStack key={idx} gap={2} align="center">
                {idx > 0 && ( 
                  <select
                    value={field.logic}
                    onChange={e => updateField(idx, 'logic', e.target.value)}
                    style={{ width: '64px', height: '2em', borderRadius: 6, fontSize: '0.95em' }}
                  >
                    <option value="AND">AND</option>
                    <option value="OR">OR</option>
                    <option value="NOT">NOT</option>
                  </select>
                )}
                <Input
                  placeholder={idx === 0 ? 'Type here...' : 'Add another condition...'}
                  value={field.value}
                  onChange={e => updateField(idx, 'value', e.target.value)}
                  color={textColor}
                  bg={cardBg}
                  size="sm"
                  width="180px"
                />
                {fields.length > 1 && (
                  <Button size="xs" colorScheme="red" onClick={() => removeField(idx)}>-</Button>
                )}
                {idx === fields.length - 1 && (
                  <Button size="xs" colorScheme="blue" onClick={addField}>+</Button>
                )}
              </HStack>
            ))}
            {/* Universal Query Preview */}
            <Box mt={2} p={3} borderRadius={8} bg={cardBg} border="1px solid #888">
              <Text fontWeight="semibold" mb={1} color={textColor}>Universal Query Preview</Text>
              <Text fontSize="sm" color={textColor}>
                {fields
                  .map((f, i) => (i > 0 ? ` ${f.logic} ` : '') + f.value)
                  .join('')}
              </Text>
            </Box>
            <Box mt={4}>
              <Text fontWeight="semibold" mb={2} color={textColor}>Select Databases</Text>
              <Stack direction="row" flexWrap="wrap" gap={4}>
                {DATABASES.map(db => (
                  <Checkbox.Root
                    key={db.value}
                    checked={!!selectedDbs.includes(db.value)}
                    onCheckedChange={details => {
                      const isChecked = typeof details === 'boolean' ? details : details.checked;
                      if (isChecked) {
                        setSelectedDbs(prev => prev.includes(db.value) ? prev : [...prev, db.value]);
                      } else {
                        setSelectedDbs(prev => prev.filter(v => v !== db.value));
                      }
                    }}
                    colorPalette="blue"
                  >
                    <Checkbox.HiddenInput />
                    <Checkbox.Control>
                      <Checkbox.Indicator />
                    </Checkbox.Control>
                    <Checkbox.Label>{db.label}</Checkbox.Label>
                  </Checkbox.Root>
                ))}
              </Stack>
            </Box>
            <Box mt={2} mb={2}>
              <Button size="sm" variant="outline" colorScheme="gray" onClick={() => setShowFilters(f => !f)}>
                {showFilters ? 'Hide Filters' : 'Show Filters'}
              </Button>
            </Box>
            {showFilters && (
              <Box p={3} borderRadius={8} bg={cardBg} border="1px solid #888" mt={2} mb={2}>
                <Text fontWeight="semibold" mb={2} color={textColor}>Filters</Text>
                <VStack gap={2} align="stretch">
                  <Input placeholder="Year" value={filters.year} onChange={e => setFilters(f => ({ ...f, year: e.target.value }))} color={textColor} bg={bg} />
                  <Input placeholder="Author" value={filters.author} onChange={e => setFilters(f => ({ ...f, author: e.target.value }))} color={textColor} bg={bg} />
                  <Input placeholder="Journal" value={filters.journal} onChange={e => setFilters(f => ({ ...f, journal: e.target.value }))} color={textColor} bg={bg} />
                  <Input placeholder="Subject Area" value={filters.subject} onChange={e => setFilters(f => ({ ...f, subject: e.target.value }))} color={textColor} bg={bg} />
                </VStack>
              </Box>
            )}
            <Button colorScheme="teal" onClick={handleTranslate} disabled={fields.some(f => !f.value) || selectedDbs.length === 0} mt={4}>
              Convert
            </Button>
          </VStack>
        </Box>
        {/* Output Section */}
        <Box flex={1} minW="320px">
          <Text fontSize="lg" fontWeight="bold" mb={2} color={textColor}>Results</Text>
          <VStack gap={4} align="stretch">
            {Object.entries(results).length === 0 ? (
              <Text color={mutedText}>No results yet. Convert to see output.</Text>
            ) : (
              Object.entries(results).map(([db, translated]) => (
                <Box key={db} p={4} borderRadius={8} boxShadow="sm" bg={cardBg}>
                  <Text fontWeight="bold" color={textColor}>{DATABASES.find(d => d.value === db)?.label || db}</Text>
                  <Text mt={2} color={textColor}>{translated}</Text>
                  <Button size="sm" mt={2} onClick={() => navigator.clipboard.writeText(translated)} colorScheme="gray">
                    Copy
                  </Button>
                </Box>
              ))
            )}
          </VStack>
          {Object.entries(results).length > 0 && (
            <Button colorScheme="green" mt={6} onClick={() => handleSave(fields.map(f => f.value).join(' '), Object.values(results).join('\n\n'))} disabled={loading}>
              {loading ? 'Saving...' : 'Save All Outputs'}
            </Button>
          )}
          {showSaveDialog && (
            <Box mt={4} p={4} borderRadius={8} bg={cardBg} border="1px solid #888">
              <Text fontWeight="semibold" mb={2} color={textColor}>Save Query</Text>
              <Input
                placeholder="Title for your query (e.g. Cancer ML 2023)"
                value={saveTitle}
                onChange={e => setSaveTitle(e.target.value)}
                color={textColor}
                bg={bg}
                mb={2}
              />
              <Button colorScheme="blue" onClick={() => confirmSave(fields.map(f => f.value).join(' '), Object.values(results).join('\n\n'))} disabled={loading || !saveTitle}>
                {loading ? 'Saving...' : 'Confirm Save'}
              </Button>
              <Button variant="ghost" ml={2} onClick={() => setShowSaveDialog(false)}>
                Cancel
              </Button>
            </Box>
          )}
          {saveStatus && <Text mt={2} color={saveStatus.startsWith('Error') ? 'red.500' : 'green.500'}>{saveStatus}</Text>}
        </Box>
      </HStack>
    </Box>
  );
};

export default ConvertForm;

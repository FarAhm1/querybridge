import {
  Box,
  Button,
  Card,
  ClientOnly,
  HStack,
  Heading,
  Image,
  Input,
  Listbox,
  Skeleton,
  Text,
  VStack,
  createListCollection,
} from '@chakra-ui/react'
import { ColorModeButton } from './components/ui/color-mode'
import { useState } from 'react'
import { translateQuery } from './logic/translateQuery'

export default function Page() {
  const [fields, setFields] = useState([{ value: '', logic: 'AND' }])
  const [selectedDbs, setSelectedDbs] = useState<string[]>([])
  const [results, setResults] = useState<Record<string, string>>({})

  const databases = createListCollection({
    items: [
      { label: 'PubMed', value: 'pubmed' },
      { label: 'ScienceDirect', value: 'sciencedirect' },
      { label: 'Scopus', value: 'scopus' },
      { label: 'IEEE Xplore', value: 'ieee' },
    ],
  })

  const updateField = (idx: number, key: 'value' | 'logic', val: string) => {
    setFields((fields) => fields.map((f, i) => (i === idx ? { ...f, [key]: val } : f)))
  }

  const addField = () => {
    setFields((fields) => [...fields, { value: '', logic: 'AND' }])
  }

  const removeField = (idx: number) => {
    setFields((fields) => fields.filter((_, i) => i !== idx))
  }

  const handleTranslate = () => {
    const newResults: Record<string, string> = {}
    selectedDbs.forEach((db) => {
      newResults[db] = translateQuery(fields, db)
    })
    setResults(newResults)
  }

  return (
    <Box textAlign="center" pt="5vh">
      <VStack gap="4">
        <Image src="src/assets/logo.png" alt="QueryBridge Logo" height={'200px'} />
        <Heading size="2xl" letterSpacing="tight">
          Welcome to QueryBridge
        </Heading>
        <Text fontSize={'md'}>Bridge your query across databases!</Text>

        <VStack gap="2" align="stretch" maxW="md" mx="auto">
          {fields.map((field, idx) => (
            <HStack key={idx}>
              {idx > 0 && (
                <select
                  value={field.logic}
                  onChange={(e) => updateField(idx, 'logic', e.target.value)}
                  style={{ height: '2.5em', borderRadius: 6 }}
                >
                  <option value="AND">AND</option>
                  <option value="OR">OR</option>
                </select>
              )}
              <Input
                placeholder={
                  idx === 0 ? 'Type here...' : 'Add another condition...'
                }
                value={field.value}
                onChange={(e) => updateField(idx, 'value', e.target.value)}
              />
              {fields.length > 1 && (
                <Button size="sm" colorScheme="red" onClick={() => removeField(idx)}>
                  -
                </Button>
              )}
              {idx === fields.length - 1 && (
                <Button size="sm" colorScheme="blue" onClick={addField}>
                  +
                </Button>
              )}
            </HStack>
          ))}
        </VStack>

        <Listbox.Root
          collection={databases}
          selectionMode="multiple"
          maxW="320px"
          onValueChange={(details) => setSelectedDbs(details.value)}
        >
          <Listbox.Label>Select databases (multiple)</Listbox.Label>
          <Listbox.Content>
            {databases.items.map((database) => (
              <Listbox.Item item={database} key={database.value}>
                <Listbox.ItemText>{database.label}</Listbox.ItemText>
                <Listbox.ItemIndicator />
              </Listbox.Item>
            ))}
          </Listbox.Content>
        </Listbox.Root>

        <HStack>
          <Button onClick={handleTranslate}>Let's go!</Button>
        </HStack>

        <VStack gap="4" w="auto" maxW="600px" mt="6">
          {Object.entries(results).map(([db, translated]) => (
            <Card.Root key={db} w="100%" textAlign="left" shadow="md">
              <Card.Header fontWeight="bold">{db}</Card.Header>
              <Card.Body>
                <Text>{translated}</Text>
                <Button size="sm" mt="2" onClick={() => navigator.clipboard.writeText(translated)}>
                  Copy
                </Button>
              </Card.Body>
            </Card.Root>
          ))}
        </VStack>
      </VStack>

      <Box pos="absolute" top="4" right="4">
        <ClientOnly fallback={<Skeleton w="10" h="10" rounded="md" />}>
          <ColorModeButton />
        </ClientOnly>
      </Box>
    </Box>
  )
}

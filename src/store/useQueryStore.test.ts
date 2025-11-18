import { describe, it, expect, vi, beforeEach } from 'vitest'
import { act } from 'react'
import { useQueryStore } from './useQueryStore'

// Mock the IPC layer used by the store
vi.mock('../lib/ipc', () => {
  return {
    readRules: vi.fn(async () => ({
      pubmed: { and: 'AND', or: 'OR', not: 'NOT', phrase_quote: '"', space_around_parens: false },
    })),
    readAcademicRulesRaw: vi.fn(async () => ({ PubMed: { boolean_operators: ['AND','OR','NOT'], phrase_searching: 'Use double quotes' } })),
    loadQueries: vi.fn(async () => []),
    saveQueries: vi.fn(async () => {}),
    formatQuery: vi.fn(async (_db: string, raw: string) => `FMT(${raw})`),
  }
})

// bring types for mock access
import * as ipc from '../lib/ipc'

const initial = {
  rules: null as any,
  databases: [] as string[],
  selectedDb: 'pubmed',
  raw: '',
  formatted: '',
  saved: [] as any[],
  loading: false,
  error: undefined as string | undefined,
}

describe('useQueryStore', () => {
  beforeEach(() => {
    // reset store to initial state before each test
    useQueryStore.setState({ ...initial })
    vi.clearAllMocks()
  })

  it('init loads rules and saved queries and selects first db', async () => {
    await act(async () => {
      await useQueryStore.getState().init()
    })
    const s = useQueryStore.getState()
    expect(s.rules).toBeTruthy()
    expect(s.databases).toEqual(['pubmed'])
    expect(s.selectedDb).toBe('pubmed')
    expect(s.saved).toEqual([])
  })

  it('formatNow formats current raw with selected db', async () => {
    useQueryStore.setState({ raw: 'heart AND lung', selectedDb: 'pubmed' })
    await act(async () => {
      await useQueryStore.getState().formatNow()
    })
    const s = useQueryStore.getState()
    expect(ipc.formatQuery).toHaveBeenCalledWith('pubmed', 'heart AND lung')
    expect(s.formatted).toBe('FMT(heart AND lung)')
    expect(s.error).toBeUndefined()
  })

  it('formatNow sets error on IPC failure', async () => {
    ;(ipc.formatQuery as any).mockRejectedValueOnce(new Error('bad input'))
    useQueryStore.setState({ raw: 'oops', selectedDb: 'pubmed' })
    await act(async () => {
      await useQueryStore.getState().formatNow()
    })
    const s = useQueryStore.getState()
    expect(s.error).toContain('bad input')
  })

  it('saveCurrent prepends a new saved query and persists it', async () => {
    useQueryStore.setState({ raw: 'cancer', selectedDb: 'pubmed', saved: [] })
    await act(async () => {
      await useQueryStore.getState().saveCurrent('My Query')
    })
    const s = useQueryStore.getState()
    expect(s.saved.length).toBe(1)
    expect(s.saved[0].name).toBe('My Query')
    expect(ipc.saveQueries).toHaveBeenCalledWith(s.saved)
  })
})

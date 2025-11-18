import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import SavedQueries from './SavedQueries'
import { useQueryStore } from '../store/useQueryStore'

vi.mock('../lib/ipc', () => ({
  readRules: vi.fn(async () => ({
    pubmed: { and: 'AND', or: 'OR', not: 'NOT', phrase_quote: '"', space_around_parens: false },
  })),
  loadQueries: vi.fn(async () => []),
  saveQueries: vi.fn(async () => {}),
  formatQuery: vi.fn(async (_db: string, raw: string) => `FMT(${raw})`),
}))
import * as ipc from '../lib/ipc'

describe('SavedQueries', () => {
  beforeEach(() => {
    useQueryStore.setState({
      rules: null,
      databases: ['pubmed'],
      dbLabels: { pubmed: 'PubMed' },
      selectedDb: 'pubmed',
      raw: '',
      formatted: '',
      selectedCompareDbs: [],
      batchFormatted: {},
      saved: [],
      loading: false,
      error: undefined,
      academicRaw: { PubMed: { boolean_operators: ['AND', 'OR', 'NOT'] } },
      ...(useQueryStore.getState() as any),
    })
    vi.clearAllMocks()
  })

  it('renders empty state', () => {
    render(<SavedQueries />)
    expect(screen.getByText(/No saved queries yet/i)).toBeInTheDocument()
  })

  it('deletes a saved query and persists', async () => {
    const user = userEvent.setup()
    // seed store with 2 entries
    useQueryStore.setState({
      saved: [
        { id: '1', name: 'One', database: 'pubmed', raw: 'A' },
        { id: '2', name: 'Two', database: 'pubmed', raw: 'B' },
      ],
    })

    render(<SavedQueries />)

    const delButtons = screen.getAllByRole('button', { name: 'Delete' })
    await user.click(delButtons[0])

    const s = useQueryStore.getState()
    expect(s.saved.map((q) => q.id)).toEqual(['2'])
    expect(ipc.saveQueries).toHaveBeenCalledWith(s.saved)
  })

  it('loads a saved query into the editor', async () => {
    const user = userEvent.setup()
    useQueryStore.setState({
      saved: [
        { id: 'x', name: 'X', database: 'pubmed', raw: 'cancer' },
      ],
    })

    render(<SavedQueries />)
    await user.click(screen.getByRole('button', { name: 'Load' }))
    const s = useQueryStore.getState()
    expect(s.selectedDb).toBe('pubmed')
    expect(s.raw).toBe('cancer')
  })
})

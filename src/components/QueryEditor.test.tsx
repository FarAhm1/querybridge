import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import QueryEditor from './QueryEditor'
import { useQueryStore } from '../store/useQueryStore'

vi.mock('../lib/ipc', () => ({
  readRules: vi.fn(async () => ({
    pubmed: { and: 'AND', or: 'OR', not: 'NOT', phrase_quote: '"', space_around_parens: false },
  })),
  readAcademicRulesRaw: vi.fn(async () => ({ PubMed: { boolean_operators: ['AND','OR','NOT'], phrase_searching: 'Use double quotes' } })),
  loadQueries: vi.fn(async () => []),
  saveQueries: vi.fn(async () => {}),
  formatQuery: vi.fn(async (_db: string, raw: string) => `FMT(${raw})`),
}))
import * as ipc from '../lib/ipc'

describe('QueryEditor', () => {
  beforeEach(() => {
    useQueryStore.setState({
      rules: null,
      databases: [],
      selectedDb: 'pubmed',
      raw: '',
      formatted: '',
      saved: [],
      loading: false,
      error: undefined,
      // actions will be provided by the real store implementation
      ...(useQueryStore.getState() as any),
    })
    vi.clearAllMocks()
  })

  it('formats text when clicking Format', async () => {
    render(<QueryEditor />)
    const user = userEvent.setup()

    // The first textarea is the raw input; second is formatted output
    const textareas = await screen.findAllByRole('textbox')
    const rawBox = textareas[0] as HTMLTextAreaElement
    const formattedBox = textareas[1] as HTMLTextAreaElement

    await user.type(rawBox, 'heart AND lung')
    const btn = screen.getByRole('button', { name: 'Format' })
    await user.click(btn)

    // After async formatting completes, formatted box shows result
    // Poll until it updates
    await screen.findByDisplayValue('FMT(heart AND lung)')
    expect(formattedBox.value).toBe('FMT(heart AND lung)')
    expect(ipc.formatQuery).toHaveBeenCalledWith('pubmed', 'heart AND lung')
  })

  it('shows an error when formatting fails', async () => {
    ;(ipc.formatQuery as any).mockRejectedValueOnce(new Error('parse error'))
    render(<QueryEditor />)
    const user = userEvent.setup()
    const [rawBox] = await screen.findAllByRole('textbox')
    await user.type(rawBox as HTMLTextAreaElement, 'bad')
    await user.click(screen.getByRole('button', { name: 'Format' }))
    expect(await screen.findByText(/parse error/i)).toBeInTheDocument()
  })
})

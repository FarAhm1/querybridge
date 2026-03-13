import { useState } from 'react'
import {
  DATABASES,
  formatQuery,
  toFriendlyDbLabel,
  getDbSyntaxHints,
  type QueryFilters,
} from './lib/queryEngine'

function App() {
  const [selectedDb, setSelectedDb] = useState<string>(DATABASES[0] ?? 'pubmed')
  const [raw, setRaw] = useState('')
  const [author, setAuthor] = useState('')
  const [yearFrom, setYearFrom] = useState<string>('')
  const [yearTo, setYearTo] = useState<string>('')
  const [formatted, setFormatted] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [isFormatting, setIsFormatting] = useState(false)
  const [autoclosedCount, setAutoclosedCount] = useState(0)
  const [hintsOpen, setHintsOpen] = useState(false)

  const hints = getDbSyntaxHints(selectedDb)

  function buildFilters(): QueryFilters | undefined {
    const from = yearFrom.trim() ? parseInt(yearFrom, 10) : undefined
    const to = yearTo.trim() ? parseInt(yearTo, 10) : undefined
    if (!author.trim() && from == null && to == null) return undefined
    return {
      author: author.trim() || undefined,
      yearFrom: Number.isFinite(from) ? from : undefined,
      yearTo: Number.isFinite(to) ? to : undefined,
    }
  }

  async function handleFormat() {
    const filters = buildFilters()
    if (!raw.trim() && !filters?.author && filters?.yearFrom == null && filters?.yearTo == null) {
      setFormatted('')
      setAutoclosedCount(0)
      setError(null)
      return
    }
    try {
      setIsFormatting(true)
      setError(null)
      const { formatted: out, autoclosedCount: n } = await Promise.resolve(
        formatQuery(selectedDb, raw, filters)
      )
      setFormatted(out)
      setAutoclosedCount(n)
    } catch (e: any) {
      setError(String(e?.message ?? e))
    } finally {
      setIsFormatting(false)
    }
  }

  async function handleCopy() {
    if (!formatted) return
    try {
      await navigator.clipboard.writeText(formatted)
    } catch {
      // ignore
    }
  }

  return (
    <div className="min-h-screen bg-slate-950 text-slate-50 flex items-center justify-center px-4">
      <div className="w-full max-w-3xl">
        <header className="mb-6">
          <h1 className="text-3xl font-semibold tracking-tight">QueryBridge</h1>
          <p className="text-sm text-slate-400">
            Minimal boolean query formatter for PubMed, Scopus, ScienceDirect, and Web of Science.
          </p>
        </header>

        <main className="rounded-2xl border border-slate-800 bg-slate-900/60 shadow-xl backdrop-blur-sm p-5 space-y-5">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <label className="flex flex-col gap-1 text-sm font-medium text-slate-200">
              Database
              <select
                value={selectedDb}
                onChange={(e) => setSelectedDb(e.target.value)}
                className="mt-1 rounded-md border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-slate-50 shadow-sm outline-none ring-0 focus:border-indigo-400 focus:ring-1 focus:ring-indigo-400"
              >
                {DATABASES.map((db) => (
                  <option key={db} value={db}>
                    {toFriendlyDbLabel(db)}
                  </option>
                ))}
              </select>
            </label>
            <button
              type="button"
              onClick={handleFormat}
              disabled={isFormatting}
              className="inline-flex items-center justify-center rounded-md bg-indigo-500 px-4 py-2 text-sm font-medium text-white shadow-sm transition hover:bg-indigo-400 disabled:cursor-not-allowed disabled:bg-indigo-500/60"
            >
              {isFormatting ? 'Formatting…' : 'Format query'}
            </button>
          </div>

          <div className="space-y-2">
            <label className="block text-sm font-medium text-slate-200">
              Raw boolean query
            </label>
            <textarea
              value={raw}
              onChange={(e) => setRaw(e.target.value)}
              rows={4}
              spellCheck={false}
              placeholder='e.g. (heart OR cardiac) AND (surgery NOT pediatric)'
              className="w-full resize-y rounded-md border border-slate-700 bg-slate-950 px-3 py-2 text-sm font-mono text-slate-50 shadow-sm outline-none ring-0 placeholder:text-slate-600 focus:border-indigo-400 focus:ring-1 focus:ring-indigo-400"
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div className="space-y-1">
              <label className="block text-sm font-medium text-slate-200">Author (optional)</label>
              <input
                type="text"
                value={author}
                onChange={(e) => setAuthor(e.target.value)}
                placeholder="e.g. Smith J"
                className="w-full rounded-md border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-50 shadow-sm outline-none ring-0 placeholder:text-slate-500 focus:border-indigo-400 focus:ring-1 focus:ring-indigo-400"
              />
            </div>
            <div className="space-y-1">
              <label className="block text-sm font-medium text-slate-200">Year from (optional)</label>
              <input
                type="number"
                min={1900}
                max={2100}
                value={yearFrom}
                onChange={(e) => setYearFrom(e.target.value)}
                placeholder="e.g. 2020"
                className="w-full rounded-md border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-50 shadow-sm outline-none ring-0 placeholder:text-slate-500 focus:border-indigo-400 focus:ring-1 focus:ring-indigo-400"
              />
            </div>
            <div className="space-y-1">
              <label className="block text-sm font-medium text-slate-200">Year to (optional)</label>
              <input
                type="number"
                min={1900}
                max={2100}
                value={yearTo}
                onChange={(e) => setYearTo(e.target.value)}
                placeholder="e.g. 2025"
                className="w-full rounded-md border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-50 shadow-sm outline-none ring-0 placeholder:text-slate-500 focus:border-indigo-400 focus:ring-1 focus:ring-indigo-400"
              />
            </div>
          </div>

          <div className="rounded-lg border border-slate-700/80 bg-slate-900/40">
            <button
              type="button"
              onClick={() => setHintsOpen((o) => !o)}
              className="flex w-full items-center justify-between px-3 py-2 text-left text-sm font-medium text-slate-300 hover:bg-slate-800/60"
            >
              <span>Syntax hints for {toFriendlyDbLabel(selectedDb)}</span>
              <span className="text-slate-500">{hintsOpen ? '▼' : '▶'}</span>
            </button>
            {hintsOpen && (
              <div className="border-t border-slate-700/80 px-3 py-3 text-xs text-slate-400 space-y-2">
                <p><strong className="text-slate-300">Boolean:</strong> {hints.boolean}</p>
                <p><strong className="text-slate-300">Author:</strong> {hints.author}</p>
                <p><strong className="text-slate-300">Year:</strong> {hints.year}</p>
              </div>
            )}
          </div>

          {error && (
            <div className="rounded-md border border-red-500/60 bg-red-950/40 px-3 py-2 text-xs text-red-200">
              {error}
            </div>
          )}

          {autoclosedCount > 0 && !error && (
            <p className="text-xs text-amber-200/90">
              {autoclosedCount} unmatched opening parenthesis{autoclosedCount === 1 ? '' : 's'} auto-closed at the end.
            </p>
          )}

          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-sm font-medium text-slate-200">Formatted query</span>
              <button
                type="button"
                onClick={handleCopy}
                disabled={!formatted}
                className="text-xs font-medium text-slate-300 underline-offset-2 hover:underline disabled:cursor-not-allowed disabled:text-slate-600"
              >
                Copy to clipboard
              </button>
            </div>
            <textarea
              value={formatted || ''}
              readOnly
              rows={4}
              className="w-full resize-y rounded-md border border-slate-800 bg-slate-950 px-3 py-2 text-sm font-mono text-slate-100 shadow-inner outline-none ring-0"
              placeholder='Click "Format query" to see the formatted result here'
            />
          </div>
        </main>
      </div>
    </div>
  )
}

export default App

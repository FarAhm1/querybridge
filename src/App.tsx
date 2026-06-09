import { useState, useEffect, useRef } from 'react'
import {
  DATABASES,
  formatQuery,
  toFriendlyDbLabel,
  getDbSyntaxHints,
  getDomainGroups,
  tokenizeHighlight,
  parseQuery,
  type QueryFilters,
  type QueryWarning,
} from './lib/queryEngine'

function getUrlParam(key: string): string | null {
  return new URLSearchParams(window.location.search).get(key)
}

const initialDb = getUrlParam('db') ?? localStorage.getItem('qb_db') ?? DATABASES[0] ?? 'pubmed'
const initialRaw = getUrlParam('q') ?? localStorage.getItem('qb_raw') ?? ''
const initialAuthor = getUrlParam('author') ?? localStorage.getItem('qb_author') ?? ''
const initialYearFrom = getUrlParam('yearFrom') ?? localStorage.getItem('qb_yearFrom') ?? ''
const initialYearTo = getUrlParam('yearTo') ?? localStorage.getItem('qb_yearTo') ?? ''

function App() {
  const [selectedDb, setSelectedDb] = useState(initialDb)
  const [raw, setRaw] = useState(initialRaw)
  const [author, setAuthor] = useState(initialAuthor)
  const [yearFrom, setYearFrom] = useState(initialYearFrom)
  const [yearTo, setYearTo] = useState(initialYearTo)
  const [formatted, setFormatted] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [autoclosedCount, setAutoclosedCount] = useState(0)
  const [warnings, setWarnings] = useState<QueryWarning[]>([])
  const [hintsOpen, setHintsOpen] = useState(false)
  const [debugOpen, setDebugOpen] = useState(false)
  const [copied, setCopied] = useState(false)

  const debounceRef = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const hints = getDbSyntaxHints(selectedDb)

  useEffect(() => { localStorage.setItem('qb_db', selectedDb) }, [selectedDb])
  useEffect(() => { localStorage.setItem('qb_raw', raw) }, [raw])
  useEffect(() => { localStorage.setItem('qb_author', author) }, [author])
  useEffect(() => { localStorage.setItem('qb_yearFrom', yearFrom) }, [yearFrom])
  useEffect(() => { localStorage.setItem('qb_yearTo', yearTo) }, [yearTo])

  useEffect(() => {
    if (debounceRef.current) clearTimeout(debounceRef.current)

    debounceRef.current = setTimeout(() => {
      const from = yearFrom.trim() ? parseInt(yearFrom, 10) : undefined
      const to = yearTo.trim() ? parseInt(yearTo, 10) : undefined
      const hasAuthor = author.trim().length > 0
      const hasYear = from != null || to != null

      let filters: QueryFilters | undefined
      if (hasAuthor || hasYear) {
        filters = {
          author: author.trim() || undefined,
          yearFrom: Number.isFinite(from) ? from : undefined,
          yearTo: Number.isFinite(to) ? to : undefined,
        }
      }

      if (!raw.trim() && !hasAuthor && from == null && to == null) {
        setFormatted('')
        setAutoclosedCount(0)
        setError(null)
        return
      }

      try {
        setError(null)
        const { formatted: out, autoclosedCount: n, warnings: w } = formatQuery(selectedDb, raw, filters)
        setFormatted(out)
        setAutoclosedCount(n)
        setWarnings(w)
      } catch (e: unknown) {
        setError(e instanceof Error ? e.message : String(e))
      }
    }, 350)

    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current)
    }
  }, [selectedDb, raw, author, yearFrom, yearTo])

  async function handleCopy() {
    if (!formatted) return
    try {
      await navigator.clipboard.writeText(formatted)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    } catch {
      // ignore
    }
  }

  const highlighted = tokenizeHighlight(formatted)

  return (
    <div className="min-h-screen bg-slate-950 text-slate-50 flex items-center justify-center px-4 py-8">
      <div className="w-full max-w-3xl">
        <header className="mb-6">
          <h1 className="text-3xl font-semibold tracking-tight">QueryBridge</h1>
          <p className="text-sm text-slate-400">
            Boolean query formatter for biomedical, multidisciplinary, and computer science databases.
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
                {getDomainGroups().map(({ domain, label, databases }) => (
                  <optgroup key={domain} label={label}>
                    {databases.map((db) => (
                      <option key={db} value={db}>
                        {toFriendlyDbLabel(db)}
                      </option>
                    ))}
                  </optgroup>
                ))}
              </select>
            </label>
          </div>

          <div className="space-y-2">
            <label className="block text-sm font-medium text-slate-200">
              Raw boolean query
              <span className="ml-2 text-xs font-normal text-slate-500">formats automatically</span>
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
            <div className="rounded-md border border-red-500/60 bg-red-950/40 px-3 py-2 text-xs text-red-200" role="alert">
              {error}
            </div>
          )}

          {autoclosedCount > 0 && !error && (
            <p className="text-xs text-amber-200/90" role="status">
              {autoclosedCount} unmatched opening parenthesis{autoclosedCount === 1 ? '' : 's'} auto-closed at the end.
            </p>
          )}

          {warnings.length > 0 && !error && (
            <div className="space-y-1">
              {warnings.map((w, i) => {
                const colorClass = w.severity === 'error'
                  ? 'border-red-500/60 bg-red-950/40 text-red-200'
                  : w.severity === 'warning'
                    ? 'border-amber-500/60 bg-amber-950/40 text-amber-200'
                    : 'border-sky-500/60 bg-sky-950/40 text-sky-200'
                return (
                  <div key={i} className={`rounded-md border ${colorClass} px-3 py-2 text-xs`} role="status">
                    {w.message}
                  </div>
                )
              })}
            </div>
          )}

          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-sm font-medium text-slate-200">Formatted query</span>
              <button
                type="button"
                onClick={handleCopy}
                disabled={!formatted}
                className="text-xs font-medium text-slate-300 underline-offset-2 transition-colors hover:underline disabled:cursor-not-allowed disabled:text-slate-600"
              >
                {copied ? 'Copied!' : 'Copy to clipboard'}
              </button>
            </div>
            <pre
              className={`w-full rounded-md border border-slate-800 bg-slate-950 px-3 py-2 text-sm font-mono shadow-inner outline-none ring-0 whitespace-pre-wrap break-all min-h-[5rem] ${formatted ? 'text-slate-100' : 'text-slate-500'}`}
            >
              {highlighted.length > 0 ? (
                highlighted.map((tok, i) => {
                  switch (tok.kind) {
                    case 'operator':
                      return <span key={i} className="text-cyan-400 font-semibold whitespace-nowrap">{tok.value}</span>
                    case 'paren':
                      return <span key={i} className="text-amber-400">{tok.value}</span>
                    case 'phrase':
                      return <span key={i} className="text-green-400">{tok.value}</span>
                    case 'filter':
                      return <span key={i} className="text-purple-400">{tok.value}</span>
                    case 'number':
                      return <span key={i} className="text-yellow-400">{tok.value}</span>
                    default:
                      return <span key={i}>{tok.value}</span>
                  }
                })
              ) : (
                formatted || 'The formatted result will appear here automatically.'
              )}
            </pre>
          </div>

          <div className="rounded-lg border border-slate-700/80 bg-slate-900/40">
            <button
              type="button"
              onClick={() => setDebugOpen((o) => !o)}
              className="flex w-full items-center justify-between px-3 py-2 text-left text-xs font-medium text-slate-500 hover:bg-slate-800/60"
            >
              <span>Debug: tokens, AST, warnings</span>
              <span className="text-slate-600">{debugOpen ? '▼' : '▶'}</span>
            </button>
            {debugOpen && raw.trim() && (
              <div className="border-t border-slate-700/80 px-3 py-3 text-xs text-slate-500 space-y-2 font-mono">
                <div>
                  <strong className="text-slate-400">Tokens:</strong>
                  <pre className="mt-1 whitespace-pre-wrap break-all">{(() => {
                    try {
                      return JSON.stringify(tokenizeHighlight(formatted), null, 2)
                    } catch { return '—' }
                  })()}</pre>
                </div>
                <div>
                  <strong className="text-slate-400">AST:</strong>
                  <pre className="mt-1 whitespace-pre-wrap break-all">{(() => {
                    try {
                      return JSON.stringify(parseQuery(raw), null, 2)
                    } catch { return '—' }
                  })()}</pre>
                </div>
                <div>
                  <strong className="text-slate-400">Warnings:</strong>
                  <pre className="mt-1 whitespace-pre-wrap break-all">{warnings.length > 0 ? JSON.stringify(warnings, null, 2) : 'none'}</pre>
                </div>
              </div>
            )}
          </div>
        </main>
      </div>
    </div>
  )
}

export default App

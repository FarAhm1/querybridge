import { create } from 'zustand'
import type { DbRulesMap, SavedQuery } from '../types'
import * as ipc from '../lib/ipc'

function toFriendlyDbLabel(key: string): string {
  const k = key.toLowerCase()
  switch (k) {
    case 'pubmed':
      return 'PubMed'
    case 'scopus':
      return 'Scopus'
    case 'sciencedirect':
      return 'ScienceDirect'
    case 'webofscience':
      return 'Web of Science'
    default:
      // Fallback: split words by non-letters or camelcase-ish
      return key
        .replace(/[-_]+/g, ' ')
        .replace(/([a-z])([A-Z])/g, '$1 $2')
        .replace(/^\w|\s\w/g, (m) => m.toUpperCase())
  }
}

type State = {
  rules: DbRulesMap | null
  databases: string[]
  dbLabels: Record<string, string>
  selectedDb: string
  selectedCompareDbs: string[]
  raw: string
  formatted: string
  batchFormatted: Record<string, string>
  saved: SavedQuery[]
  loading: boolean
  error?: string
  academicRaw: Record<string, any> | null
}

type Actions = {
  init: () => Promise<void>
  refreshRules: () => Promise<void>
  setDb: (db: string) => void
  setRaw: (raw: string) => void
  formatNow: () => Promise<void>
  toggleCompareDb: (db: string) => void
  selectAllCompare: () => void
  clearCompare: () => void
  reloadSaved: () => Promise<void>
  saveCurrent: (name: string) => Promise<void>
  deleteSaved: (id: string) => Promise<void>
  loadSavedIntoEditor: (id: string) => void
}

// Simple store centralizing app state and Tauri IPC interactions
export const useQueryStore = create<State & Actions>((set, get) => ({
  rules: null,
  databases: [],
  dbLabels: {},
  selectedDb: 'pubmed',
  selectedCompareDbs: [],
  raw: '',
  formatted: '',
  batchFormatted: {},
  saved: [],
  loading: false,
  academicRaw: null,

  init: async () => {
    try {
      set({ loading: true, error: undefined })
      const rules = await ipc.readRules()
      const academicRaw = await ipc.readAcademicRulesRaw()
      const databases = Object.keys(rules)
      const selectedDb = databases[0] ?? 'pubmed'
      const dbLabels = Object.fromEntries(databases.map((k) => [k, toFriendlyDbLabel(k)]))
      const saved = await ipc.loadQueries()
      set({ rules, databases, dbLabels, selectedDb, saved, academicRaw })
      const raw = get().raw
      if (raw) await get().formatNow()
    } catch (e: any) {
      set({ error: String(e) })
    } finally {
      set({ loading: false })
    }
  },

  refreshRules: async () => {
    try {
      set({ loading: true, error: undefined })
      const prevSelected = get().selectedDb
      const rules = await ipc.readRules()
      const academicRaw = await ipc.readAcademicRulesRaw()
      const databases = Object.keys(rules)
      const dbLabels = Object.fromEntries(databases.map((k) => [k, toFriendlyDbLabel(k)]))
      const selectedDb = databases.includes(prevSelected) ? prevSelected : databases[0] ?? 'pubmed'
      // Drop compare selections that no longer exist
      const selectedCompareDbs = get().selectedCompareDbs.filter((d) => databases.includes(d))
      set({ rules, databases, dbLabels, selectedDb, academicRaw, selectedCompareDbs })
      if (get().raw.trim()) await get().formatNow()
    } catch (e: any) {
      set({ error: String(e) })
    } finally {
      set({ loading: false })
    }
  },

  setDb: (db) => {
    set({ selectedDb: db })
    const { raw } = get()
    if (raw && raw.trim()) {
      // Fire-and-forget re-format on DB change
      get().formatNow().catch(() => {})
    }
  },
  setRaw: (raw) => set({ raw }),

  formatNow: async () => {
    const { selectedDb, selectedCompareDbs, raw } = get()
    if (!raw.trim()) {
      set({ formatted: '', batchFormatted: {} })
      return
    }
    try {
      set({ loading: true, error: undefined })
      const formatted = await ipc.formatQuery(selectedDb, raw)
      // Batch format for compare DBs
      const uniqueCompare = Array.from(new Set(selectedCompareDbs.filter(Boolean)))
      const entries = await Promise.all(
        uniqueCompare.map(async (db) => {
          try {
            const out = await ipc.formatQuery(db, raw)
            return [db, out] as const
          } catch (err: any) {
            return [db, `(error: ${String(err)})`] as const
          }
        })
      )
      const batchFormatted = Object.fromEntries(entries)
      set({ formatted, batchFormatted })
    } catch (e: any) {
      set({ error: String(e) })
    } finally {
      set({ loading: false })
    }
  },

  toggleCompareDb: (db: string) => {
    const sel = new Set(get().selectedCompareDbs)
    if (sel.has(db)) sel.delete(db)
    else sel.add(db)
    set({ selectedCompareDbs: Array.from(sel) })
    const { raw } = get()
    if (raw && raw.trim()) get().formatNow().catch(() => {})
  },

  selectAllCompare: () => {
    const { databases, selectedDb } = get()
    const allOthers = databases.filter((d) => d !== selectedDb)
    set({ selectedCompareDbs: allOthers })
    const { raw } = get()
    if (raw && raw.trim()) get().formatNow().catch(() => {})
  },

  clearCompare: () => set({ selectedCompareDbs: [], batchFormatted: {} }),

  reloadSaved: async () => {
    const saved = await ipc.loadQueries()
    set({ saved })
  },

  saveCurrent: async (name: string) => {
    const { selectedDb, raw, saved } = get()
    const id = `q-${Date.now()}`
    const next: SavedQuery = { id, name, database: selectedDb, raw }
    const list = [next, ...saved]
    await ipc.saveQueries(list)
    set({ saved: list })
  },

  deleteSaved: async (id: string) => {
    const { saved } = get()
    const list = saved.filter((q) => q.id !== id)
    await ipc.saveQueries(list)
    set({ saved: list })
  },

  loadSavedIntoEditor: (id: string) => {
    const { saved } = get()
    const item = saved.find((q) => q.id === id)
    if (!item) return
    set({ selectedDb: item.database, raw: item.raw, formatted: '' })
  },
}))

// IPC wrappers for Tauri commands (v2)
// Keep all Tauri invoke calls in one place for easy refactoring/testing.
import { invoke } from '@tauri-apps/api/core'
import type { DbRulesMap, SavedQuery } from '../types'

export async function readRules(): Promise<DbRulesMap> {
  return await invoke('read_rules')
}

// Raw academic rules (as-authored) for Helper tab
export async function readAcademicRulesRaw(): Promise<Record<string, any>> {
  return await invoke('read_academic_rules_raw')
}

export async function loadQueries(): Promise<SavedQuery[]> {
  return await invoke('load_queries')
}

export async function saveQueries(queries: SavedQuery[]): Promise<void> {
  await invoke('save_queries', { req: { queries } })
}

export async function formatQuery(db: string, raw: string): Promise<string> {
  return await invoke('format_query', { db, raw })
}

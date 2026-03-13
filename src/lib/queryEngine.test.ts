import { describe, it, expect } from 'vitest'
import {
  formatQuery,
  parseQuery,
  autocloseParens,
  autocloseParensWithCount,
  appendFilters,
  formatFiltersForDb,
  getDbSyntaxHints,
  DATABASES,
  toFriendlyDbLabel,
} from './queryEngine'

describe('queryEngine', () => {
  describe('formatQuery', () => {
    it('returns empty result for empty input', () => {
      expect(formatQuery('pubmed', '')).toEqual({ formatted: '', autoclosedCount: 0 })
      expect(formatQuery('pubmed', '   ')).toEqual({ formatted: '', autoclosedCount: 0 })
    })

    it('formats a simple AND/OR query for PubMed', () => {
      const { formatted } = formatQuery('pubmed', '(heart OR cardiac) AND surgery')
      expect(formatted).toBe('(heart OR cardiac) AND surgery')
    })

    it('throws for unknown database', () => {
      expect(() => formatQuery('unknown', 'x AND y')).toThrow('Unknown database')
    })

    it('returns autoclosedCount when parens are auto-closed', () => {
      const result = formatQuery('pubmed', 'heart AND (lung OR kidney')
      expect(result.autoclosedCount).toBe(1)
      expect(result.formatted).toContain('kidney)')
    })
  })

  describe('parseQuery', () => {
    it('parses OR at top level', () => {
      const ast = parseQuery('a OR b OR c')
      expect(ast.kind).toBe('Or')
      if (ast.kind === 'Or') expect(ast.children).toHaveLength(3)
    })

    it('parses AND binding tighter than OR', () => {
      const ast = parseQuery('a AND b OR c')
      expect(ast.kind).toBe('Or')
      if (ast.kind === 'Or') {
        expect(ast.children[0].kind).toBe('And')
        expect(ast.children[1].kind).toBe('Term')
      }
    })

    it('parses infix NOT as AND NOT', () => {
      const ast = parseQuery('A NOT B')
      expect(ast.kind).toBe('And')
      if (ast.kind === 'And') {
        expect(ast.children).toHaveLength(2)
        expect(ast.children[1].kind).toBe('Not')
      }
    })
  })

  describe('autocloseParens', () => {
    it('returns input when parens are balanced', () => {
      expect(autocloseParens('(a)')).toBe('(a)')
      expect(autocloseParens('a AND b')).toBe('a AND b')
    })

    it('appends closing parens when needed', () => {
      expect(autocloseParens('(a')).toBe('(a)')
      expect(autocloseParens('((a')).toBe('((a))')
    })
  })

  describe('autocloseParensWithCount', () => {
    it('returns count of appended parens', () => {
      expect(autocloseParensWithCount('(a').count).toBe(1)
      expect(autocloseParensWithCount('((a').count).toBe(2)
      expect(autocloseParensWithCount('(a)').count).toBe(0)
    })
  })

  describe('DATABASES and toFriendlyDbLabel', () => {
    it('includes expected databases', () => {
      expect(DATABASES).toContain('pubmed')
      expect(DATABASES).toContain('scopus')
      expect(toFriendlyDbLabel('pubmed')).toBe('PubMed')
      expect(toFriendlyDbLabel('webofscience')).toBe('Web of Science')
    })
  })

  describe('Author and year filters', () => {
    it('appends author and year for PubMed', () => {
      const { formatted } = formatQuery('pubmed', 'cancer', {
        author: 'Smith J',
        yearFrom: 2020,
        yearTo: 2025,
      })
      expect(formatted).toContain('cancer')
      expect(formatted).toContain('smith j [au]')
      expect(formatted).toContain('2020:2025[dp]')
    })

    it('appendFilters combines query with filter segments', () => {
      const out = appendFilters('heart AND lung', { author: 'Jones', yearFrom: 2019, yearTo: 2024 }, 'pubmed')
      expect(out).toBe('heart AND lung AND jones [au] AND 2019:2024[dp]')
    })

    it('getDbSyntaxHints returns hints for selected db', () => {
      const h = getDbSyntaxHints('pubmed')
      expect(h.boolean).toContain('AND')
      expect(h.author).toContain('[au]')
      expect(h.year).toContain('[dp]')
    })
  })
})

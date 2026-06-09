// In-browser boolean query parser + formatter, ported from the Rust implementation.
// Focused on:
// - Operator precedence: NOT > AND > OR
// - Support for infix NOT (A NOT B == A AND NOT B)
// - Auto-closing unmatched '(' at the end of the input

export type AstNode =
  | { kind: 'Term'; value: string }
  | { kind: 'Phrase'; value: string }
  | { kind: 'Not'; child: AstNode }
  | { kind: 'And'; children: AstNode[] }
  | { kind: 'Or'; children: AstNode[] }

export type QueryWarning = {
  code: string
  message: string
  severity: 'info' | 'warning' | 'error'
}

export type DatabaseDomain = 'biomedical' | 'multidisciplinary' | 'computer-science' | 'engineering' | 'publisher'

export type SyntaxReliability = 'strict' | 'mostly-supported' | 'conservative-only'

export type DomainGroup = {
  domain: DatabaseDomain
  label: string
  databases: string[]
}

export type NotGroupReplacement = {
  patterns: string[]
  render: string
}

export type DbRules = {
  and: string
  or: string
  not: string
  notJoiner?: string
  phraseQuote: string
  spaceAroundParens: boolean
  fieldTag?: string
  fieldPrefix?: string
  fieldWrapper?: { prefix: string; suffix: string }
  notGroupReplacements?: NotGroupReplacement[]
  dbWarnings?: QueryWarning[]
  domain: DatabaseDomain
  syntaxReliability: SyntaxReliability
  defaultFieldMode: 'tag' | 'prefix' | 'none'
  defaultField?: string
  supportsBoolean: boolean
  supportsPhraseSearch: boolean
  supportsTruncation: boolean
  supportsProximity: boolean
}

const DB_RULES: Record<string, DbRules> = {
  pubmed: {
    and: 'AND',
    or: 'OR',
    not: 'NOT',
    phraseQuote: '"',
    spaceAroundParens: false,
    fieldTag: '[Title/Abstract]',
    notGroupReplacements: [
      {
        patterns: ['animal*', 'mice', 'mouse', 'rat', 'rats'],
        render: 'animals[MeSH Terms] NOT humans[MeSH Terms]',
      },
    ],
    domain: 'biomedical',
    syntaxReliability: 'strict',
    defaultFieldMode: 'tag',
    defaultField: 'Title/Abstract',
    supportsBoolean: true,
    supportsPhraseSearch: true,
    supportsTruncation: true,
    supportsProximity: false,
  },
  scopus: {
    and: 'AND',
    or: 'OR',
    not: 'NOT',
    notJoiner: 'AND NOT',
    phraseQuote: '"',
    spaceAroundParens: false,
    fieldWrapper: { prefix: 'TITLE-ABS-KEY(', suffix: ')' },
    domain: 'multidisciplinary',
    syntaxReliability: 'strict',
    defaultFieldMode: 'none',
    supportsBoolean: true,
    supportsPhraseSearch: true,
    supportsTruncation: true,
    supportsProximity: true,
  },
  sciencedirect: {
    and: 'AND',
    or: 'OR',
    not: 'NOT',
    phraseQuote: '"',
    spaceAroundParens: false,
    domain: 'multidisciplinary',
    syntaxReliability: 'mostly-supported',
    defaultFieldMode: 'none',
    supportsBoolean: true,
    supportsPhraseSearch: true,
    supportsTruncation: true,
    supportsProximity: true,
  },
  webofscience: {
    and: 'AND',
    or: 'OR',
    not: 'NOT',
    phraseQuote: '"',
    spaceAroundParens: false,
    fieldWrapper: { prefix: 'TS=(', suffix: ')' },
    domain: 'multidisciplinary',
    syntaxReliability: 'strict',
    defaultFieldMode: 'none',
    supportsBoolean: true,
    supportsPhraseSearch: true,
    supportsTruncation: true,
    supportsProximity: true,
  },
  embase: {
    and: 'AND',
    or: 'OR',
    not: 'NOT',
    phraseQuote: "'",
    spaceAroundParens: false,
    dbWarnings: [
      {
        code: 'embase-syntax-target',
        message: 'Embase syntax differs between Embase.com and Ovid Embase — review the output for your target platform',
        severity: 'info',
      },
    ],
    domain: 'biomedical',
    syntaxReliability: 'mostly-supported',
    defaultFieldMode: 'none',
    supportsBoolean: true,
    supportsPhraseSearch: true,
    supportsTruncation: true,
    supportsProximity: true,
  },
  cochrane: {
    and: 'AND',
    or: 'OR',
    not: 'NOT',
    phraseQuote: '"',
    spaceAroundParens: false,
    domain: 'biomedical',
    syntaxReliability: 'strict',
    defaultFieldMode: 'none',
    supportsBoolean: true,
    supportsPhraseSearch: true,
    supportsTruncation: true,
    supportsProximity: false,
  },
  ieeexplore: {
    and: 'AND',
    or: 'OR',
    not: 'NOT',
    phraseQuote: '"',
    spaceAroundParens: false,
    domain: 'computer-science',
    syntaxReliability: 'mostly-supported',
    defaultFieldMode: 'none',
    supportsBoolean: true,
    supportsPhraseSearch: true,
    supportsTruncation: true,
    supportsProximity: true,
  },
  acm: {
    and: 'AND',
    or: 'OR',
    not: 'NOT',
    phraseQuote: '"',
    spaceAroundParens: false,
    dbWarnings: [
      {
        code: 'conservative-output',
        message: 'ACM Digital Library output uses conservative Boolean formatting — advanced field syntax is not implemented',
        severity: 'info',
      },
    ],
    domain: 'computer-science',
    syntaxReliability: 'conservative-only',
    defaultFieldMode: 'none',
    supportsBoolean: true,
    supportsPhraseSearch: true,
    supportsTruncation: true,
    supportsProximity: false,
  },
  arxiv: {
    and: 'AND',
    or: 'OR',
    not: 'NOT',
    phraseQuote: '"',
    spaceAroundParens: false,
    fieldPrefix: 'all',
    dbWarnings: [
      {
        code: 'arxiv-prefix-syntax',
        message: 'arXiv uses all: field prefix syntax — review compatibility with arXiv advanced search',
        severity: 'info',
      },
    ],
    domain: 'computer-science',
    syntaxReliability: 'mostly-supported',
    defaultFieldMode: 'prefix',
    defaultField: 'all',
    supportsBoolean: true,
    supportsPhraseSearch: true,
    supportsTruncation: true,
    supportsProximity: false,
  },
  dblp: {
    and: 'AND',
    or: 'OR',
    not: 'NOT',
    phraseQuote: '"',
    spaceAroundParens: false,
    dbWarnings: [
      {
        code: 'dblp-metadata-only',
        message: 'DBLP is best for bibliographic metadata search (authors, venues, titles) — not designed for full Boolean systematic-review search',
        severity: 'info',
      },
    ],
    domain: 'computer-science',
    syntaxReliability: 'conservative-only',
    defaultFieldMode: 'none',
    supportsBoolean: true,
    supportsPhraseSearch: true,
    supportsTruncation: true,
    supportsProximity: false,
  },
  semanticscholar: {
    and: 'AND',
    or: 'OR',
    not: 'NOT',
    phraseQuote: '"',
    spaceAroundParens: false,
    dbWarnings: [
      {
        code: 'semantic-scholar-behavior',
        message: 'Semantic Scholar behavior may differ between web search (semanticscholar.org) and API search',
        severity: 'info',
      },
    ],
    domain: 'multidisciplinary',
    syntaxReliability: 'conservative-only',
    defaultFieldMode: 'none',
    supportsBoolean: true,
    supportsPhraseSearch: true,
    supportsTruncation: true,
    supportsProximity: false,
  },
  openalex: {
    and: 'AND',
    or: 'OR',
    not: 'NOT',
    phraseQuote: '"',
    spaceAroundParens: false,
    dbWarnings: [
      {
        code: 'openalex-conservative',
        message: 'OpenAlex is best handled through structured API filters for advanced use — this is a conservative keyword query',
        severity: 'info',
      },
    ],
    domain: 'multidisciplinary',
    syntaxReliability: 'conservative-only',
    defaultFieldMode: 'none',
    supportsBoolean: true,
    supportsPhraseSearch: true,
    supportsTruncation: true,
    supportsProximity: false,
  },
  googlescholar: {
    and: 'AND',
    or: 'OR',
    not: 'NOT',
    phraseQuote: '"',
    spaceAroundParens: false,
    dbWarnings: [
      {
        code: 'google-scholar-limited',
        message: 'Google Scholar has limited and inconsistent support for transparent advanced Boolean/wildcard syntax — verify results in the web interface',
        severity: 'info',
      },
    ],
    domain: 'multidisciplinary',
    syntaxReliability: 'conservative-only',
    defaultFieldMode: 'none',
    supportsBoolean: true,
    supportsPhraseSearch: true,
    supportsTruncation: false,
    supportsProximity: false,
  },
  usenix: {
    and: 'AND',
    or: 'OR',
    not: 'NOT',
    phraseQuote: '"',
    spaceAroundParens: false,
    dbWarnings: [
      {
        code: 'conservative-output',
        message: 'USENIX output uses conservative Boolean formatting — advanced field mapping is not implemented',
        severity: 'info',
      },
    ],
    domain: 'computer-science',
    syntaxReliability: 'conservative-only',
    defaultFieldMode: 'none',
    supportsBoolean: true,
    supportsPhraseSearch: true,
    supportsTruncation: true,
    supportsProximity: false,
  },
  springerlink: {
    and: 'AND',
    or: 'OR',
    not: 'NOT',
    phraseQuote: '"',
    spaceAroundParens: false,
    dbWarnings: [
      {
        code: 'conservative-output',
        message: 'SpringerLink uses conservative Boolean formatting — publisher-platform syntax can differ from standard databases',
        severity: 'info',
      },
    ],
    domain: 'computer-science',
    syntaxReliability: 'conservative-only',
    defaultFieldMode: 'none',
    supportsBoolean: true,
    supportsPhraseSearch: true,
    supportsTruncation: true,
    supportsProximity: false,
  },
}

export const DATABASES = Object.keys(DB_RULES)

export function getDomainGroups(): DomainGroup[] {
  return [
    { domain: 'biomedical', label: 'Biomedical', databases: ['pubmed', 'embase', 'cochrane'] },
    { domain: 'multidisciplinary', label: 'Multidisciplinary', databases: ['scopus', 'webofscience', 'sciencedirect', 'semanticscholar', 'openalex', 'googlescholar'] },
    { domain: 'computer-science', label: 'Engineering / Computer Science', databases: ['ieeexplore', 'acm', 'arxiv', 'dblp', 'usenix', 'springerlink'] },
  ]
}

export function toFriendlyDbLabel(key: string): string {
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
    case 'embase':
      return 'Embase'
    case 'cochrane':
      return 'Cochrane Library'
    case 'ieeexplore':
      return 'IEEE Xplore'
    case 'acm':
      return 'ACM Digital Library'
    case 'arxiv':
      return 'arXiv'
    case 'dblp':
      return 'DBLP'
    case 'semanticscholar':
      return 'Semantic Scholar'
    case 'openalex':
      return 'OpenAlex'
    case 'googlescholar':
      return 'Google Scholar'
    case 'usenix':
      return 'USENIX'
    case 'springerlink':
      return 'SpringerLink'
    default:
      return key
        .replace(/[-_]+/g, ' ')
        .replace(/([a-z])([A-Z])/g, '$1 $2')
        .replace(/^\w|\s\w/g, (m) => m.toUpperCase())
  }
}

export type FormatResult = { formatted: string; autoclosedCount: number; warnings: QueryWarning[] }

/** Optional author and year range; applied per-database syntax when appending to the query. */
export type QueryFilters = {
  author?: string
  yearFrom?: number
  yearTo?: number
}

/** Database-specific syntax hints for the UI. */
export type DbSyntaxHints = {
  boolean: string
  author: string
  year: string
}

const NEW_DB_SYNTAX_HINTS = {
  boolean: 'AND, OR, NOT (capitalized). Use "quotes" for phrases. Group with ( ). Use * for truncation.',
  author: 'Not directly supported in simplified output — use the advanced search interface for author filtering.',
  year: 'Not directly supported in simplified output — use the advanced search interface for year filtering.',
}

const DB_HINTS: Record<string, DbSyntaxHints> = {
  pubmed: {
    boolean: 'AND, OR, NOT (capitalized). Use "quotes" for phrases. Group with ( ).',
    author: 'Last name + initials, e.g. Smith J → appended as … AND smith j [au]',
    year: 'Publication date range → … AND 2020:2025[dp] (optional month/day: 2020/01/01:2025/12/31[dp])',
  },
  scopus: {
    boolean: 'AND, OR, AND NOT. Use "quotes" for phrases. Group with ( ).',
    author: 'Author name → … AND AUTHOR(name) (Scopus author field).',
    year: 'Publication year → … AND PUBYEAR AFT yearFrom AND PUBYEAR BEF yearTo (e.g. AFT 2019 BEF 2026 for 2020–2025).',
  },
  sciencedirect: {
    boolean: 'AND, OR, NOT. Use "quotes" for phrases. Group with ( ).',
    author: 'Author → often applied via advanced form; we append author(phrase) where supported.',
    year: 'Year range → apply via date filter in ScienceDirect advanced search if needed.',
  },
  webofscience: {
    boolean: 'AND, OR, NOT. Use "quotes" for phrases. Group with ( ).',
    author: 'Author → … AND AU=Smith J (surname and initial).',
    year: 'Publication year range → … AND PY=2020-2025.',
  },
  embase: {
    boolean: 'AND, OR, NOT (capitalized). Use \'single quotes\' for phrases. Group with ( ). Use * for truncation, ? for single character.',
    author: 'Author → … AND smith.j:au (lastname.firstinitial).',
    year: 'Publication year range → … AND 2020:2025:yr.',
  },
  cochrane: {
    boolean: 'AND, OR, NOT. Use "quotes" for phrases. Group with ( ).',
    author: 'Author → … AND AU "Smith J" (surname and initial in quotes).',
    year: 'Publication year range → … AND (Year from 2020 to 2025).',
  },
  ieeexplore: {
    boolean: 'AND, OR, NOT. Use "quotes" for phrases. Group with ( ). Use * for truncation.',
    author: 'Author → … AND ("Smith J":au) (surname and initial in quotes).',
    year: 'Publication year range → … AND Year:2020-2025.',
  },
  acm: NEW_DB_SYNTAX_HINTS,
  arxiv: {
    boolean: 'AND, OR, NOT. Use "quotes" for phrases. Group with ( ). Use * for truncation. Terms are prefixed with all: for default field search.',
    author: 'Not directly supported — arXiv search does not expose standard author field syntax.',
    year: 'Not directly supported — arXiv search does not expose standard year field syntax.',
  },
  dblp: NEW_DB_SYNTAX_HINTS,
  semanticscholar: NEW_DB_SYNTAX_HINTS,
  openalex: NEW_DB_SYNTAX_HINTS,
  googlescholar: NEW_DB_SYNTAX_HINTS,
  usenix: NEW_DB_SYNTAX_HINTS,
  springerlink: NEW_DB_SYNTAX_HINTS,
}

export function getDbSyntaxHints(db: string): DbSyntaxHints {
  const hints = DB_HINTS[db] ?? DB_HINTS.pubmed
  return { ...hints }
}

/** Format author and year filters for a given database; returns segments to AND with the main query. */
export function formatFiltersForDb(filters: QueryFilters, db: string): string[] {
  const parts: string[] = []
  const and = (DB_RULES[db] ?? DB_RULES.pubmed).and

  if (filters.author?.trim()) {
    const name = filters.author.trim().toLowerCase().replace(/\s+/g, ' ')
    switch (db) {
      case 'pubmed':
        parts.push(`${name} [au]`)
        break
      case 'scopus':
        parts.push(`AUTHOR(${name})`)
        break
      case 'webofscience':
        parts.push(`AU=${filters.author.trim()}`)
        break
      case 'sciencedirect':
        parts.push(`author("${name}")`)
        break
      case 'embase':
        parts.push(`${name.replace(/\s+/g, '.')}:au`)
        break
      case 'cochrane':
        parts.push(`AU "${name}"`)
        break
      case 'ieeexplore':
        parts.push(`("${name}":au)`)
        break
      case 'acm':
      case 'arxiv':
      case 'dblp':
      case 'semanticscholar':
      case 'openalex':
      case 'googlescholar':
      case 'usenix':
      case 'springerlink':
        parts.push(name)
        break
      default:
        parts.push(`${name} [au]`)
    }
  }

  const from = filters.yearFrom
  const to = filters.yearTo
  if (from != null && to != null && from <= to) {
    switch (db) {
      case 'pubmed':
        parts.push(`${from}:${to}[dp]`)
        break
      case 'scopus':
        parts.push(`PUBYEAR AFT ${from - 1} ${and} PUBYEAR BEF ${to + 1}`)
        break
      case 'webofscience':
        parts.push(`PY=${from}-${to}`)
        break
      case 'sciencedirect':
        parts.push(`year(${from}-${to})`)
        break
      case 'embase':
        parts.push(`${from}:${to}:yr`)
        break
      case 'cochrane':
        parts.push(`(Year from ${from} to ${to})`)
        break
      case 'ieeexplore':
        parts.push(`Year:${from}-${to}`)
        break
      case 'acm':
      case 'arxiv':
      case 'dblp':
      case 'semanticscholar':
      case 'openalex':
      case 'googlescholar':
      case 'usenix':
      case 'springerlink':
        parts.push(`${from}-${to}`)
        break
      default:
        parts.push(`${from}:${to}[dp]`)
    }
  } else if (from != null || to != null) {
    const y = from ?? to ?? 0
    switch (db) {
      case 'pubmed':
        parts.push(`${y}[dp]`)
        break
      case 'scopus':
        parts.push(`PUBYEAR IS ${y}`)
        break
      case 'webofscience':
        parts.push(`PY=${y}`)
        break
      case 'sciencedirect':
        parts.push(`year(${y})`)
        break
      case 'embase':
        parts.push(`${y}:yr`)
        break
      case 'cochrane':
        parts.push(`(Year ${y})`)
        break
      case 'ieeexplore':
        parts.push(`Year:${y}`)
        break
      case 'acm':
      case 'arxiv':
      case 'dblp':
      case 'semanticscholar':
      case 'openalex':
      case 'googlescholar':
      case 'usenix':
      case 'springerlink':
        parts.push(`${y}`)
        break
      default:
        parts.push(`${y}[dp]`)
    }
  }

  return parts
}

/** Combine formatted boolean query with optional author/year filters using database AND. */
export function appendFilters(formattedQuery: string, filters: QueryFilters, db: string): string {
  const segments = formatFiltersForDb(filters, db)
  if (segments.length === 0) return formattedQuery
  const rules = DB_RULES[db]
  if (!rules) return formattedQuery
  const and = rules.and
  const combined = [formattedQuery, ...segments].filter(Boolean).join(` ${and} `)
  return combined
}

// Public entry: takes a raw input string and target database key; optional filters for author/year.
const DB_WILDCARDS: Record<string, string> = {
  pubmed: '*?$#',
  scopus: '*?$',
  sciencedirect: '*?',
  webofscience: '*?$',
  embase: '*?',
  cochrane: '*',
  ieeexplore: '*',
  acm: '*',
  arxiv: '*',
  dblp: '*',
  semanticscholar: '*',
  openalex: '*',
  googlescholar: '*',
  usenix: '*',
  springerlink: '*',
}

function detectWarnings(raw: string, db: string): QueryWarning[] {
  const warnings: QueryWarning[] = []
  if (/\w\s+[*?$#]/.test(raw)) {
    warnings.push({
      code: 'wildcard-stem-space',
      message: 'Wildcard separated from stem by space — remove the space',
      severity: 'warning',
    })
  }
  const wildcardInQuote = raw.match(/["'][^"']*[*?$#][^"']*["']/)
  if (wildcardInQuote) {
    warnings.push({
      code: 'wildcard-in-phrase',
      message: 'Wildcard inside quoted phrase — wildcards in phrases may not work as expected',
      severity: 'warning',
    })
  }
  const unquoted = raw.replace(/["'][^"']*["']/g, ' ')
  if (unquoted.match(/\w+(?:\s+\w+)+\s*[*?$#]/)) {
    warnings.push({
      code: 'multi-word-unquoted-wildcard',
      message: 'Multi-word unquoted term contains wildcard — ambiguous parsing, review output for correctness',
      severity: 'warning',
    })
  }

  const supported = DB_WILDCARDS[db] ?? '*'
  const unsupported = raw.match(/[*?$#]/g)
  if (unsupported) {
    const used = new Set(unsupported)
    for (const ch of used) {
      if (!supported.includes(ch)) {
        warnings.push({
          code: 'unsupported-wildcard',
          message: `Wildcard character "${ch}" is not supported by ${toFriendlyDbLabel(db)}`,
          severity: 'warning',
        })
      }
    }
  }
  return warnings
}

export function formatQuery(db: string, raw: string, filters?: QueryFilters): FormatResult {
  const trimmed = raw.trim()
  if (!trimmed && !filters?.author?.trim() && filters?.yearFrom == null && filters?.yearTo == null) {
    return { formatted: '', autoclosedCount: 0, warnings: [] }
  }

  const rules = DB_RULES[db]
  if (!rules) {
    throw new Error(`Unknown database: ${db}`)
  }

  const warnings: QueryWarning[] = []
  let formatted: string
  let autoclosedCount = 0

  if (trimmed) {
    const { fixed, count } = autocloseParensWithCount(trimmed)
    autoclosedCount = count
    if (count > 0) {
      warnings.push({
        code: 'autoclosed-parens',
        message: `${count} unmatched opening parenthesis${count === 1 ? '' : 's'} auto-closed at the end.`,
        severity: 'info',
      })
    }

    const detect = detectWarnings(trimmed, db)
    warnings.push(...detect)

    if (rules.dbWarnings) {
      warnings.push(...rules.dbWarnings)
    }

    const ast = parseQuery(fixed)
    formatted = formatAstForDb(ast, rules)

    if (rules.notGroupReplacements && hedgedNotGroup(ast, rules.notGroupReplacements)) {
      warnings.push({
        code: 'hedge-replaced',
        message: 'PubMed animal-exclusion hedge recognized and automatically replaced with MeSH terms',
        severity: 'info',
      })
    }

    if (rules.fieldWrapper) {
      const { prefix, suffix } = rules.fieldWrapper
      formatted = `${prefix}${formatted}${suffix}`
    }
  } else {
    formatted = ''
  }

  if (filters && (filters.author?.trim() || filters.yearFrom != null || filters.yearTo != null)) {
    formatted = appendFilters(formatted, filters, db)
  }

  return { formatted, autoclosedCount, warnings }
}

// ------- Parser -------

const TokKind = {
  LParen: 0,
  RParen: 1,
  And: 2,
  Or: 3,
  Not: 4,
  Term: 5,
  Phrase: 6,
} as const

type Token =
  | { kind: typeof TokKind.LParen }
  | { kind: typeof TokKind.RParen }
  | { kind: typeof TokKind.And }
  | { kind: typeof TokKind.Or }
  | { kind: typeof TokKind.Not }
  | { kind: typeof TokKind.Term; value: string }
  | { kind: typeof TokKind.Phrase; value: string }

export function autocloseParens(input: string): string {
  return autocloseParensWithCount(input).fixed
}

/** Returns fixed string and number of closing parens that were auto-appended. */
export function autocloseParensWithCount(input: string): { fixed: string; count: number } {
  const chars = Array.from(input)
  let i = 0
  let openCount = 0

  while (i < chars.length) {
    const c = chars[i]
    if (c === '"' || c === "'") {
      const quote = c
      i += 1
      while (i < chars.length && chars[i] !== quote) {
        i += 1
      }
    } else if (c === '(') {
      openCount += 1
    } else if (c === ')') {
      if (openCount > 0) openCount -= 1
    }
    i += 1
  }

  const count = openCount > 0 ? openCount : 0
  const fixed = count > 0 ? input + ')'.repeat(count) : input
  return { fixed, count }
}

function tokenize(input: string): Token[] {
  const tokens: Token[] = []
  const chars = Array.from(input)
  let i = 0

  while (i < chars.length) {
    const c = chars[i]
    switch (c) {
      case ' ':
      case '\t':
      case '\n':
      case '\r':
        i += 1
        break
      case '(':
        tokens.push({ kind: TokKind.LParen })
        i += 1
        break
      case ')':
        tokens.push({ kind: TokKind.RParen })
        i += 1
        break
      case '"':
      case "'": {
        const quote = c
        i += 1
        const start = i
        while (i < chars.length && chars[i] !== quote) {
          i += 1
        }
        if (i >= chars.length) {
          throw new Error('Unterminated quoted phrase')
        }
        const term = chars.slice(start, i).join('')
        tokens.push({ kind: TokKind.Phrase, value: term })
        i += 1
        break
      }
      default: {
        const start = i
        while (i < chars.length) {
          const ch = chars[i]
          if (/[A-Za-z0-9]/.test(ch) || ch === '_' || ch === '-' || ch === ':' || ch === '/' || ch === '.' || ch === '*' || ch === '?' || ch === '$' || ch === '#') {
            i += 1
          } else {
            break
          }
        }
        if (start === i) {
          tokens.push({ kind: TokKind.Term, value: chars[i].toString() })
          i += 1
          break
        }
        const raw = chars.slice(start, i).join('')
        const upper = raw.toUpperCase()
        if (upper === 'AND') tokens.push({ kind: TokKind.And })
        else if (upper === 'OR') tokens.push({ kind: TokKind.Or })
        else if (upper === 'NOT') tokens.push({ kind: TokKind.Not })
        else tokens.push({ kind: TokKind.Term, value: raw })
      }
    }
  }

  return tokens
}

class Parser {
  private tokens: Token[]
  private pos = 0

  constructor(tokens: Token[]) {
    this.tokens = tokens
  }

  private peek(): Token | undefined {
    return this.tokens[this.pos]
  }

  private next(): Token | undefined {
    const t = this.tokens[this.pos]
    if (t) this.pos += 1
    return t
  }

  parse(): AstNode {
    const ast = this.parseOr()
    if (this.peek()) {
      throw new Error('Unexpected token at end of input')
    }
    return ast
  }

  private parseOr(): AstNode {
    const terms: AstNode[] = [this.parseAnd()]
    while (this.peek()?.kind === TokKind.Or) {
      this.next()
      terms.push(this.parseAnd())
    }
    return terms.length === 1 ? terms[0] : { kind: 'Or', children: terms }
  }

  private parseAnd(): AstNode {
    const terms: AstNode[] = [this.parseUnary()]
    // Support both explicit AND and infix NOT
    // "A NOT B" -> And([A, Not(B)])
    while (true) {
      const next = this.peek()
      if (next?.kind === TokKind.And) {
        this.next()
        terms.push(this.parseUnary())
      } else if (next?.kind === TokKind.Not) {
        this.next()
        const rhs = this.parseUnary()
        terms.push({ kind: 'Not', child: rhs })
      } else {
        break
      }
    }
    return terms.length === 1 ? terms[0] : { kind: 'And', children: terms }
  }

  private parseUnary(): AstNode {
    let notCount = 0
    while (this.peek()?.kind === TokKind.Not) {
      this.next()
      notCount += 1
    }
    let node = this.parsePrimary()
    for (let i = 0; i < notCount; i += 1) {
      node = { kind: 'Not', child: node }
    }
    return node
  }

  private parsePrimary(): AstNode {
    const tok = this.peek()
    if (!tok) throw new Error('Unexpected end of input')

    if (tok.kind === TokKind.LParen) {
      this.next()
      const expr = this.parseOr()
      const next = this.next()
      if (!next || next.kind !== TokKind.RParen) {
        throw new Error("Expected ')'")
      }
      return expr
    }

    if (tok.kind === TokKind.Phrase) {
      const value = (this.next() as Extract<Token, { kind: typeof TokKind.Phrase }>).value
      return { kind: 'Phrase', value }
    }

    if (tok.kind === TokKind.Term) {
      const first = (this.next() as Extract<Token, { kind: typeof TokKind.Term }>).value
      let acc = first
      while (this.peek()?.kind === TokKind.Term) {
        const nextTerm = (this.next() as Extract<Token, { kind: typeof TokKind.Term }>).value
        if (/^[*?$#]+$/.test(nextTerm)) {
          acc += nextTerm
        } else {
          acc += ' ' + nextTerm
        }
      }
      return { kind: 'Term', value: acc }
    }

    throw new Error('Unexpected token while parsing primary')
  }
}

export function parseQuery(input: string): AstNode {
  const tokens = tokenize(input)
  const parser = new Parser(tokens)
  return parser.parse()
}

// ------- Formatter -------

const Prec = {
  Lowest: 0,
  Or: 1,
  And: 2,
  Not: 3,
  Atom: 4,
} as const
type Prec = (typeof Prec)[keyof typeof Prec]

function maybeParen(s: string, wrap: boolean, rules: DbRules): string {
  if (!wrap) return s
  if (rules.spaceAroundParens) {
    return `( ${s} )`
  }
  return `(${s})`
}

function formatWithPrec(ast: AstNode, rules: DbRules, parentPrec: Prec): string {
  switch (ast.kind) {
    case 'Term':
      return formatTerm(ast.value, rules)
    case 'Phrase':
      return formatPhrase(ast.value, rules)
    case 'Not': {
      const innerStr = formatWithPrec(ast.child, rules, Prec.Not)
      if (rules.notGroupReplacements && ast.child.kind === 'Or') {
        const childTerms: string[] = []
        for (const c of ast.child.children) {
          if (c.kind === 'Term') childTerms.push(c.value)
        }
        if (childTerms.length === ast.child.children.length) {
          for (const repl of rules.notGroupReplacements) {
            if (arraysEqualUnordered(childTerms, repl.patterns)) {
              return `(${repl.render})`
            }
          }
        }
      }
      return innerStr
    }
    case 'And': {
      const parts: string[] = [formatWithPrec(ast.children[0], rules, Prec.And)]
      for (let i = 1; i < ast.children.length; i++) {
        const child = ast.children[i]
        const sep = child.kind === 'Not'
          ? ` ${rules.notJoiner ?? rules.not} `
          : ` ${rules.and} `
        parts.push(sep + formatWithPrec(child, rules, Prec.And))
      }
      const joined = parts.join('')
      const needs = parentPrec > Prec.And
      return maybeParen(joined, needs, rules)
    }
    case 'Or': {
      const parts = ast.children.map((n) => formatWithPrec(n, rules, Prec.Or))
      const joined = parts.join(` ${rules.or} `)
      const needs = parentPrec > Prec.Or
      return maybeParen(joined, needs, rules)
    }
  }
}

function arraysEqualUnordered(a: string[], b: string[]): boolean {
  if (a.length !== b.length) return false
  const sortedA = [...a].sort()
  const sortedB = [...b].sort()
  return sortedA.every((val, idx) => val === sortedB[idx])
}

function hedgedNotGroup(ast: AstNode, replacements: NotGroupReplacement[]): boolean {
  const candidates: Extract<AstNode, { kind: 'Not' }>[] = []
  if (ast.kind === 'Not') {
    candidates.push(ast)
  } else if (ast.kind === 'And') {
    for (const child of ast.children) {
      if (child.kind === 'Not') candidates.push(child)
    }
  }
  return candidates.some((notNode) => {
    const child = notNode.child
    if (child.kind !== 'Or') return false
    const childTerms: string[] = []
    for (const c of child.children) {
      if (c.kind === 'Term') childTerms.push(c.value)
    }
    if (childTerms.length !== child.children.length) return false
    return replacements.some((repl) => arraysEqualUnordered(childTerms, repl.patterns))
  })
}

function formatTerm(t: string, rules: DbRules): string {
  const prefix = rules.fieldPrefix ? `${rules.fieldPrefix}:` : ''
  const tag = rules.fieldTag ?? ''
  if (/\s/.test(t)) {
    if (rules.fieldPrefix) {
      // Prefix mode: always quote multi-word terms for unambiguous field binding
      const q = rules.phraseQuote
      return `${prefix}${q}${t}${q}${tag}`
    }
    const hasWildcard = /[*?$#]/.test(t)
    if (hasWildcard) return `${prefix}${t}${tag}`
    const q = rules.phraseQuote
    return `${prefix}${q}${t}${q}${tag}`
  }
  return `${prefix}${t}${tag}`
}

function formatPhrase(value: string, rules: DbRules): string {
  const prefix = rules.fieldPrefix ? `${rules.fieldPrefix}:` : ''
  const tag = rules.fieldTag ?? ''
  const q = rules.phraseQuote
  return `${prefix}${q}${value}${q}${tag}`
}

export function formatAstForDb(ast: AstNode, rules: DbRules): string {
  const result = formatWithPrec(ast, rules, Prec.Lowest)
  if (ast.kind === 'Not') return `${rules.not} ${result}`
  return result
}

// ------- Syntax highlighting -------

export type HighlightToken =
  | { kind: 'operator'; value: string }
  | { kind: 'paren'; value: string }
  | { kind: 'term'; value: string }
  | { kind: 'phrase'; value: string }
  | { kind: 'filter'; value: string }
  | { kind: 'number'; value: string }
  | { kind: 'space'; value: string }

const SENTINEL = '\u0000'

export function tokenizeHighlight(formatted: string): HighlightToken[] {
  if (!formatted) return []

  const quotes: string[] = []
  let idx = 0
  const noQuotes = formatted.replace(/"[^"]*"|'[^']*'/g, (m) => {
    quotes.push(m)
    return `${SENTINEL}${idx++}${SENTINEL}`
  })
  const spaced = noQuotes.replace(/([()])/g, ' $1 ')
  const rawParts = spaced.split(' ')
  const tokens: HighlightToken[] = []
  let first = true

  for (const part of rawParts) {
    if (!part) continue

    if (!first) tokens.push({ kind: 'space', value: ' ' })
    first = false

    const phraseRe = new RegExp(`^(.*?)${SENTINEL}(\\d+)${SENTINEL}(.*)$`)
    const phraseMatch = part.match(phraseRe)
    if (phraseMatch) {
      const before = phraseMatch[1]
      const i = Number(phraseMatch[2])
      const after = phraseMatch[3]
      if (before) {
        if (/^[[\]():=]/.test(before) || /^[\w./-]+[=:]/.test(before) || /^\d{4}:\d{4}/.test(before)) {
          tokens.push({ kind: 'filter', value: before })
        } else {
          tokens.push({ kind: 'term', value: before })
        }
      }
      tokens.push({ kind: 'phrase', value: quotes[i] })
      if (after) {
        tokens.push({ kind: 'term', value: after })
      }
      continue
    }

    if (part === 'AND' || part === 'OR' || part === 'NOT') {
      tokens.push({ kind: 'operator', value: part })
    } else if (part === '(' || part === ')') {
      tokens.push({ kind: 'paren', value: part })
    } else if (/^\d{4}$/.test(part)) {
      tokens.push({ kind: 'number', value: part })
    } else if (/^[[\]():=]/.test(part) || /^[\w./-]+[=:]/.test(part) || /^\d{4}:\d{4}/.test(part)) {
      tokens.push({ kind: 'filter', value: part })
    } else if (/^(?:PUBYEAR|AUTHOR|AU|PY|Year|year|aft|bef|IS)$/i.test(part)) {
      tokens.push({ kind: 'filter', value: part })
    } else {
      tokens.push({ kind: 'term', value: part })
    }
  }

  return tokens
}


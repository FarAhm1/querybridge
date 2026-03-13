// In-browser boolean query parser + formatter, ported from the Rust implementation.
// Focused on:
// - Operator precedence: NOT > AND > OR
// - Support for infix NOT (A NOT B == A AND NOT B)
// - Auto-closing unmatched '(' at the end of the input

export type AstNode =
  | { kind: 'Term'; value: string }
  | { kind: 'Not'; child: AstNode }
  | { kind: 'And'; children: AstNode[] }
  | { kind: 'Or'; children: AstNode[] }

export type DbRules = {
  and: string
  or: string
  not: string
  phraseQuote: string
  spaceAroundParens: boolean
}

const DB_RULES: Record<string, DbRules> = {
  pubmed: {
    and: 'AND',
    or: 'OR',
    not: 'NOT',
    phraseQuote: '"',
    spaceAroundParens: false,
  },
  scopus: {
    and: 'AND',
    or: 'OR',
    not: 'AND NOT',
    phraseQuote: '"',
    spaceAroundParens: false,
  },
  sciencedirect: {
    and: 'AND',
    or: 'OR',
    not: 'NOT',
    phraseQuote: '"',
    spaceAroundParens: false,
  },
  webofscience: {
    and: 'AND',
    or: 'OR',
    not: 'NOT',
    phraseQuote: '"',
    spaceAroundParens: false,
  },
}

export const DATABASES = Object.keys(DB_RULES)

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
    default:
      return key
        .replace(/[-_]+/g, ' ')
        .replace(/([a-z])([A-Z])/g, '$1 $2')
        .replace(/^\w|\s\w/g, (m) => m.toUpperCase())
  }
}

export type FormatResult = { formatted: string; autoclosedCount: number }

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
export function formatQuery(db: string, raw: string, filters?: QueryFilters): FormatResult {
  const trimmed = raw.trim()
  if (!trimmed && !filters?.author?.trim() && filters?.yearFrom == null && filters?.yearTo == null) {
    return { formatted: '', autoclosedCount: 0 }
  }

  const rules = DB_RULES[db]
  if (!rules) {
    throw new Error(`Unknown database: ${db}`)
  }

  let formatted: string
  let autoclosedCount = 0

  if (trimmed) {
    const { fixed, count } = autocloseParensWithCount(trimmed)
    autoclosedCount = count
    const ast = parseQuery(fixed)
    formatted = formatAstForDb(ast, rules)
  } else {
    formatted = ''
  }

  if (filters && (filters.author?.trim() || filters.yearFrom != null || filters.yearTo != null)) {
    formatted = appendFilters(formatted, filters, db)
  }

  return { formatted, autoclosedCount }
}

// ------- Parser -------

enum TokKind {
  LParen,
  RParen,
  And,
  Or,
  Not,
  Term,
}

type Token =
  | { kind: TokKind.LParen }
  | { kind: TokKind.RParen }
  | { kind: TokKind.And }
  | { kind: TokKind.Or }
  | { kind: TokKind.Not }
  | { kind: TokKind.Term; value: string }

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
        tokens.push({ kind: TokKind.Term, value: term })
        i += 1
        break
      }
      default: {
        const start = i
        while (i < chars.length) {
          const ch = chars[i]
          if (/[A-Za-z0-9]/.test(ch) || ch === '_' || ch === '-' || ch === ':' || ch === '/' || ch === '.') {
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

    if (tok.kind === TokKind.Term) {
      const first = (this.next() as Extract<Token, { kind: TokKind.Term }>).value
      let acc = first
      while (this.peek()?.kind === TokKind.Term) {
        const nextTerm = (this.next() as Extract<Token, { kind: TokKind.Term }>).value
        acc += ' ' + nextTerm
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

enum Prec {
  Lowest,
  Or,
  And,
  Not,
  Atom,
}

function nodePrec(ast: AstNode): Prec {
  switch (ast.kind) {
    case 'Or':
      return Prec.Or
    case 'And':
      return Prec.And
    case 'Not':
      return Prec.Not
    case 'Term':
      return Prec.Atom
  }
}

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
    case 'Not': {
      const innerStr = formatWithPrec(ast.child, rules, Prec.Not)
      const needs = nodePrec(ast.child) < Prec.Not
      const body = maybeParen(innerStr, needs, rules)
      const notToken = rules.not
      // For rules like "AND NOT" we keep a space before the phrase.
      return `${notToken} ${body}`.replace(/\s+/g, ' ').trim().replace(/^AND NOT/, 'AND NOT') // keep AND NOT as is
    }
    case 'And': {
      // Child formatWithPrec(_, _, Prec.And) already adds parens when needed; avoid double-wrapping
      const parts = ast.children.map((n) => formatWithPrec(n, rules, Prec.And))
      const joined = parts.join(` ${rules.and} `)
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

function formatTerm(t: string, rules: DbRules): string {
  if (/\s/.test(t)) {
    const q = rules.phraseQuote
    return `${q}${t}${q}`
  }
  return t
}

export function formatAstForDb(ast: AstNode, rules: DbRules): string {
  return formatWithPrec(ast, rules, Prec.Lowest)
}


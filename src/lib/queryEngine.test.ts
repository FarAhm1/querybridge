import { describe, it, expect } from 'vitest'
import {
  formatQuery,
  parseQuery,
  autocloseParens,
  autocloseParensWithCount,
  appendFilters,
  getDbSyntaxHints,
  getDomainGroups,
  tokenizeHighlight,
  DATABASES,
  toFriendlyDbLabel,
} from './queryEngine'

describe('queryEngine', () => {
  describe('formatQuery', () => {
    it('returns empty result for empty input', () => {
      expect(formatQuery('pubmed', '')).toEqual({ formatted: '', autoclosedCount: 0, warnings: [] })
      expect(formatQuery('pubmed', '   ')).toEqual({ formatted: '', autoclosedCount: 0, warnings: [] })
    })

    it('formats a simple AND/OR query for PubMed', () => {
      const { formatted } = formatQuery('pubmed', '(heart OR cardiac) AND surgery')
      expect(formatted).toBe('(heart[Title/Abstract] OR cardiac[Title/Abstract]) AND surgery[Title/Abstract]')
    })

    it('throws for unknown database', () => {
      expect(() => formatQuery('unknown', 'x AND y')).toThrow('Unknown database')
    })

    it('returns autoclosedCount when parens are auto-closed', () => {
      const result = formatQuery('pubmed', 'heart AND (lung OR kidney')
      expect(result.autoclosedCount).toBe(1)
      expect(result.formatted).toContain('kidney[Title/Abstract])')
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
    it('includes all 15 databases', () => {
      const expected = ['pubmed', 'scopus', 'sciencedirect', 'webofscience', 'embase', 'cochrane', 'ieeexplore', 'acm', 'arxiv', 'dblp', 'semanticscholar', 'openalex', 'googlescholar', 'usenix', 'springerlink']
      for (const db of expected) {
        expect(DATABASES).toContain(db)
      }
    })

    it('returns friendly labels for all databases', () => {
      expect(toFriendlyDbLabel('pubmed')).toBe('PubMed')
      expect(toFriendlyDbLabel('webofscience')).toBe('Web of Science')
      expect(toFriendlyDbLabel('acm')).toBe('ACM Digital Library')
      expect(toFriendlyDbLabel('arxiv')).toBe('arXiv')
      expect(toFriendlyDbLabel('dblp')).toBe('DBLP')
      expect(toFriendlyDbLabel('semanticscholar')).toBe('Semantic Scholar')
      expect(toFriendlyDbLabel('openalex')).toBe('OpenAlex')
      expect(toFriendlyDbLabel('googlescholar')).toBe('Google Scholar')
      expect(toFriendlyDbLabel('usenix')).toBe('USENIX')
      expect(toFriendlyDbLabel('springerlink')).toBe('SpringerLink')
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

  describe('New databases', () => {
    it('includes Embase, Cochrane, IEEE Xplore in DATABASES', () => {
      expect(DATABASES).toContain('embase')
      expect(DATABASES).toContain('cochrane')
      expect(DATABASES).toContain('ieeexplore')
    })

    it('formats Embase with single-quoted phrases', () => {
      const { formatted } = formatQuery('embase', '"heart failure"')
      expect(formatted).toBe("'heart failure'")
    })

    it('appends Embase author and year filters', () => {
      const { formatted } = formatQuery('embase', 'cancer', {
        author: 'Smith J',
        yearFrom: 2020,
        yearTo: 2025,
      })
      expect(formatted).toContain('cancer')
      expect(formatted).toContain('smith.j:au')
      expect(formatted).toContain('2020:2025:yr')
    })

    it('appends Cochrane author and year filters', () => {
      const { formatted } = formatQuery('cochrane', 'asthma', {
        author: 'Jones M',
        yearFrom: 2019,
        yearTo: 2024,
      })
      expect(formatted).toContain('asthma')
      expect(formatted).toContain('AU "jones m"')
      expect(formatted).toContain('(Year from 2019 to 2024)')
    })

    it('appends IEEE Xplore author and year filters', () => {
      const { formatted } = formatQuery('ieeexplore', 'machine learning', {
        author: 'Kim C',
        yearFrom: 2021,
        yearTo: 2024,
      })
      expect(formatted).toContain('machine learning')
      expect(formatted).toContain('("kim c":au)')
      expect(formatted).toContain('Year:2021-2024')
    })
  })

  describe('Wildcard preservation', () => {
    const wildcardTerms = ['neoplasm*', 'tumor*', 'diagnos*', 'screen*', 'predict*', 'adult*', 'patient*', 'animal*']

    for (const term of wildcardTerms) {
      it(`preserves "${term}" without quoting or space insertion`, () => {
        const { formatted } = formatQuery('scopus', term)
        expect(formatted).toBe(`TITLE-ABS-KEY(${term})`)
        expect(formatted).not.toContain('"')
        expect(formatted).not.toContain(' *')
      })
    }

    it('preserves wildcard terms in OR chain', () => {
      const { formatted } = formatQuery('scopus', 'cancer OR neoplasm* OR tumor*')
      expect(formatted).not.toContain('"')
      expect(formatted).toContain('neoplasm*')
      expect(formatted).toContain('tumor*')
    })

    it('preserves wildcard with ? and $ chars', () => {
      const { formatted } = formatQuery('scopus', 'wom?n OR analy$e')
      expect(formatted).toContain('wom?n')
      expect(formatted).toContain('analy$e')
      expect(formatted).not.toContain('"')
    })

    it('never outputs quoted wildcard form like "tumor *"', () => {
      const { formatted } = formatQuery('scopus', 'neoplasm* OR tumor* OR diagnos*')
      expect(formatted).not.toMatch(/"\w+ \*"/)
      expect(formatted).not.toMatch(/"\w+ \?"/)
    })
  })

  describe('Phrase preservation', () => {
    it('preserves "machine learning" as quoted phrase', () => {
      const { formatted } = formatQuery('scopus', '"machine learning"')
      expect(formatted).toBe('TITLE-ABS-KEY("machine learning")')
    })

    it('preserves "artificial intelligence" in AND chain', () => {
      const { formatted } = formatQuery('scopus', '"artificial intelligence" AND "deep learning"')
      expect(formatted).toContain('"artificial intelligence"')
      expect(formatted).toContain('"deep learning"')
    })

    it('does not quote neural network* despite having a space', () => {
      const { formatted } = formatQuery('scopus', 'neural network*')
      expect(formatted).toBe('TITLE-ABS-KEY(neural network*)')
    })
  })

  describe('NOT rendering', () => {
    it('renders NOT without double parens for compound expressions', () => {
      const { formatted } = formatQuery('scopus', 'cancer NOT (animal* OR mice)')
      expect(formatted).toContain('NOT (animal*')
      expect(formatted).not.toContain('((')
    })

    it('renders NOT without double AND for Scopus', () => {
      const { formatted } = formatQuery('scopus', 'cancer NOT animal*')
      expect(formatted).toContain('AND NOT')
      expect(formatted).not.toContain('AND AND NOT')
    })

    it('renders standalone NOT without AND prefix', () => {
      const { formatted } = formatQuery('scopus', 'NOT cancer')
      expect(formatted).toBe('TITLE-ABS-KEY(NOT cancer)')
    })
  })

  describe('PubMed field tags', () => {
    it('appends [Title/Abstract] to bare terms', () => {
      const { formatted } = formatQuery('pubmed', 'cancer')
      expect(formatted).toBe('cancer[Title/Abstract]')
    })

    it('appends [Title/Abstract] to wildcard terms', () => {
      const { formatted } = formatQuery('pubmed', 'neoplasm*')
      expect(formatted).toBe('neoplasm*[Title/Abstract]')
    })

    it('appends [Title/Abstract] to quoted phrases', () => {
      const { formatted } = formatQuery('pubmed', '"machine learning"')
      expect(formatted).toBe('"machine learning"[Title/Abstract]')
    })

    it('appends [Title/Abstract] inside OR chain', () => {
      const { formatted } = formatQuery('pubmed', 'cancer OR tumor*')
      expect(formatted).toBe('cancer[Title/Abstract] OR tumor*[Title/Abstract]')
    })

    it('does not add field tag for non-PubMed databases', () => {
      const { formatted } = formatQuery('scopus', 'cancer')
      expect(formatted).toBe('TITLE-ABS-KEY(cancer)')
      expect(formatted).not.toContain('[Title/Abstract]')
    })
  })

  describe('PubMed animal exclusion hedge', () => {
    it('replaces exact animal exclusion with MeSH terms', () => {
      const { formatted } = formatQuery('pubmed', 'cancer NOT (animal* OR mice OR mouse OR rat OR rats)')
      // Exact match of full hedge
      expect(formatted).toContain('animals[MeSH Terms] NOT humans[MeSH Terms]')
    })

    it('does NOT replace subset animal exclusion (fewer terms)', () => {
      const { formatted } = formatQuery('pubmed', 'cancer NOT (animal* OR mice)')
      // Subset no longer replaced — renders normally with field tags
      expect(formatted).toContain('animal*[Title/Abstract]')
      expect(formatted).toContain('mice[Title/Abstract]')
      expect(formatted).not.toContain('animals[MeSH Terms]')
    })

    it('does NOT replace when non-animal term is in the NOT group', () => {
      const { formatted } = formatQuery('pubmed', 'cancer NOT (animal* OR mice OR zebrafish)')
      expect(formatted).toContain('zebrafish[Title/Abstract]')
      expect(formatted).not.toContain('animals[MeSH Terms]')
    })

    it('does NOT replace exclusion outside NOT context', () => {
      const { formatted } = formatQuery('pubmed', 'animal* OR mice OR mouse')
      expect(formatted).not.toContain('animals[MeSH Terms]')
    })
  })

  describe('Golden regression test', () => {
    const goldenInput = [
      '((cancer OR neoplasm* OR tumor* OR tumour* OR carcinoma*) ',
      'AND ("machine learning" OR "artificial intelligence" OR AI OR "deep learning" OR neural network*) ',
      'AND (diagnos* OR screen* OR predict* OR prognosis OR prognostic) ',
      'AND (adult* OR patient* OR human*)) ',
      'NOT (animal* OR mice OR mouse OR rat OR rats)',
    ].join('')

    it('generic-style output preserves wildcards and phrases', () => {
      const { formatted } = formatQuery('scopus', goldenInput)
      expect(formatted).toBe(
        'TITLE-ABS-KEY((cancer OR neoplasm* OR tumor* OR tumour* OR carcinoma*) AND ("machine learning" OR "artificial intelligence" OR AI OR "deep learning" OR neural network*) AND (diagnos* OR screen* OR predict* OR prognosis OR prognostic) AND (adult* OR patient* OR human*) AND NOT (animal* OR mice OR mouse OR rat OR rats))',
      )
    })

    it('PubMed-style output uses field tags and animal replacement', () => {
      const { formatted } = formatQuery('pubmed', goldenInput)
      expect(formatted).toBe(
        '(cancer[Title/Abstract] OR neoplasm*[Title/Abstract] OR tumor*[Title/Abstract] OR tumour*[Title/Abstract] OR carcinoma*[Title/Abstract]) AND ("machine learning"[Title/Abstract] OR "artificial intelligence"[Title/Abstract] OR AI[Title/Abstract] OR "deep learning"[Title/Abstract] OR neural network*[Title/Abstract]) AND (diagnos*[Title/Abstract] OR screen*[Title/Abstract] OR predict*[Title/Abstract] OR prognosis[Title/Abstract] OR prognostic[Title/Abstract]) AND (adult*[Title/Abstract] OR patient*[Title/Abstract] OR human*[Title/Abstract]) NOT (animals[MeSH Terms] NOT humans[MeSH Terms])',
      )
    })
  })

  describe('Warnings', () => {
    it('warns about wildcard separated from stem by space', () => {
      const { warnings } = formatQuery('pubmed', 'tumor *')
      expect(warnings.length).toBeGreaterThanOrEqual(1)
      expect(warnings[0].message.toLowerCase()).toContain('wildcard')
    })

    it('warns about wildcard inside quoted phrase', () => {
      const { warnings } = formatQuery('pubmed', '"tumor *"')
      expect(warnings.some((w) => w.message.toLowerCase().includes('wildcard') && w.message.toLowerCase().includes('quote'))).toBe(true)
    })

    it('warns about unsupported wildcard char for Cochrane', () => {
      const { warnings } = formatQuery('cochrane', 'wom?n')
      expect(warnings.some((w) => w.message.includes('?'))).toBe(true)
    })

    it('returns empty warnings for clean input', () => {
      const { warnings } = formatQuery('pubmed', 'cancer AND surgery')
      expect(warnings).toEqual([])
    })

    it('warns about multi-word unquoted wildcard term', () => {
      const { warnings } = formatQuery('pubmed', 'neural network*')
      expect(warnings.some((w) => w.code === 'multi-word-unquoted-wildcard')).toBe(true)
    })

    it('does not produce wildcard-in-phrase for unquoted multi-word wildcard', () => {
      const { warnings } = formatQuery('pubmed', 'neural network*')
      expect(warnings.some((w) => w.code === 'wildcard-in-phrase')).toBe(false)
      expect(warnings.some((w) => w.code === 'multi-word-unquoted-wildcard')).toBe(true)
    })

    it('produces wildcard-in-phrase for quoted phrase with wildcard, not multi-word warning', () => {
      const { warnings } = formatQuery('pubmed', '"neural network*"')
      expect(warnings.some((w) => w.code === 'wildcard-in-phrase')).toBe(true)
      expect(warnings.some((w) => w.code === 'multi-word-unquoted-wildcard')).toBe(false)
    })
  })

  describe('Scopus AND NOT', () => {
    it('uses AND NOT as infix joiner for Scopus', () => {
      const { formatted } = formatQuery('scopus', 'heart NOT lung')
      expect(formatted).toBe('TITLE-ABS-KEY(heart AND NOT lung)')
    })

    it('avoids AND AND NOT duplication in Scopus', () => {
      const { formatted } = formatQuery('scopus', 'heart AND NOT lung')
      expect(formatted).toBe('TITLE-ABS-KEY(heart AND NOT lung)')
    })
  })

  describe('tokenizeHighlight', () => {
    it('tokenizes operators', () => {
      const tokens = tokenizeHighlight('a AND b OR NOT c')
      const ops = tokens.filter((t) => t.kind === 'operator')
      expect(ops.map((t) => t.value)).toEqual(['AND', 'OR', 'NOT'])
    })

    it('tokenizes parentheses', () => {
      const tokens = tokenizeHighlight('(a OR b) AND c')
      const parens = tokens.filter((t) => t.kind === 'paren')
      expect(parens.map((t) => t.value)).toEqual(['(', ')'])
    })

    it('tokenizes quoted phrases', () => {
      const tokens = tokenizeHighlight('"heart failure"')
      const phrases = tokens.filter((t) => t.kind === 'phrase')
      expect(phrases.length).toBe(1)
      expect(phrases[0].value).toBe('"heart failure"')
    })

    it('tokenizes filter segments', () => {
      const tokens = tokenizeHighlight('cancer AND smith j [au] AND 2020:2025[dp]')
      const filters = tokens.filter((t) => t.kind === 'filter')
      expect(filters.length).toBeGreaterThanOrEqual(1)
    })

    it('tokenizes 4-digit numbers', () => {
      const tokens = tokenizeHighlight('2020')
      const nums = tokens.filter((t) => t.kind === 'number')
      expect(nums.length).toBe(1)
      expect(nums[0].value).toBe('2020')
    })

    it('returns empty array for empty string', () => {
      expect(tokenizeHighlight('')).toEqual([])
    })
  })

  describe('Golden regression with negative assertions', () => {
    const goldenInput = [
      '((cancer OR neoplasm* OR tumor* OR tumour* OR carcinoma*) ',
      'AND ("machine learning" OR "artificial intelligence" OR AI OR "deep learning" OR neural network*) ',
      'AND (diagnos* OR screen* OR predict* OR prognosis OR prognostic) ',
      'AND (adult* OR patient* OR human*)) ',
      'NOT (animal* OR mice OR mouse OR rat OR rats)',
    ].join('')

    const brokenWildcardPhrases = [
      '"neoplasm *"',
      '"tumor *"',
      '"tumour *"',
      '"carcinoma *"',
      '"diagnos *"',
      '"screen *"',
      '"predict *"',
      '"adult *"',
      '"patient *"',
      '"human *"',
      '"animal *"',
      '"neural network *"',
    ]

    it('PubMed output has no broken wildcard phrases', () => {
      const { formatted } = formatQuery('pubmed', goldenInput)
      for (const bad of brokenWildcardPhrases) {
        expect(formatted).not.toContain(bad)
      }
    })

    it('PubMed output preserves quoted phrases', () => {
      const { formatted } = formatQuery('pubmed', goldenInput)
      expect(formatted).toContain('"machine learning"')
      expect(formatted).toContain('"artificial intelligence"')
      expect(formatted).toContain('"deep learning"')
    })

    it('PubMed output has field tags after phrases and wildcard terms', () => {
      const { formatted } = formatQuery('pubmed', goldenInput)
      expect(formatted).toContain('"machine learning"[Title/Abstract]')
      expect(formatted).toContain('neoplasm*[Title/Abstract]')
      expect(formatted).toContain('neural network*[Title/Abstract]')
    })

    it('PubMed output replaces animal exclusion hedge', () => {
      const { formatted } = formatQuery('pubmed', goldenInput)
      expect(formatted).toContain('animals[MeSH Terms] NOT humans[MeSH Terms]')
      expect(formatted).not.toContain('AND NOT ((')
    })

    it('PubMed output does not have AND NOT ((', () => {
      const { formatted } = formatQuery('pubmed', goldenInput)
      expect(formatted).not.toContain('AND NOT ((')
    })
  })

  describe('Cross-database consistency', () => {
    const input = '("machine learning" OR neoplasm*) AND diagnos*'

    const allDbs = ['pubmed', 'scopus', 'sciencedirect', 'webofscience', 'embase', 'cochrane', 'ieeexplore', 'acm', 'arxiv', 'dblp', 'semanticscholar', 'openalex', 'googlescholar', 'usenix', 'springerlink']

    for (const db of allDbs) {
      it(`${db} does not produce broken wildcard phrases`, () => {
        const { formatted } = formatQuery(db, input)
        expect(formatted).not.toContain('"neoplasm *"')
        expect(formatted).not.toContain('"diagnos *"')
      })

      it(`${db} preserves "machine learning"`, () => {
        const { formatted } = formatQuery(db, input)
        // Embase converts double to single quotes, check for either
        if (db === 'embase') {
          expect(formatted).toContain("'machine learning'")
        } else {
          expect(formatted).toContain('"machine learning"')
        }
      })

      it(`${db} preserves neoplasm*`, () => {
        const { formatted } = formatQuery(db, input)
        expect(formatted).toContain('neoplasm*')
      })

      it(`${db} has uppercase Boolean operators`, () => {
        const { formatted } = formatQuery(db, input)
        expect(formatted).toContain('AND')
        expect(formatted).toContain('OR')
      })

      it(`${db} has balanced parentheses`, () => {
        const { formatted } = formatQuery(db, input)
        let depth = 0
        for (const ch of formatted) {
          if (ch === '(') depth++
          if (ch === ')') depth--
          expect(depth).toBeGreaterThanOrEqual(0)
        }
        expect(depth).toBe(0)
      })
    }

    it('PubMed output contains [Title/Abstract]', () => {
      const { formatted } = formatQuery('pubmed', input)
      expect(formatted).toContain('[Title/Abstract]')
    })

    it('Scopus output contains TITLE-ABS-KEY', () => {
      const { formatted } = formatQuery('scopus', input)
      expect(formatted).toContain('TITLE-ABS-KEY(')
    })

    it('Web of Science output contains TS=', () => {
      const { formatted } = formatQuery('webofscience', input)
      expect(formatted).toContain('TS=(')
    })

    const nonPubmedDbs = ['scopus', 'sciencedirect', 'webofscience', 'embase', 'cochrane', 'ieeexplore', 'acm', 'arxiv', 'dblp', 'semanticscholar', 'openalex', 'googlescholar', 'usenix', 'springerlink']
    for (const db of nonPubmedDbs) {
      it(`${db} does not contain PubMed field tags`, () => {
        const { formatted } = formatQuery(db, input)
        expect(formatted).not.toContain('[Title/Abstract]')
      })
    }
  })

  describe('Phrase and wildcard edge cases', () => {
    it('preserves quoted phrase with wildcard inside but warns', () => {
      const { formatted, warnings } = formatQuery('pubmed', '"tumor *"')
      expect(formatted).toBe('"tumor *"[Title/Abstract]')
      expect(warnings.some((w) => w.code === 'wildcard-in-phrase')).toBe(true)
    })

    it('preserves neural network* without quoting', () => {
      const { formatted } = formatQuery('pubmed', 'neural network*')
      expect(formatted).toBe('neural network*[Title/Abstract]')
      expect(formatted).not.toContain('"')
    })

    it('single-char wildcards wom?n preserved', () => {
      const { formatted } = formatQuery('scopus', 'wom?n')
      expect(formatted).toBe('TITLE-ABS-KEY(wom?n)')
    })

    it('Embase uses single quotes for phrases', () => {
      const { formatted } = formatQuery('embase', '"heart failure"')
      expect(formatted).toBe("'heart failure'")
    })
  })

  describe('Warning structure', () => {
    it('warnings have code, message, and severity', () => {
      const { warnings } = formatQuery('pubmed', 'tumor *')
      expect(warnings.length).toBeGreaterThanOrEqual(1)
      for (const w of warnings) {
        expect(w).toHaveProperty('code')
        expect(w).toHaveProperty('message')
        expect(w).toHaveProperty('severity')
      }
    })

    it('wildcard-stem-space warning has severity warning', () => {
      const { warnings } = formatQuery('pubmed', 'tumor *')
      const w = warnings.find((x) => x.code === 'wildcard-stem-space')
      expect(w).toBeDefined()
      expect(w!.severity).toBe('warning')
    })

    it('autoclosed-parens warning has severity info', () => {
      const { warnings } = formatQuery('pubmed', '(cancer')
      const w = warnings.find((x) => x.code === 'autoclosed-parens')
      expect(w).toBeDefined()
      expect(w!.severity).toBe('info')
    })
  })

  describe('Unsupported wildcard chars', () => {
    it('analy#e works on PubMed without warning', () => {
      const { formatted, warnings } = formatQuery('pubmed', 'analy#e')
      expect(formatted).toBe('analy#e[Title/Abstract]')
      expect(warnings.some((w) => w.code === 'unsupported-wildcard')).toBe(false)
    })

    it('analy#e warns on Scopus (unsupported #)', () => {
      const { formatted, warnings } = formatQuery('scopus', 'analy#e')
      expect(formatted).toBe('TITLE-ABS-KEY(analy#e)')
      expect(warnings.some((w) => w.code === 'unsupported-wildcard' && w.message.includes('#'))).toBe(true)
    })

    it('colo$r works on PubMed without warning', () => {
      const { formatted, warnings } = formatQuery('pubmed', 'colo$r')
      expect(formatted).toBe('colo$r[Title/Abstract]')
      expect(warnings.some((w) => w.code === 'unsupported-wildcard')).toBe(false)
    })

    it('colo$r warns on ScienceDirect (unsupported $)', () => {
      const { formatted, warnings } = formatQuery('sciencedirect', 'colo$r')
      expect(formatted).toBe('colo$r')
      expect(warnings.some((w) => w.code === 'unsupported-wildcard' && w.message.includes('$'))).toBe(true)
    })
  })

  describe('Parse error edge cases', () => {
    it('throws on unterminated quote', () => {
      expect(() => formatQuery('pubmed', '"machine learning')).toThrow('Unterminated quoted phrase')
    })

    it('throws on unmatched closing paren', () => {
      expect(() => formatQuery('pubmed', 'cancer)')).toThrow('Unexpected token at end of input')
    })

    it('throws on double closing paren', () => {
      expect(() => formatQuery('pubmed', '(cancer))')).toThrow('Unexpected token at end of input')
    })

    it('throws on empty parens', () => {
      expect(() => formatQuery('pubmed', '()')).toThrow('Unexpected token while parsing primary')
    })

    it('throws on bare opening paren', () => {
      expect(() => formatQuery('pubmed', '(')).toThrow('Unexpected token while parsing primary')
    })
  })

  describe('Boolean operator normalization', () => {
    it('lowercase and normalizes to AND in output', () => {
      const { formatted } = formatQuery('pubmed', 'cancer and diagnosis')
      expect(formatted).toBe('cancer[Title/Abstract] AND diagnosis[Title/Abstract]')
    })

    it('mixed-case AnD normalizes to AND in output', () => {
      const { formatted } = formatQuery('pubmed', 'cancer AnD diagnosis')
      expect(formatted).toBe('cancer[Title/Abstract] AND diagnosis[Title/Abstract]')
    })

    it('mixed-case NoT normalizes for standalone NOT', () => {
      const { formatted } = formatQuery('scopus', 'NoT cancer')
      expect(formatted).toBe('TITLE-ABS-KEY(NOT cancer)')
    })
  })

  describe('Deep nesting', () => {
    it('((((cancer)))) strips redundant parens', () => {
      const { formatted } = formatQuery('pubmed', '((((cancer))))')
      expect(formatted).toBe('cancer[Title/Abstract]')
    })

    it('(a OR (b AND (c NOT d))) renders correct nesting', () => {
      const { formatted } = formatQuery('pubmed', '(a OR (b AND (c NOT d)))')
      expect(formatted).toBe('a[Title/Abstract] OR b[Title/Abstract] AND c[Title/Abstract] NOT d[Title/Abstract]')
    })
  })

  describe('Database-specific rendering', () => {
    it('ScienceDirect does not add field tag or wrapper', () => {
      const { formatted } = formatQuery('sciencedirect', 'cancer AND "machine learning"')
      expect(formatted).not.toContain('[Title/Abstract]')
      expect(formatted).not.toContain('TITLE-ABS-KEY')
      expect(formatted).not.toContain('TS=')
      expect(formatted).toBe('cancer AND "machine learning"')
    })

    it('IEEE does not add field tag or wrapper', () => {
      const { formatted } = formatQuery('ieeexplore', 'cancer OR tumor*')
      expect(formatted).not.toContain('[Title/Abstract]')
      expect(formatted).not.toContain('TITLE-ABS-KEY')
      expect(formatted).not.toContain('TS=')
      expect(formatted).toBe('cancer OR tumor*')
    })

    it('Web of Science wraps in TS=(...)', () => {
      const { formatted } = formatQuery('webofscience', '(heart OR cardiac) AND surgery')
      expect(formatted).toBe('TS=((heart OR cardiac) AND surgery)')
    })
  })

  describe('Hedge non-PubMed databases', () => {
    it('Scopus does not replace hedge', () => {
      const { formatted, warnings } = formatQuery('scopus', 'cancer NOT (animal* OR mice OR mouse OR rat OR rats)')
      expect(formatted).not.toContain('animals[MeSH Terms]')
      expect(formatted).toContain('animal*')
      expect(formatted).toContain('mice')
      expect(warnings.some((w) => w.code === 'hedge-replaced')).toBe(false)
    })

    it('ScienceDirect does not replace hedge', () => {
      const { formatted, warnings } = formatQuery('sciencedirect', 'cancer NOT (animal* OR mice OR mouse OR rat OR rats)')
      expect(formatted).not.toContain('animals[MeSH Terms]')
      expect(formatted).toContain('animal*')
      expect(warnings.some((w) => w.code === 'hedge-replaced')).toBe(false)
    })
  })

  describe('Db-level warnings', () => {
    it('Embase returns syntax-target warning', () => {
      const { warnings } = formatQuery('embase', 'heart failure')
      expect(warnings.some((w) => w.code === 'embase-syntax-target')).toBe(true)
      expect(warnings.some((w) => w.severity === 'info')).toBe(true)
    })
  })

  describe('Database domain grouping', () => {
    it('getDomainGroups returns 3 groups in the correct order', () => {
      const groups = getDomainGroups()
      expect(groups).toHaveLength(3)
      expect(groups[0].domain).toBe('biomedical')
      expect(groups[0].label).toBe('Biomedical')
      expect(groups[1].domain).toBe('multidisciplinary')
      expect(groups[1].label).toBe('Multidisciplinary')
      expect(groups[2].domain).toBe('computer-science')
      expect(groups[2].label).toBe('Engineering / Computer Science')
    })

    it('every database key appears in exactly one group', () => {
      const groups = getDomainGroups()
      const allKeys = groups.flatMap((g) => g.databases)
      expect(allKeys).toEqual(expect.arrayContaining(DATABASES))
      expect(new Set(allKeys).size).toBe(allKeys.length)
    })
  })

  describe('Cross-database consistency for CS-themed queries', () => {
    const csInput = [
      '((software OR system* OR algorithm*) ',
      'AND ("machine learning" OR "artificial intelligence" OR "deep learning" OR neural network*) ',
      'AND (security OR privacy OR cloud OR database*)) ',
      'NOT (tutorial OR editorial OR "book review")',
    ].join('')

    const allDbs = ['pubmed', 'scopus', 'sciencedirect', 'webofscience', 'embase', 'cochrane', 'ieeexplore', 'acm', 'arxiv', 'dblp', 'semanticscholar', 'openalex', 'googlescholar', 'usenix', 'springerlink']
    const brokenPhrases = ['"system *"', '"database *"', '"neural network *"']

    for (const db of allDbs) {
      it(`${db} does not produce broken wildcard phrases`, () => {
        const { formatted } = formatQuery(db, csInput)
        for (const bad of brokenPhrases) {
          expect(formatted).not.toContain(bad)
        }
      })

      it(`${db} preserves "machine learning"`, () => {
        const { formatted } = formatQuery(db, csInput)
        if (db === 'embase') {
          expect(formatted).toContain("'machine learning'")
        } else {
          expect(formatted).toContain('"machine learning"')
        }
      })

      it(`${db} preserves wildcard terms system* and database*`, () => {
        const { formatted } = formatQuery(db, csInput)
        expect(formatted).toContain('system*')
        expect(formatted).toContain('database*')
      })

      it(`${db} has uppercase Boolean operators`, () => {
        const { formatted } = formatQuery(db, csInput)
        expect(formatted).toContain('AND')
        expect(formatted).toContain('OR')
      })

      it(`${db} has balanced parentheses`, () => {
        const { formatted } = formatQuery(db, csInput)
        let depth = 0
        for (const ch of formatted) {
          if (ch === '(') depth++
          if (ch === ')') depth--
          expect(depth).toBeGreaterThanOrEqual(0)
        }
        expect(depth).toBe(0)
      })
    }

    it('PubMed output contains [Title/Abstract]', () => {
      const { formatted } = formatQuery('pubmed', csInput)
      expect(formatted).toContain('[Title/Abstract]')
    })

    const nonPubmed = allDbs.filter((db) => db !== 'pubmed')
    for (const db of nonPubmed) {
      it(`${db} does not contain PubMed field tags`, () => {
        const { formatted } = formatQuery(db, csInput)
        expect(formatted).not.toContain('[Title/Abstract]')
        expect(formatted).not.toContain('[MeSH Terms]')
      })
    }
  })

  describe('arXiv prefix rendering', () => {
    it('single term gets all: prefix', () => {
      const { formatted } = formatQuery('arxiv', 'software')
      expect(formatted).toBe('all:software')
    })

    it('quoted phrase gets all: prefix', () => {
      const { formatted } = formatQuery('arxiv', '"machine learning"')
      expect(formatted).toBe('all:"machine learning"')
    })

    it('multi-word unquoted term with wildcard gets all: prefix and quotes', () => {
      const { formatted } = formatQuery('arxiv', 'neural network*')
      expect(formatted).toBe('all:"neural network*"')
    })

    const csInput = [
      '((software OR system* OR algorithm* OR database*) ',
      'AND ("machine learning" OR "artificial intelligence" OR "deep learning" OR neural network*) ',
      'AND (security OR privacy OR cloud OR "zero trust" OR devops)) ',
      'NOT (tutorial OR editorial OR "book review")',
    ].join('')

    it('renders phrases with actual text in formatQuery output', () => {
      const { formatted } = formatQuery('arxiv', csInput)
      expect(formatted).toContain('all:"machine learning"')
      expect(formatted).toContain('all:"artificial intelligence"')
      expect(formatted).toContain('all:"deep learning"')
      expect(formatted).toContain('all:"neural network*"')
      expect(formatted).toContain('all:"zero trust"')
      expect(formatted).toContain('all:"book review"')
    })

    it('does not contain numeric placeholders in formatQuery output', () => {
      const { formatted } = formatQuery('arxiv', csInput)
      for (let i = 0; i <= 5; i++) {
        expect(formatted).not.toContain(`all:${i}`)
      }
    })

    it('produces phrase tokens with actual text in tokenizeHighlight output', () => {
      const { formatted } = formatQuery('arxiv', csInput)
      const tokens = tokenizeHighlight(formatted)
      const phraseTokens = tokens.filter((t) => t.kind === 'phrase')
      // 5 user-quoted phrases + 1 multi-word wildcard term quoted by formatTerm
      expect(phraseTokens).toHaveLength(6)
      expect(phraseTokens[0].value).toBe('"machine learning"')
      expect(phraseTokens[1].value).toBe('"artificial intelligence"')
      expect(phraseTokens[2].value).toBe('"deep learning"')
      expect(phraseTokens[3].value).toBe('"neural network*"')
      expect(phraseTokens[4].value).toBe('"zero trust"')
      expect(phraseTokens[5].value).toBe('"book review"')
    })

    it('does not leak sentinel characters in tokenizeHighlight output', () => {
      const { formatted } = formatQuery('arxiv', csInput)
      const tokens = tokenizeHighlight(formatted)
      for (const tok of tokens) {
        expect(tok.value).not.toContain('\u0000')
      }
    })
  })

  describe('New database warnings', () => {
    const csInput = [
      '((software OR system* OR algorithm*) ',
      'AND ("machine learning" OR "artificial intelligence" OR "deep learning" OR neural network*) ',
      'AND (security OR privacy OR cloud OR database*)) ',
      'NOT (tutorial OR editorial OR "book review")',
    ].join('')

    const dbWarningMap: Record<string, string> = {
      acm: 'conservative-output',
      arxiv: 'arxiv-prefix-syntax',
      dblp: 'dblp-metadata-only',
      semanticscholar: 'semantic-scholar-behavior',
      openalex: 'openalex-conservative',
      googlescholar: 'google-scholar-limited',
      usenix: 'conservative-output',
      springerlink: 'conservative-output',
    }

    for (const [db, expectedCode] of Object.entries(dbWarningMap)) {
      it(`${db} returns a warning with code ${expectedCode}`, () => {
        const { warnings } = formatQuery(db, csInput)
        expect(warnings.some((w) => w.code === expectedCode)).toBe(true)
        expect(warnings.some((w) => w.severity === 'info')).toBe(true)
      })
    }
  })

  describe('Hedge matching strictness', () => {
    const fullHedge = '(animal* OR mice OR mouse OR rat OR rats)'

    it('exact full hedge is replaced for PubMed', () => {
      const { formatted } = formatQuery('pubmed', `cancer NOT ${fullHedge}`)
      expect(formatted).toContain('animals[MeSH Terms]')
    })

    it('near-match NOT groups are not partially replaced', () => {
      const { formatted } = formatQuery('pubmed', 'cancer NOT (animal* OR mice OR rat)')
      // Missing 'mouse' and 'rats' — should not match
      expect(formatted).not.toContain('animals[MeSH Terms]')
      expect(formatted).toContain('rat[Title/Abstract]')
    })

    it('NOT group with extra term not replaced', () => {
      const { formatted } = formatQuery('pubmed', `cancer NOT (${fullHedge.slice(1, -1)} OR zebrafish)`)
      expect(formatted).not.toContain('animals[MeSH Terms]')
    })

    it('hedge-replaced warning is emitted when replacement occurs', () => {
      const { warnings } = formatQuery('pubmed', `cancer NOT ${fullHedge}`)
      expect(warnings.some((w) => w.code === 'hedge-replaced')).toBe(true)
    })

    it('hedge-replaced warning is NOT emitted when no replacement', () => {
      const { warnings } = formatQuery('pubmed', 'cancer NOT (animal* OR mice OR zebrafish)')
      expect(warnings.some((w) => w.code === 'hedge-replaced')).toBe(false)
    })
  })
})

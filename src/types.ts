// Shared frontend types
export type SavedQuery = {
  id: string
  name: string
  database: string
  raw: string
}

export type DbRules = {
  and: string
  or: string
  not: string
  phrase_quote: string
  space_around_parens: boolean
}

export type DbRulesMap = Record<string, DbRules>

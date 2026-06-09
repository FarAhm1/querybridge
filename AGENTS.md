# QueryBridge – AI Agent Instructions

## Project Overview
- Boolean search query formatter for 15 databases across biomedical, multidisciplinary, and computer science domains
- Single-page React app, all logic runs in-browser, no backend
- Parser precedence: NOT > AND > OR, supports infix NOT, auto-closes unmatched `(`
- Authors: optional author/year filters appended per-database syntax

## Tech Stack
- **Language:** TypeScript 5.9 (strict, verbatimModuleSyntax, ES2022 target)
- **UI:** React 19 (functional components, hooks, jsx-runtime)
- **Build:** Vite 7 + @vitejs/plugin-react
- **Styling:** Tailwind CSS 3 (dark theme)
- **Testing:** Vitest 2 + jsdom + @testing-library/react + @testing-library/jest-dom + @testing-library/user-event
- **Linting:** ESLint 9 flat config (typescript-eslint, react-hooks, react-refresh)

## Commands

| Command | Purpose |
|---|---|
| `npm run dev` | Start Vite dev server with HMR |
| `npm run build` | `tsc -b && vite build` — full typecheck + prod build |
| `npm test` | `vitest run` — run tests once |
| `npm run test:watch` | `vitest` — watch mode |
| `npm run lint` | `eslint .` — lint all files |

*Always run `npm run lint`, `npm test`, and `npm run build` after making changes.*

## Project Structure
```
src/
  lib/
    queryEngine.ts      # Parser, formatter, DB rules, syntax highlights, warnings (~970 lines)
    queryEngine.test.ts # Co-located Vitest tests (~300 tests)
  App.tsx               # Single UI component (single screen)
  main.tsx              # React entry point
  index.css             # Tailwind directives only
vite.config.ts          # Vite build config
vitest.config.ts        # Vitest test config
```

## 1. Query Engine Architecture

Pipeline: `raw query → tokenizer → parser → AST → warnings/validation → database-specific renderer → formatted query`

- `src/lib/queryEngine.ts` is a pure module: no React, no side effects, data-in/data-out
- All business logic lives in `src/lib/` — never in components
- React components must stay thin and should not contain query parsing or rendering logic
- The component (`App.tsx`) calls `formatQuery()` and displays the result; all logic is in `queryEngine.ts`

## 2. Phrase Handling

- `Phrase` is a distinct token and AST node (`{ kind: 'Phrase'; value: string }`)
- Do not model quoted phrases as plain `Term` nodes with flags
- Preserve phrase text exactly except for safe trimming
- Field tags/prefixes must wrap or follow the entire phrase, not be inserted inside quotes
- Correct: `all:"machine learning"`, `"machine learning"[Title/Abstract]`
- Incorrect: `"all:machine learning"`, `all:"machine" all:"learning"`

## 3. Wildcard Handling

- Never insert spaces between stems and wildcards
- Correct: `tumor*`, `diagnos*`, `neural network*`
- Incorrect: `"tumor *"`, `"diagnos *"`, `"neural network *"`
- Wildcards `*`, `?`, `$`, and `#` remain attached to adjacent terms when appropriate
- Multi-word unquoted wildcard terms (e.g. `neural network*`) trigger the `multi-word-unquoted-wildcard` warning and are quoted by prefix-mode renderers

## 4. Warning System

- `FormatResult.warnings` uses `QueryWarning[]`, not `string[]`
- Warning shape: `{ code: string; message: string; severity: 'info' | 'warning' | 'error' }`
- UI renders `warning.message` in colour-coded boxes
- Add warnings through `dbWarnings` on the database rules object when possible, not hardcoded inside `formatQuery`
- General warning codes in `detectWarnings()`: `wildcard-stem-space`, `wildcard-in-phrase`, `multi-word-unquoted-wildcard`, `unsupported-wildcard`

## 5. Database Rules

- All database-specific behavior belongs in `DB_RULES` or related config structures (`DB_HINTS`, `DB_WILDCARDS`)
- Each entry includes domain, syntaxReliability, defaultFieldMode, fieldPrefix/fieldTag/fieldWrapper, supported operators, and optional `dbWarnings`
- Do not scatter database-specific conditionals throughout the formatter
- Adding a new database: add entry to `DB_RULES`, update `toFriendlyDbLabel`, add `DB_HINTS`, add `DB_WILDCARDS`, add `formatFiltersForDb` switch cases, add to `getDomainGroups()` — all in `queryEngine.ts`

## 6. Hedge Replacement

- PubMed animal-exclusion hedge replacement is configurable via `notGroupReplacements` in `DB_RULES`
- Use exact full-hedge matching only — do not replace subsets like `(animal* OR mice)` with `animals[MeSH Terms] NOT humans[MeSH Terms]`
- If the hedge does not fully match, render normally with field tags and optionally show the `hedge-replaced` warning

## 7. Database Grouping

- The database dropdown is grouped by domain using `getDomainGroups()` which reads from rule metadata
- Current groups:
  - **Biomedical:** PubMed, Embase, Cochrane Library
  - **Multidisciplinary:** Scopus, Web of Science, ScienceDirect, Semantic Scholar, OpenAlex, Google Scholar
  - **Engineering / Computer Science:** IEEE Xplore, ACM Digital Library, arXiv, DBLP, USENIX, SpringerLink

## 8. Conservative Databases

- Some databases use conservative output with info warnings
- Examples: Google Scholar (`google-scholar-limited`), DBLP (`dblp-metadata-only`), OpenAlex (`openalex-conservative`), Semantic Scholar (`semantic-scholar-behavior`), SpringerLink (`conservative-output`), USENIX (`conservative-output`), ACM Digital Library (`conservative-output`)
- Do not overpromise strict syntax for conservative targets — no advanced field mapping

## 9. arXiv Behavior

- arXiv uses field prefix syntax with `all:`
- Single word: `all:software`
- Quoted phrase: `all:"machine learning"`
- Multi-word wildcard term: `all:"neural network*"`
- Do not output ambiguous forms like `all:neural network*` (unquoted multi-word)
- The `tokenizeHighlight` function must handle the `all:\u0000N\u0000` embedded sentinel pattern correctly — see the regex in `tokenizeHighlight` for extracting embedded phrase placeholders

## 10. Testing Requirements

- Test files co-located next to source: `queryEngine.test.ts` beside `queryEngine.ts`
- Use Vitest globals: `describe`, `it`, `expect`
- Test parser, formatter, and DB rules as pure functions (no React needed)
- When changes affect UI highlighting, add tests for both `formatQuery` output and `tokenizeHighlight` output
- Regression tests must ensure output never contains broken wildcard phrases like `"tumor *"` or placeholder leaks like `all:0`
- Test `tokenizeHighlight` output: verify `phrase` tokens contain actual quoted text (not sentinel placeholders `\u0000N\u0000`)

## Code Conventions

### Naming
- `camelCase` for variables, functions, parameters
- `PascalCase` for components, types, interfaces, enums
- `UPPER_CASE` for constants (e.g. `DB_RULES`, `DB_HINTS`)
- Type files: co-located with implementation (no separate `.types.ts`)

### TypeScript
- `strict: true` — no implicit any
- `verbatimModuleSyntax` — always use `import type { X }` for type-only imports
- `export type` for type re-exports
- Discriminated unions for AST nodes (`{ kind: 'Term'; value: string } | { kind: 'Not'; child: AstNode }`)
- Use `const` objects with `as const` for internal enum-like values (e.g. `TokKind` in queryEngine.ts); string literal unions for public types

### Imports
- Use `import type` for type-only imports
- Group: React imports first, then project imports, then CSS
- No default exports except for components (App.tsx uses `export default App`)
- Library code in `src/lib/` uses named exports only

### React / UI Patterns
- Functional components only, no class components
- Hooks: `useState` for local state, no external state management
- Events: `async function handleX()` pattern, wrapped in `try/catch` with `setError`
- Use `Promise.resolve()` wrapper for calling sync functions in async handlers

**Standard Tailwind class combinations (use these for consistency):**

| Element | Classes |
|---|---|
| Page background | `min-h-screen bg-slate-950 text-slate-50 flex items-center justify-center px-4` |
| Card container | `rounded-2xl border border-slate-800 bg-slate-900/60 shadow-xl backdrop-blur-sm p-5 space-y-5` |
| Primary button | `inline-flex items-center justify-center rounded-md bg-indigo-500 px-4 py-2 text-sm font-medium text-white shadow-sm transition hover:bg-indigo-400 disabled:cursor-not-allowed disabled:bg-indigo-500/60` |
| Text input / textarea | `w-full rounded-md border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-50 shadow-sm outline-none ring-0 placeholder:text-slate-500 focus:border-indigo-400 focus:ring-1 focus:ring-indigo-400` |
| Read-only textarea | `w-full rounded-md border border-slate-800 bg-slate-950 px-3 py-2 text-sm font-mono text-slate-100 shadow-inner outline-none ring-0` |
| Select dropdown | `rounded-md border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-slate-50 outline-none ring-0 focus:border-indigo-400 focus:ring-1 focus:ring-indigo-400` |
| Label | `block text-sm font-medium text-slate-200` |
| Error box | `rounded-md border border-red-500/60 bg-red-950/40 px-3 py-2 text-xs text-red-200` |
| Warning bar | `text-xs text-amber-200/90` |
| Collapsible section | `rounded-lg border border-slate-700/80 bg-slate-900/40` |
| Grid (3 fields) | `grid grid-cols-1 gap-4 sm:grid-cols-3` |
| Flex row | `flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between` |

### Error Handling
- Use try/catch in async handlers, catch `e: unknown`, call `setError(e instanceof Error ? e.message : String(e))`
- Display errors in a red box with classes `rounded-md border border-red-500/60 bg-red-950/40 px-3 py-2 text-xs text-red-200`
- Clear error before re-formatting: `setError(null)`

## Git
- Squash commits with conventional format: `feat:`, `fix:`, `refactor:`, `chore:`, `docs:`
- Keep commit messages short and descriptive

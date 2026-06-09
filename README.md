# QueryBridge

A **web app** to format boolean search queries for PubMed, Scopus, ScienceDirect, Web of Science, Embase, Cochrane Library, and IEEE Xplore. Type a query, choose a database, and the formatted result appears instantly.

- **Stack:** React 19, TypeScript 5.9, Vite 7, Tailwind CSS 3
- **No backend:** Parser and formatter run entirely in the browser.
- **State persistence:** Fields are saved to `localStorage`; queries can be shared via URL parameters.

## What it does

- **Boolean parser** — Precedence: `NOT` > `AND` > `OR`. Supports parentheses and quoted phrases (`"heart failure"`). Infix `NOT` is allowed: `A NOT B` treated as `A AND NOT B`. Unmatched `(` are auto-closed.
- **Formatter** — Converts parsed queries to the selected database's operator tokens and quoting style.
- **Author & year filters** — Per-database syntax (PubMed `smith j [au]`, Scopus `AUTHOR(name)`, Web of Science `AU=`, Embase `name:au`, Cochrane `AU "name"`, IEEE `("name":au)`, plus year ranges).
- **Syntax highlighting** — Operators, parentheses, quoted phrases, numbers, and filter tokens are color-coded in the output.
- **Live formatting** — Results update automatically as you type (350ms debounce).
- **Copy feedback** — "Copy to clipboard" shows a "Copied!" confirmation.
- **Shareable URLs** — Query, database, and filters can be encoded in the URL (`?db=pubmed&q=cancer&author=Smith`).
- **Syntax hints** — Collapsible per-database guidance for boolean syntax, author format, and year format.

## Project structure

```
querybridge/
  src/
    lib/
      queryEngine.ts        # Parser + formatter + DB rules + syntax highlighting
      queryEngine.test.ts   # Co-located Vitest tests (25 test cases)
    App.tsx                 # Single-screen UI component
    main.tsx                # React entry point
    index.css               # Tailwind directives
  vite.config.ts            # Vite build config
  vitest.config.ts          # Vitest test config
  index.html
  package.json
```

## Run locally

**Prereqs:** Node.js 18+

```bash
npm install
npm run dev
```

Open the URL shown (e.g. `http://localhost:5173`).

## Build for production

```bash
npm run build
npm run preview   # serve the built app locally
```

Output is in `dist/`, suitable for any static host.

## Tests

```bash
npm run test        # run once
npm run test:watch  # watch mode
```

25 test cases covering parser, formatter, autoclose, all 7 databases, filter appending, and syntax highlighting.

## Supported databases

| Key | Database | Phrase quote | Author filter | Year filter |
|---|---|---|---|---|
| `pubmed` | PubMed | `"` | `name [au]` | `from:to[dp]` |
| `scopus` | Scopus | `"` | `AUTHOR(name)` | `PUBYEAR AFT / BEF` |
| `sciencedirect` | ScienceDirect | `"` | `author("name")` | `year(from-to)` |
| `webofscience` | Web of Science | `"` | `AU=name` | `PY=from-to` |
| `embase` | Embase | `'` (single) | `name:au` | `from:to:yr` |
| `cochrane` | Cochrane Library | `"` | `AU "name"` | `(Year from to)` |
| `ieeexplore` | IEEE Xplore | `"` | `("name":au)` | `Year:from-to` |

## Parsing behavior

- Operators: case-insensitive `AND`, `OR`, `NOT`.
- Terms: unquoted words (letters, digits, `_`, `-`, `:`, `/`, `.`) or quoted `"..."` / `'...'`.
- Unmatched `(`: the app appends the needed `)` and reports how many were added.
- Not supported: implicit AND, escape sequences inside quotes, proximity operators.

## Extending

Add a new database in `src/lib/queryEngine.ts`:

1. Add entry to `DB_RULES` (keys: `and`, `or`, `not`, `phraseQuote`, `spaceAroundParens`)
2. Add entry to `DB_HINTS`
3. Add case to `toFriendlyDbLabel`
4. Add cases to `formatFiltersForDb` for author + year

The database key is automatically picked up in `DATABASES` (derived from `Object.keys(DB_RULES)`).

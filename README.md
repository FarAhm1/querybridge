# QueryBridge

A minimal **web app** to format boolean search queries for PubMed, Scopus, ScienceDirect, and Web of Science. Pick a database, paste or type a query, format it, preview the result, and copy to clipboard.

- **Stack:** React, TypeScript, Vite, Tailwind CSS  
- **No backend:** Parser and formatter run in the browser. No local save; no desktop app.

## What it does

- **Boolean parser** — Precedence: `NOT` > `AND` > `OR`. Supports parentheses and quoted phrases (`"heart failure"`). Infix `NOT` is allowed: `A NOT B` is treated as `A AND NOT B`.
- **Formatter** — Converts the parsed query to the chosen database’s style (operator tokens, phrase quoting). Unmatched `(` are auto-closed at the end; the UI shows how many were added.
- **Author & year** — Optional Author and Year from–to fields; the app appends database-specific syntax (e.g. PubMed `[au]` and `[dp]`, Scopus `AUTHOR()` and `PUBYEAR`, Web of Science `AU=` and `PY=`).
- **Hints** — Collapsible “Syntax hints” panel shows per-database guidance for boolean, author, and year.
- **Preview & copy** — Formatted query is shown in a read-only area with a “Copy to clipboard” action.

## Project structure

```
querybridge/
  src/
    lib/
      queryEngine.ts   # Parser + formatter + DB rules
      queryEngine.test.ts
    App.tsx            # Single-screen UI
    main.tsx
    index.css           # Tailwind
  index.html
  package.json
  vite.config.ts
  tailwind.config.js
  postcss.config.js
```

## Run locally

**Prereqs:** Node.js 18+

```bash
npm install
npm run dev
```

Open the URL shown (e.g. `http://localhost:5173`). Use the app in the browser.

## Build for production

```bash
npm run build
npm run preview   # optional: serve the built app
```

Output is in `dist/`, suitable for any static host.

## Tests

```bash
npm run test
```

Runs Vitest; `src/lib/queryEngine.test.ts` covers the parser, formatter, and autoclose behavior.

## Parsing behavior (short)

- Operators: case-insensitive `AND`, `OR`, `NOT`.
- Terms: unquoted words (letters, digits, `_`, `-`, `:`, `/`, `.`) or quoted phrases `"..."` / `'...'`.
- Unmatched `(`: the app appends the needed `)` at the end and reports “X unmatched opening parenthesis(s) auto-closed.”
- Not supported: implicit AND (you must write `AND`), escape sequences inside quotes, proximity operators.

## Extending

- **More databases:** Add an entry in `src/lib/queryEngine.ts` in `DB_RULES` (keys: `and`, `or`, `not`, `phraseQuote`, `spaceAroundParens`) and ensure the key is included in `DATABASES` (derived from `Object.keys(DB_RULES)`). Update `toFriendlyDbLabel` if you want a friendly name in the dropdown.

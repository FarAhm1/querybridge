# QueryBridge (Tauri + React + TypeScript)

Desktop app to create, format, preview, and save boolean search queries for PubMed, Scopus, ScienceDirect, and Web of Science.

Frontend: React + TypeScript + Vite
Backend/runtime: Tauri (Rust)
Storage: local JSON files copied to your OS app data directory on first run

What you get:
- Robust boolean parser (parentheses and operator precedence: NOT > AND > OR)
- Formatter with per-database rules (AND/OR/NOT tokens and phrase quoting)
- Save/load queries to a JSON file
- Preview and copy formatted queries

## Project structure

```
querybridge/
  src/
    components/
      QueryEditor.tsx        # Create/format/copy/save
      SavedQueries.tsx       # List, load, delete
      Preview.tsx            # Rule preview + formatted output
    lib/ipc.ts               # Tauri invoke wrappers
    store/useQueryStore.ts   # Zustand app state & actions
    types.ts                 # Shared TS types
    App.tsx / App.css        # App layout
    main.tsx / index.css     # Vite/React bootstrap
  src-tauri/
    src/
      main.rs                # Tauri commands + setup
      parser.rs              # Boolean query parser -> AST
      formatter.rs           # AST -> DB-specific string
      models.rs              # Rust data models
      util.rs                # JSON IO and data-dir helpers
    resources/
      academic_database_query_rules.json # Preferred rules (authoritative)
      user_queries.json                   # Default saved queries
    Cargo.toml               # Rust deps
    tauri.conf.json          # Tauri v2 config
    build.rs                 # Tauri build script
  package.json               # NPM scripts + web deps
  vite.config.ts             # Vite config
  tsconfig*.json             # TS configs
```

## Run in development

Prereqs:
- Rust toolchain (stable) and a recent Node.js
- Install Rust if you don't have it yet (macOS/Linux):
  - `curl --proto '=https' --tlsv1.2 -sSf https://sh.rustup.rs | sh`
  - Ensure `~/.cargo/bin` is on your PATH (add `export PATH="$HOME/.cargo/bin:$PATH"` to your shell rc)
- Tauri tooling: `npm i` (installs `@tauri-apps/cli` locally)

Commands:
- Clean install deps (fixes broken .bin shims): `rm -rf node_modules && npm ci`
- Start desktop app: `npm run tauri:dev`

This will run Vite dev server and launch the Tauri window pointing at it. The app will copy default JSON files to your OS app data directory on first run.

## Build packages

Create installable bundles for Windows/macOS/Linux:

```
npm run tauri:build
```

Notes:
- macOS: code signing is optional for local builds; required for distribution. Adjust `tauri.conf.json` if needed.
- Windows: ensure Visual Studio C++ Build Tools are installed.
- Linux: ensure system dependencies for Tauri GTK/WebKit are present.

Artifacts are created under `src-tauri/target/release/` and `src-tauri/target/release/bundle/*`.

## How it works

1) Parser (Rust)
- Grammar: `expr := or; or := and (OR and)*; and := unary (AND unary)*; unary := (NOT)* primary; primary := TERM | '(' expr ')'`.
- Quoted phrases are preserved; unquoted tokens become `Term` nodes.

2) Formatter (Rust)
- Converts AST to string using DB-specific rules (tokens for `AND`/`OR`/`NOT`, whether to quote phrases, parentheses spacing).
- Precedence-aware printing ensures minimal parentheses.

3) Data files
- Rules: the app uses a single, authoritative rules file:
  - `academic_database_query_rules.json` (authoritative): a descriptive, academic‑style schema listing boolean operators and guidance per database. The backend converts it at runtime into the minimal rules the formatter needs.
- Saved queries: `user_queries.json`.
- Both live in `src-tauri/resources` and are copied into your OS app data dir on first run. You can edit the copies in the data dir later without rebuilding the app.

4) Frontend flow
- `src/lib/ipc.ts` wraps Tauri `invoke` calls.
- `src/store/useQueryStore.ts` centralizes app state and calls IPC.
- `QueryEditor` lets you pick a database, type a query, format it, copy, and save. It shows friendly database names (e.g., "Web of Science") derived from the rules file, and includes a "Reload rules" button to re-read `academic_database_query_rules.json` at runtime.
- `SavedQueries` loads/deletes saved entries.
- `Preview` is a tabbed panel:
  - Preview tab: shows current DB tokens/quotes and the main formatted output. It also offers a "Compare across databases" section where you can check other databases and see their formatted outputs side-by-side. Saving remains per single database (the one selected in the editor) to avoid schema changes.
  - Helper tab: shows human-friendly guidance for the selected database pulled directly from `academic_database_query_rules.json`—boolean operators, phrase searching note, truncation/wildcards/proximity hints, and common field-search examples.

## Interpretations and parsing behavior

- Operator precedence: `NOT` > `AND` > `OR`.
- Infix NOT is supported and interpreted as `AND NOT`:
  - `A NOT B` ≡ `A AND NOT B`
  - Example: `A NOT B OR C` ≡ `(A AND NOT B) OR C`
- Parentheses are honored and can be nested arbitrarily.
- Auto-close of unmatched `(`:
  - If the input has more `(` than `)`, the backend will retry parsing after appending the minimal number of `)` to the end.
  - Quotes are respected while counting; parentheses inside quotes are ignored.
- Quoted phrases are preserved by the parser; the formatter will quote terms that contain whitespace using the per‑DB `phrase_quote` setting.
- Term tokenization: unquoted terms may include letters, digits, `_`, `-`, `:`, `/`, and `.`.
- Not implemented (by design): implicit `AND` (you must type `AND`), escape sequences inside quoted phrases, proximity operators.

## Example: calling Tauri commands from the frontend

```
// src/lib/ipc.ts
import { invoke } from '@tauri-apps/api/core'
export async function formatQuery(db: string, raw: string): Promise<string> {
  return await invoke('format_query', { db, raw })
}

// In a component or store
const formatted = await formatQuery('pubmed', '(heart OR cardiac) AND surgery')
```

## JSON formats

`academic_database_query_rules.json` (authoritative; converted at runtime):

```
{
  "PubMed": {
    "boolean_operators": ["AND", "OR", "NOT"],
    "phrase_searching": "Use double quotes",
    "truncation": { "symbol": "*" },
    "nesting": "Supports parentheses"
  },
  "Scopus": {
    "boolean_operators": ["AND", "OR", "AND NOT"],
    "phrase_searching": "Use double quotes"
  },
  "WebOfScience": {
    "boolean_operators": ["AND", "OR", "NOT"],
    "phrase_searching": "Use double quotes"
  }
}
```

Notes on conversion at runtime:
- Operators: we derive `and`, `or`, and `not` tokens from `boolean_operators`. If the list includes `AND NOT`, we still use `NOT` as the unary token; the parser already interprets `A NOT B` as `A AND NOT B`.
- Phrase quotes: if `phrase_searching` mentions single quotes, we use `'`; otherwise we use `"`.
- Parentheses spacing: defaults to `false`.

## Helper and multi-database compare

- Helper tab data source: The Helper tab reads the raw `academic_database_query_rules.json` and renders guidance specific to the selected database (operator list, phrase searching guidance, truncation symbol, wildcards, proximity, and field examples). This is read-only UI help; formatting still uses the converted minimal rules (tokens + quoting) to render queries.
- Compare across databases: On the Preview tab, select additional databases to instantly render your current query for each one. This is great for spotting token differences (e.g., `AND NOT` guidance) or quote differences. The main editor selection remains the authoritative DB used when saving queries.

`user_queries.json`:
```
[
  { "id": "example-1", "name": "Cardio sample", "database": "pubmed", "raw": "(\"heart failure\" OR cardiac) AND (surgery NOT pediatric)" }
]
```

## Suggested unit tests

Rust (already included as examples inside `parser.rs` and `formatter.rs`):
- Parser: nested parentheses, NOT binding, precedence (`a AND b OR c` should be `(a AND b) OR c`).
- Formatter: parentheses insertion correctness, phrase quoting.

React:
- Install dev deps: `npm i -D vitest @testing-library/react @testing-library/user-event jsdom`
- Example tests:
  - `useQueryStore` formats given a DB + raw string (mock `ipc.formatQuery`).
  - `QueryEditor` renders databases from store and triggers `formatNow` on click.
  - `SavedQueries` deletes an item and calls `ipc.saveQueries` with updated list.

## Testing

Backend (Rust):

```
cd src-tauri
cargo test
```

Frontend (React):

```
npm run test
```

Notes:
- Frontend tests run under JSDOM and mock the Tauri IPC layer.
- See tests under `src/**/*.test.ts(x)` for examples.

## Notes & extensibility

- To support more databases, add entries to `academic_database_query_rules.json` and restart the app (or implement a rules refresh action). The formatter is table-driven.
- If you need field tags (e.g., PubMed `[tiab]`) or proximity operators, extend the tokenizer/AST to include them and add corresponding formatting rules.
- The app stores data under your OS app data dir (Tauri `app_data_dir`). Use the menu DevTools in dev to locate it, or print the path via a temporary command if needed.
- If you previously launched the app, your data dir already has copies of `academic_database_query_rules.json` and `user_queries.json`. Updating the versions in `src-tauri/resources` will not overwrite existing data dir files. To pick up the new Cardio sample or rules edits, either use the "Reload rules" button (for rules) or delete the data dir `user_queries.json` to let the app re-seed it on next run.

### Troubleshooting
- Error: `failed to run 'cargo metadata' ... No such file or directory` → Install Rust (rustup) and ensure `cargo` is on PATH; restart your IDE/terminal.
- Error: `Cannot find module '.../node_modules/dist/node/cli.js' from .bin/vite` → Your local npm bin shim is broken. Use the provided scripts (they call Vite via its explicit path) or run `rm -rf node_modules && npm ci` to regenerate.

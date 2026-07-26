# Code Lens — Finish Unfinished Repo → Live App + Upgrades

## Goal

Ship a **live working** Code Lens app (not a mock demo): finish the unfinished Next.js repo, enforce real xAI `grok-4.5` Responses API calls server-side only, then implement product upgrades in order (parallel panels → apply/diff/download → history → multi-file → GitHub import).

## Locked decisions

| Topic | Decision |
|---|---|
| Starting point | **Finish existing unfinished repo** — do not greenfield rewrite |
| UI stack | **Keep existing custom dark CSS** (`app/globals.css` + components). No Tailwind/shadcn migration |
| Package manager | npm |
| v1 analyze scope | **Selected file required** — disable Analyze until a file is selected; remove whole-codebase analyze path from v1 UX |
| Model | `grok-4.5` via `POST https://api.x.ai/v1/responses` |
| API key | `XAI_API_KEY` server-only; preflight refuse if missing |
| Mocking | **Forbidden** as success path — real API only; clear errors on failure |
| Naming | Product: "Code Lens". UI may say grok-4.5 / xAI. No invented product names |
| Scope after v1 | v1.1 → v1.2 → v1.3 → v1.4 → v1.5 in order; each phase keeps security invariants |

## Current repo state (audit)

**Present and mostly wired:**

- Next.js App Router shell: `app/layout.tsx`, `app/page.tsx`, `app/globals.css`, `app/api/analyze/route.ts`
- Server helper: `lib/grok.ts` (Responses API, extract `output_text` / content array, sanitize errors)
- Parse ladder: `lib/parse-response.ts`
- Client: DropZone, FileTree, CodeViewer, TaskToggles, SampleLoader, ResultsPanel, CodeBlock
- Upload filters/caps: `lib/upload.ts`, language map: `lib/language.ts`
- Samples: `lib/samples.ts` (3 samples; names differ slightly from original prompt — OK to keep or align)
- Preflight: `scripts/check-api-key.js` wired in `dev` / `start`
- `.env.example`, `.gitignore` (env files ignored)

**Gaps / unfinished (must fix for live v1):**

1. **No `node_modules`** — deps not installed; app cannot run
2. **README empty** — only `# CodeLens`
3. **Whole-repo analyze still in UX** — `FileTree` "Entire codebase", `page.tsx` multi-file body, `CodeViewer` multi-file empty state, API accepts `files[]`
4. **Analyze enabled with files but no selection** — button checks `files.length`, not `selectedFile`
5. **No 60s AbortController timeout** in `callGrok`
6. **No `import "server-only"`** on `lib/grok.ts` (add `server-only` package)
7. **Upload path filters incomplete** — does not skip `node_modules/`, `.git/`, `dist/`, `build/`, `.next/`; empty files not explicitly skipped; caps differ slightly (80 files vs 100)
8. **Error response shape** — API returns flat `{ ok, error: string }` not structured `{ error: { code, message, status?, rawText? } }` (client already handles string; harden both sides)
9. **Task ids** — codebase uses camelCase (`fixBugs`) vs original snake (`fix_bugs`); **keep camelCase** end-to-end (already consistent client/server/prompt)
10. **Missing dismissible notices** — notices render but no dismiss
11. **No retry CTA** on API errors
12. **Parse error** — CodeBlock copy exists; ensure "Copy raw output" is obvious

## Out of scope

- Auth, multi-user, database persistence
- Writing files back to disk from the browser (downloads only)
- Mocks / fake success responses
- Rewriting UI to Tailwind/shadcn

---

## Phase 0 — Make v1 live (finish unfinished repo)

### 0.1 Install and baseline

- `npm install`
- Add dependency: `server-only`
- Confirm TypeScript paths (`@/*`) and Next 15 build config
- Do **not** add Tailwind/shadcn

### 0.2 Security & Grok helper hardening (`lib/grok.ts`)

- Add `import "server-only"` at top
- Wrap `fetch` in **AbortController** with **60s** timeout → throw `GrokError` with safe timeout message (map to `upstream_timeout` at route)
- Keep dual text extraction: `output_text` then `output[].content[]` where `type === "output_text"`
- Never log or return API key; keep sanitize of `xai-…` / Bearer tokens
- Ensure model body: `{ model: "grok-4.5", input, temperature: 0.2 }` (or drop temperature if live docs conflict — prefer live docs, keep model + input)

### 0.3 API route (`app/api/analyze/route.ts`)

- **Require single-file path only for v1:**
  - Validate: non-empty `code`, `filename`/`language`, non-empty `tasks`
  - Reject unknown task ids with 400
  - Cap `code` at 200_000 chars
  - **Remove or ignore** multi-file `files[]` handling for v1 success path (return 400 if client sends only multi-file without selected code, or strip dead code after client stops sending it)
- Structured error JSON preferred:

```ts
{
  ok: false,
  error: {
    code: "missing_api_key" | "bad_request" | "upstream_http" | "upstream_timeout" | "parse_error" | "unknown",
    message: string,
    status?: number,
    rawText?: string  // parse_error only
  }
}
```

- Keep backward-compatible client parsing: accept both string `error` and object `error` during transition, then standardize client on object
- Success: `{ ok: true, data: AnalysisResult, requestedTasks, missingTasks }` — align field name (`data` vs `result`); pick **one** and update client (`data` preferred per original spec, or keep `result` if less churn — **prefer keep `result`** to minimize breakage)

### 0.4 Client analyze UX (`app/page.tsx`)

- Enable Analyze only when: `selectedFile != null` && `enabledTasks.length >= 1` && `!loading`
- Always POST only selected file payload:

```ts
{ code, language, filename: path, tasks: enabledTasks }
```

- Remove multi-file request branch
- Inline error if somehow triggered without selection: "Select a file to analyze"
- Map API errors to UI safely (message + optional status); setup text for missing key
- Loading: button "Analyzing…", results skeletons/spinner (existing OK for v1)

### 0.5 File tree / viewer

- **Remove** "Entire codebase" row from `FileTree`
- Auto-select single uploaded file (already selects `next[0]`)
- `CodeViewer`: placeholder "Select a file or load a sample" when nothing selected; drop multi-file empty copy

### 0.6 Upload filters (`lib/upload.ts` + `lib/language.ts`)

Enforce:

- Allow list of source extensions (align with existing EXT_MAP / TEXT_EXTENSIONS; tighten unknown-ext skip — already mostly correct)
- Skip paths containing: `node_modules/`, `.git/`, `dist/`, `build/`, `.next/`
- Skip empty files after read
- Caps: max file **200 KB**, total **2 MB**, max files **100** (adjust constants; currently 80 / 200KB / 2MB)
- Dismissible banner for skip/truncate counts

### 0.7 Samples

- Keep three samples; optional rename to match original (`sum.js`, `average.py`, `formatName.ts`) — **not required** if content quality is good
- Loading sample clears results, sets single file, selects it (already does)

### 0.8 Results / copy / states

- Panels only for requested tasks; soft missing-task messages (already)
- Code blocks + Copy (already via `CodeBlock`)
- Parse error: message + raw + copy
- API error: safe message + status; retry button calling `runAnalyze` again
- Never crash on bad model output

### 0.9 README

Replace stub with:

1. Prerequisites (Node 20+, xAI key)
2. `export XAI_API_KEY="xai-..."` from https://console.x.ai (or `.env.local`)
3. `npm install` && `npm run dev`
4. Open localhost URL
5. Demo path: load JS sample → all tasks → Analyze → panels or graceful error
6. Security: key server-only; browser only hits `/api/analyze`

### 0.10 v1 acceptance (must pass before upgrades)

1. No key → `npm run dev` fails preflight with setup message
2. With key → app starts; load sample 1; Analyze all tasks
3. Network: browser calls only same-origin `/api/analyze`, never `api.x.ai`
4. Success panels **or** non-crashing parse error with copy raw **or** clear upstream error (no secrets)
5. Upload tiny binary / oversize → skip messaging
6. Spot-check: no `XAI_API_KEY` in client bundle / HTML / response bodies
7. Analyze disabled until file selected; no whole-repo path

**Stop gate:** Do not start v1.1 until Phase 0 acceptance passes with real API.

---

## Phase 1 — v1.1 Streaming / progressive results (parallel panels)

**Problem:** One monolithic wait feels slow.

**Design (reliable demo approach):**

- Client fires **one request per enabled task in parallel** to existing `POST /api/analyze` with `tasks: [singleTask]`
- Each result panel has independent `loading | success | error` state
- Optional: add `POST /api/analyze/task` alias later — not required if single-task array works

**UI:**

- Independent spinners per panel
- Partial success: 2/4 OK still render; failed panels show individual errors
- Abort in-flight on Clear / new Analyze / new sample (AbortController per request or shared generation token)

**Validation:**

- Sample → Analyze → panels populate at different times
- Force one task failure (e.g. invalid only if testable) still shows others

---

## Phase 2 — v1.2 Apply fix / download tests + diff

**Design:**

- On `bug_fixes.fixed_code`:
  - **Copy** (exists)
  - **Download fixed file** (same filename as selected)
  - **View diff** vs original selected content — add small lib `diff`; unified or side-by-side simple render
- On `tests.code`:
  - **Copy**
  - **Download** as language-appropriate test filename (`*.test.js` / `*.test.ts` / `test_*.py`)
- Browser download only — never write to real FS

**Deps:** `diff` (+ types if needed)

**Validation:** Sample with off-by-one → downloadable fixed file; diff shows loop bound change

---

## Phase 3 — v1.3 Analysis history

**Design:**

- `localStorage` key `codelens.history.v1`
- Last **20** runs: `{ id, timestamp, filename, language, tasks[], result | error, codeHash, code? }`
- Store full code only if &lt; 100KB; else hash + filename
- UI: History drawer — re-open read-only result or re-run
- Clear history control
- QuotaExceeded: drop oldest; never crash

**Validation:** Run two samples; refresh; both listed

---

## Phase 4 — v1.4 Multi-file / repo summary

**Only after selected-file v1 is solid.**

**Design:**

1. **Repo mode** toggle (off by default)
2. Caps when on: max **8** files, **400 KB** total code sent; prefer entrypoints (`main.*`, `index.*`, `app.*`, `src/**`) then smaller size
3. Prompt: bundled with `// FILE: path` separators (or two-step later)
4. Results: **Repo summary** panel + optional per-file notes if model returns them
5. Over cap banner: "Analyzing N of M files (size cap)"; allow manual include/exclude if simple
6. Still no binaries; still server-only API
7. Re-introduce multi-file API path carefully behind repo mode only

**Validation:** Small multi-file folder; repo mode summary without timeout on happy path

---

## Phase 5 — v1.5 GitHub import

**Design:**

- UI: public repo URL + optional path prefix
- `POST /api/github/import` server route:
  - GitHub REST API for public trees
  - Optional `GITHUB_TOKEN` server env for rate limits
  - Same extension/path filters; caps files/size; return virtual file list to client
- Never expose tokens to client
- Clear errors: rate limit, huge repo, private unsupported without token

**Validation:** Import tiny public repo path → file tree populates → analyze one file

---

## Data flow (v1)

```
Browser File API / samples
  → in-memory CodeFile[]
  → user selects one file + tasks
  → POST /api/analyze { filename, language, code, tasks }
      → lib/grok.ts → api.x.ai/v1/responses (Bearer XAI_API_KEY, 60s timeout)
      → extract output text
      → parse-response ladder
  → { ok, result | error }
  → Results panels / error UI
```

## Failure modes

| Failure | User-visible behavior |
|---|---|
| Missing `XAI_API_KEY` | Dev won't start; runtime → setup instructions |
| Upstream 4xx/5xx | Status + safe message; retry |
| Upstream timeout (60s) | Timeout message; retry |
| Non-JSON model output | Parse error + Copy raw |
| Partial JSON keys | Soft missing-task messages |
| Oversize upload | Skip/truncate banner |
| No file selected | Analyze disabled + hint |
| Network drop | Fetch error panel |
| History quota | Drop oldest |
| GitHub rate limit | Clear error, suggest token |

## Risks

- **Model schema drift** — strict JSON instruction + parse ladder + raw fallback
- **Cost/timeouts** — v1 single-file + caps; multi-file phase stricter caps
- **Key leakage** — `server-only`, no key in responses, preflight, client never imports grok
- **xAI response shape** — dual extraction path
- **Folder upload quirks** — existing webkitdirectory + drag walkEntry

## Implementation order

1. `npm install` + add `server-only`
2. Harden `lib/grok.ts` (server-only, 60s timeout)
3. Tighten upload path filters + caps; dismissible notices
4. Remove whole-codebase UX; require selected file; fix Analyze enablement
5. Align API validation/errors with client
6. README + retry CTA polish
7. Run v1 acceptance with real `XAI_API_KEY`
8. **Gate** → v1.1 parallel per-task panels
9. v1.2 diff + downloads
10. v1.3 history drawer
11. v1.4 repo mode
12. v1.5 GitHub import

## Validation plan

**v1 (&lt; 1 min):**

1. `export XAI_API_KEY=... && npm run dev`
2. Sample 1 → Analyze all tasks
3. Confirm panels or graceful error
4. Network tab: only `/api/analyze`

**Later phases:** use per-phase validation bullets above.

## Open questions

None material. Task id style stays camelCase as implemented. UI stays custom CSS. If xAI docs differ on response fields at implement time, follow live docs while keeping dual extraction.

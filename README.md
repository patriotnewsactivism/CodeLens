# Code Lens

Drop in source files (or load a sample), pick analysis tasks, and run **live** xAI **grok-4.5** analysis via the Responses API. The API key never leaves the server.

## Prerequisites

- **Node.js 20+**
- An xAI API key from [https://console.x.ai](https://console.x.ai)

## Setup

```bash
# 1. Install dependencies
npm install

# 2. Set your API key (shell)
export XAI_API_KEY="xai-..."

#    or create .env.local in the project root:
#    XAI_API_KEY=xai-...

# 3. Start the app
npm run dev
```

Open the printed localhost URL (usually http://localhost:3000).

`npm run dev` / `npm start` **refuse to start** if `XAI_API_KEY` is missing.

Optional for GitHub import rate limits:

```bash
export GITHUB_TOKEN="ghp_..."   # or fine-grained PAT
```

## Demo path (&lt; 1 minute)

1. Click sample **JS off-by-one**
2. Leave all four tasks on (Explain, Fix Bugs, Generate Tests, Suggest Improvements)
3. Click **Analyze**
4. Watch result panels populate independently (parallel per-task calls)
5. Optional: **View diff** / **Download fixed file** on bug fixes; **Download** on tests
6. Open **History** after a refresh — last runs persist in `localStorage`

## Features

| Feature | Description |
|---|---|
| Selected-file analyze | Analyze is disabled until a file is selected (unless Repo mode) |
| Parallel panels | Each enabled task calls `/api/analyze` independently |
| Upload filters | Source extensions only; skips `node_modules`, `.git`, `dist`, `build`, `.next`; 200 KB / 2 MB / 100 file caps |
| Samples | Three built-in demos (JS / Python / TypeScript) |
| Diff + download | Fixed code diff vs original; download fixed file and tests |
| History | Last 20 runs in `localStorage` (`codelens.history.v1`) |
| Repo mode | Multi-file summary (max 8 files / 400 KB, entrypoint preference) |
| GitHub import | Public repo URL → virtual file tree via server route |

## Security

- Browser calls **only** same-origin `/api/analyze` and `/api/github/import`
- `XAI_API_KEY` and optional `GITHUB_TOKEN` are **server-only**
- `lib/grok.ts` must never be imported from client components
- Errors are sanitized (no raw keys in responses)

## Scripts

```bash
npm run dev      # preflight key check + next dev
npm run build    # production build
npm start        # preflight key check + next start
npm run check-key
```

## API

`POST /api/analyze`

```json
{
  "filename": "sumRange.js",
  "language": "javascript",
  "code": "...",
  "tasks": ["explain", "fixBugs", "generateTests", "suggestImprovements"],
  "repoMode": false,
  "files": []
}
```

Success: `{ "ok": true, "result": { ... }, "requestedTasks": [...], "missingTasks": [...] }`  
Error: `{ "ok": false, "error": { "code": "...", "message": "...", "status?": 502, "rawText?": "..." } }`

`POST /api/github/import` — `{ "url": "https://github.com/owner/repo", "pathPrefix?": "src" }`

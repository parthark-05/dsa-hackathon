# Stacktrace — Syntax Analyzer Frontend

Vite + React frontend for the stack-based syntax validator. The validation algorithm remains in the C backend. This app displays the backend's ordered operation trace and does not reimplement validation in JavaScript.

## Run locally

```sh
npm install
npm run dev
```

Preset chips load fixed demo trace fixtures so the visual playback works before the backend is available. Editing a snippet and selecting **Run analyzer** sends it to the C service. Set `VITE_BACKEND_URL` in `.env.local` if the service is not at `http://localhost:8080`.

## C service contract

The Vite development server proxies `POST /api/validate` to the C backend. Request:

```json
{ "code": "const x = { items: [1, 2] };" }
```

Response follows the frontend blueprint:

```json
{
  "isValid": true,
  "metrics": { "totalSteps": 4, "maxStackDepth": 2, "executionTimeMs": 0.2 },
  "error": null,
  "trace": [
    { "step": 1, "action": "PUSH", "char": "{", "line": 1, "col": 11, "stackSnapshot": ["{"] },
    { "step": 2, "action": "PUSH", "char": "[", "line": 1, "col": 20, "stackSnapshot": ["{", "["] },
    { "step": 3, "action": "POP", "char": "]", "line": 1, "col": 24, "stackSnapshot": ["{"] },
    { "step": 4, "action": "POP", "char": "}", "line": 1, "col": 26, "stackSnapshot": [] }
  ]
}
```

Each trace entry's `stackSnapshot` is the stack after that operation. The UI uses `PUSH`, `POP`, and `ERROR` for color and animation. For magnetic pairing arcs, add the same `pairId` to each matched opener/closer trace event. This is metadata from the C backend, not front-end parsing. Error payloads should include `type`, `message`, `line`, `column`, and, when known, `expected` and `found`.

## Frontend modules

- `src/components/Landing.jsx`: GSAP scroll-pinned story, parallax brackets, animated mismatch preview.
- `src/components/AnalyzerWorkspace.jsx`: split workspace, editor, trace controls, diagnostics, and complexity HUD.
- `src/components/CodeEditor.jsx`: CodeMirror syntax highlighting, active scan line, error mark, and bracket-pair overlay.
- `src/components/StackTower.jsx`: animated 3D LIFO stack view driven by trace snapshots.
- `src/data/demoTraces.js`: static presentation fixtures only; no validation algorithm.

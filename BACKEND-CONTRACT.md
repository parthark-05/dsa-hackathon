# C analyzer to Vite frontend contract

The frontend sends source to `POST /api/validate` as JSON:

```json
{ "code": "const data = { items: [1, 2] };" }
```

Return an ordered trace so the UI can replay the actual C stack operations:

```json
{
  "isValid": true,
  "metrics": { "totalSteps": 4, "maxStackDepth": 2, "executionTimeMs": 0.2 },
  "error": null,
  "trace": [
    { "step": 1, "action": "PUSH", "char": "{", "line": 1, "col": 14, "stackSnapshot": ["{"] },
    { "step": 2, "action": "PUSH", "char": "[", "line": 1, "col": 23, "stackSnapshot": ["{", "["] },
    { "step": 3, "action": "POP", "char": "]", "line": 1, "col": 27, "stackSnapshot": ["{"] },
    { "step": 4, "action": "POP", "char": "}", "line": 1, "col": 29, "stackSnapshot": [] }
  ]
}
```

## Field expectations

- `isValid`: boolean final result.
- `metrics.totalSteps`: number of bracket operations emitted in `trace`.
- `metrics.maxStackDepth`: maximum stack size reached.
- `metrics.executionTimeMs`: elapsed analyzer time, if available.
- `error`: `null` on success. On failure include `type`, `message`, `line`, `column`, `expected`, and `found` when known.
- `trace`: one event per opening bracket push, matching closer pop, or error. `stackSnapshot` is the stack **after** that event.
- `action`: exactly `PUSH`, `POP`, or `ERROR` so the UI can color and animate the event.
- `line` and `col`: 1-based source position.
- `pairId` (recommended): return the same identifier on the PUSH and matching POP. This lets the UI draw pair arcs without re-running bracket validation in JavaScript. Unmatched events can omit it.

The Vite dev server proxies `/api` to `VITE_BACKEND_URL` (default `http://localhost:8080`). The C service can expose this HTTP endpoint directly; the frontend does not contain a second validator.

# SPEC.md — C Code Execution Analyzer & Syntax Validator (Backend Specification)

## 1. System Architecture & Safety Boundaries
- **Core Rule:** All syntax validation, nesting checks, and call-stack tracing are performed in compiled C (`./src/c/analyzer`, built with `gcc -O2 -Wall -Wextra`). No LLM or external parser library is used.
- **HTTP Transport:** Node.js HTTP server (`server/index.js`, default `http://localhost:3000`) exposing `POST /api/analyze` and `GET /api/health` with CORS headers enabled for frontend integration.
- **Execution Safety:**
  - `./src/c/analyzer` is invoked with `spawnSync('./src/c/analyzer', [], { input: code, timeout: 2000, maxBuffer: 5 * 1024 * 1024, encoding: 'utf8' })`.
  - User code is never passed through a shell (`exec`).
  - Maximum payload size: `100 KB` (`100 * 1024` bytes of `code`).
  - Execution timeout: `2000 ms`.

---

## 2. Three-Pass C Engine Specification (`src/c/analyzer.c`)

### A. Explicit Stack Structs
Implemented with explicit `top` management and `initStack`, `isEmpty`, `isFull`, `push`, `pop`, `peek`:
- `DelimiterStack` (cap `1024`): `{ char symbol; int line; int col; }`
- `ControlStack` (cap `1024`): `{ int kind; int braceDepth; int hasElse; ... }` (`KIND_IF`, `KIND_FOR`, `KIND_WHILE`, `KIND_SWITCH`)
- `CallStack` (cap `256`): `{ char funcName[64]; int line; int depth; }`
- Fixed output arrays: `SyntaxStep` (cap `4096`), `CallStackStep` (cap `2048`), `ErrorItem` (cap `256`).

### B. Pass 1 — State-Machine Lexer ($O(n)$)
States: `LEX_NORMAL`, `LEX_STRING`, `LEX_CHAR`, `LEX_LINE_COMMENT`, `LEX_BLOCK_COMMENT`.
- Inside `LEX_STRING` and `LEX_CHAR`, `\` + next char advances by 2 so escaped quotes (`\"`, `\'`, `\\`) never close literals early.
- Brackets and keywords inside strings, chars, and comments are ignored.
- Emits tokens `{ type, lexeme, line, col }` for `(`, `)`, `{`, `}`, `[`, `]`, `;`, identifiers, and keywords (`if`, `else`, `for`, `while`, `switch`, `return`, `int`, `void`, `char`, `float`, `double`, `sizeof`).

### C. Pass 2 — Dual-Stack Syntax & Nesting Validator
- **Delimiter Stack:** Tracks `(`, `{`, `[` vs `)`, `}`, `]`. Records `UNEXPECTED_CLOSING`, `MISMATCHED_DELIMITER`, and `UNCLOSED_DELIMITER` at EOF, plus `syntaxSteps` (`stackType: "DELIMITER"`).
- **Control-Flow Stack:** Tracks `if`, `for`, `while`, `switch` (`PUSH` / `POP` with `stackType: "CONTROL"`). Verifies `else` matches an active `if` at the current scope with `hasElse == 0`; otherwise records `ORPHAN_ELSE`.

### D. Pass 3 — Call Stack Execution Simulator
- Identifies C function definitions (`<type> <name>(...) {`) and calls (`<name>(...)`, excluding keywords).
- Starts trace at `main` (or first defined function).
- Emits `CALL_PUSH` on call entry and `RETURN_POP` on return or closing `}`.
- Caps call depth at `64` and `callStackSteps` at `2048`.

---

## 3. HTTP & JSON Contract

### Endpoints
- `GET /api/health` -> `200 OK`: `{ "status": "ok", "analyzer": "./src/c/analyzer" }`
- `OPTIONS /api/analyze` -> `204 No Content` (CORS preflight)
- `POST /api/analyze`:
  - Request JSON: `{ "code": "<C source string>" }`
  - `200 OK`: Exact `AnalysisResult` JSON emitted by `./src/c/analyzer`.
  - `400 Bad Request`: `{ "error": "..." }` if JSON is malformed, `code` is missing/not a string, or `code` exceeds `100 KB`.
  - `500 Internal Server Error`: `{ "error": "...", "details": "..." }` if binary exits non-zero, times out, or emits invalid JSON.

### `AnalysisResult` JSON Schema
```json
{
  "isValid": false,
  "summary": {
    "totalLines": 10,
    "tokensScanned": 34,
    "maxBracketDepth": 2,
    "maxControlDepth": 1,
    "maxCallDepth": 2,
    "timeComplexity": "O(n)",
    "spaceComplexity": "O(n)"
  },
  "errors": [
    {
      "type": "MISMATCHED_DELIMITER",
      "message": "Expected '}' to match '{' at line 1, col 12, but found ')'",
      "line": 4,
      "col": 3,
      "expected": "}",
      "found": ")"
    }
  ],
  "syntaxSteps": [
    {
      "stepIndex": 0,
      "line": 1,
      "col": 10,
      "action": "PUSH",
      "symbol": "(",
      "stackType": "DELIMITER",
      "reason": "Pushed '(' onto delimiter stack",
      "stackSnapshot": [
        { "symbol": "(", "line": 1, "col": 10 }
      ],
      "isError": false
    }
  ],
  "callStackSteps": [
    {
      "stepIndex": 0,
      "line": 1,
      "action": "CALL_PUSH",
      "functionName": "main",
      "callStackSnapshot": ["main()"],
      "note": "Entered main() at line 1"
    }
  ]
}
```
Allowed `errors[].type`: `"UNEXPECTED_CLOSING"`, `"MISMATCHED_DELIMITER"`, `"UNCLOSED_DELIMITER"`, `"ORPHAN_ELSE"`.

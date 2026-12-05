# SPEC.md — C Code Execution Analyzer & Syntax Validator (Full Specification)

## 1. System Architecture & Boundaries
- **Target Problem:** Lightweight C syntax validator and execution analyzer built **in C using stacks** over an HTTP endpoint.
- **Core Rule:** All syntax validation, nesting checks, and call-stack tracing must be executed by a compiled C binary (`./src/c/analyzer`, built with `gcc -O2 -Wall -Wextra`). No LLM or AI model may be used for syntax validation or execution tracing.
- **Transport:** HTTP server (e.g., Node/Express on `http://localhost:3000`) exposing `POST /api/analyze`.
- **Execution Safety:**
  - Invoke `./src/c/analyzer` using non-shell process spawning (e.g., `spawnSync('./src/c/analyzer', [], { input: code, timeout: 2000, maxBuffer: 5 * 1024 * 1024 })`). Never interpolate raw C code into a shell string.
  - Because the analyzer performs static lexing, stack validation, and simulated call-stack tracing (rather than executing arbitrary native code), it does not run untrusted user machine code on the host.
  - Enforce a maximum input payload size (e.g., `100 KB`) and a `2000 ms` binary execution timeout.

---

## 2. Three-Pass DSA Engine Specification (`src/c/analyzer.c`)

### A. Explicit Stack Data Structures (in C)
Implement explicit stack structs with integer/index `top` management and helper functions (`initStack`, `isEmpty`, `isFull`, `push`, `pop`, `peek`):
- `DelimiterStack` (capacity e.g. `1024`): entries `{ char symbol; int line; int col; }`.
- `ControlStack` (capacity e.g. `1024`): entries `{ int kind; int braceDepth; int hasElse; }` (`kind`: `IF`, `FOR`, `WHILE`, `SWITCH`).
- `CallStack` (capacity e.g. `256`): entries `{ char funcName[64]; int line; int depth; }`.
- `SyntaxStep` array (capacity e.g. `4096`) and `CallStackStep` array (capacity e.g. `2048`), plus `ErrorItem` array (capacity e.g. `256`).

### B. Pass 1 — State-Machine Lexer (Pre-Stack Filter)
Scan raw C source character-by-character from index `0` to `len - 1` in a single pass ($O(n)$ time), tracking 1-based `line` and `col`:
- **States:**
  - `LEX_NORMAL`
  - `LEX_STRING` (`"..."`)
  - `LEX_CHAR` (`'...'`)
  - `LEX_LINE_COMMENT` (`//` until `\n` or EOF)
  - `LEX_BLOCK_COMMENT` (`/*` until `*/` or EOF)
- **Escape Handling:** Inside `LEX_STRING` and `LEX_CHAR`, if current char is `\` and a next char exists, advance by 2 (`i += 2`, `col += 2`) so escaped quotes (`\"`, `\'`, `\\`) do not prematurely close literals.
- **Filtering Rule:** Ignore brackets, braces, parentheses, and keywords inside strings, character literals, and comments so false positives do not enter the syntax stacks.
- **Emitted Tokens:** `{ type, lexeme, line, col }` for delimiters (`(`, `)`, `{`, `}`, `[`, `]`), semicolons (`;`), identifiers, and keywords (`if`, `else`, `for`, `while`, `switch`, `return`, `int`, `void`, `char`, `float`, `double`).

### C. Pass 2 — Dual-Stack Syntax & Nesting Validator
1. **Delimiter Stack (`delimiterStack`):**
   - On `(`, `{`, `[`: `push` onto `delimiterStack`, increment current depth, update `maxBracketDepth`, and append a `syntaxSteps` entry (`action: "PUSH"`, `stackType: "DELIMITER"`, `reason`, `stackSnapshot`, `isError: false`).
   - On `)`, `}`, `]`:
     - If `isEmpty(&delimiterStack)`: append `UNEXPECTED_CLOSING` to `errors` and emit a `syntaxSteps` entry with `isError: true`.
     - Else if top of `delimiterStack` does not match closing pair (`(`-`)`, `{`-`}`, `[`-`]`): append `MISMATCHED_DELIMITER` to `errors` (reporting `expected`, `found`, opening `line`/`col`, and current `line`/`col`) and emit a `syntaxSteps` entry with `isError: true`.
     - Else: `pop` from `delimiterStack` and append a `syntaxSteps` entry (`action: "POP"`, `stackType: "DELIMITER"`, `reason`, `stackSnapshot`, `isError: false`).
   - At `EOF`: while `!isEmpty(&delimiterStack)`, `pop` each remaining delimiter and append `UNCLOSED_DELIMITER` to `errors` with its opening `line` and `col`.
2. **Control-Flow Nesting Stack (`controlStack`):**
   - Push onto `controlStack` when entering `if`, `for`, `while`, or `switch` blocks; update `maxControlDepth` and record `PUSH` (`stackType: "CONTROL"`).
   - On `else`: check the active frame at the current scope; if there is no preceding `if` or `hasElse` is already `1`, append `ORPHAN_ELSE` to `errors` and emit an error step. Otherwise set `hasElse = 1`.
   - Pop from `controlStack` when leaving the corresponding block (`POP`, `stackType: "CONTROL"`).

### D. Pass 3 — C Call Stack Execution Simulator
- Collect C function definitions (`<return_type> <name>(...) {`) and function calls (`<name>(...)`, excluding control/language keywords `if`, `else`, `for`, `while`, `switch`, `return`, `sizeof`).
- Begin trace at `main` (if defined; otherwise the first defined function):
  - When a function call is entered, `push` `{ funcName, line, depth }` onto `callStack`, update `maxCallDepth`, and append a `callStackSteps` entry (`action: "CALL_PUSH"`, `functionName`, `callStackSnapshot`, `note`).
  - When a `return` statement or the closing `}` of that function is reached, `pop` from `callStack` and append a `callStackSteps` entry (`action: "RETURN_POP"`, `functionName`, `callStackSnapshot`, `note`).
  - Cap simulated recursion/call depth at `64` and `callStackSteps` at `2048` so recursive or looping inputs cannot cause infinite traces or buffer overflow.

### E. Complexity Guarantees
- **Time Complexity:** `O(n)` — single linear scan over source length `n` in the lexer and linear processing of emitted tokens/steps.
- **Space Complexity:** `O(n)` — worst-case stack and trace buffer growth proportional to input size `n` (bounded by fixed C array capacities).

---

## 3. HTTP & JSON Contract

### Endpoint
- `POST /api/analyze`
- Request JSON: `{ "code": "<C source string>" }`
- `200 OK`: Returns `AnalysisResult` JSON printed by `./src/c/analyzer`.
- `400 Bad Request`: `{ "error": "Request body must include a string 'code' field" }` or payload too large.
- `500 Internal Server Error`: `{ "error": "C analyzer binary failed, timed out, or returned malformed JSON" }` (include `stderr` snippet in logs/dev response for fast debugging).

### `AnalysisResult` Schema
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
# ANALYZER.md — C Stack Engine & Frontend Bridge Guide

## 1. Compiling & Running the C Binary Directly
```bash
gcc -O2 -Wall -Wextra -o src/c/analyzer src/c/analyzer.c
./src/c/analyzer < sample.c
```
- Reads raw C code from `stdin` (max `100 * 1024` bytes).
- Outputs a single JSON object (`AnalysisResult`) to `stdout`.
- Uses `printJsonString(const char *s)` to escape `\`, `"`, `\n`, `\r`, `\t`, `\b`, `\f`, and control characters `< 0x20`.

## 2. Explicit Stack Invariants
1. **DelimiterStack (`cap = 1024`)**:
   - Push on `(`, `{`, `[`.
   - On `)`, `}`, `]`, top of stack must match the corresponding opening symbol; otherwise record `MISMATCHED_DELIMITER` (or `UNEXPECTED_CLOSING` if empty).
   - At EOF, any remaining entries are popped as `UNCLOSED_DELIMITER`.
2. **ControlStack (`cap = 1024`)**:
   - Tracks `if`, `for`, `while`, `switch` scopes with `braceDepth` and `hasElse`.
   - `else` is valid only when immediately following a completed `if` at the same `braceDepth` with `hasElse == 0`; otherwise records `ORPHAN_ELSE`.
3. **CallStack (`cap = 256`, max trace depth `64`)**:
   - Starts at `main` (or the first defined function).
   - Emits `CALL_PUSH` on entering a call and `RETURN_POP` on return or closing `}`.
   - Recursion depth capped at `64` and `callStackSteps` capped at `2048`.

## 3. Frontend Bridge Reference
The Node backend (`server/index.js`) runs on `http://localhost:3000` (configurable via `PORT` env var) with full CORS enabled:
- **Endpoint:** `POST http://localhost:3000/api/analyze`
- **Headers:** `Content-Type: application/json`
- **Body:** `{ "code": "int main() {\n  return 0;\n}" }`
- **Vite Proxy (optional):** Forward `/api` -> `http://localhost:3000`.
- **Health Check:** `GET http://localhost:3000/api/health` -> `{ "status": "ok" }`.

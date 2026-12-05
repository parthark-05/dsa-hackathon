# PLAN.md — C Code Execution Analyzer & Syntax Validator (Backend)

## 1. Objective & Scope
Build the **backend** for the **C Code Execution Analyzer & Syntax Validator**:
- Pure C static analyzer (`src/c/analyzer.c` -> `./src/c/analyzer`) using explicit stack structs (`DelimiterStack`, `ControlStack`, `CallStack`).
- Lightweight Node.js HTTP server (`server/index.js`) exposing `POST /api/analyze` and `GET /api/health` with CORS enabled so the separate frontend team can connect directly or via proxy.
- **Scope Boundary:** Backend only (no `ui/` frontend files).

## 2. Architecture
1. **C Analyzer (`src/c/analyzer.c`)**:
   - Reads raw C source from `stdin` (up to `100 KB`).
   - **Pass 1 (Lexer):** $O(n)$ state-machine lexer filtering comments, string literals, and char literals with escape handling.
   - **Pass 2 (Dual-Stack Syntax Validator):** Validates `( )`, `{ }`, `[ ]` via `DelimiterStack` and `if`/`else`/`for`/`while`/`switch` via `ControlStack`, recording step-by-step snapshots and errors.
   - **Pass 3 (Call Stack Simulator):** Detects function definitions and calls, traces execution from `main` (or first function) using `CallStack`, capped at depth `64` and `2048` steps.
   - Prints a single strictly-escaped `AnalysisResult` JSON object to `stdout`.
2. **HTTP & CORS Bridge (`server/index.js`)**:
   - Zero-dependency Node `http` server on `PORT` (default `3000`).
   - Enforces `100 KB` max payload size and invokes `./src/c/analyzer` safely via `spawnSync` (no shell).
   - Enables CORS (`Access-Control-Allow-Origin: *`) and `OPTIONS` preflight for seamless frontend integration.

## 3. Build & Verification Gates
1. Compile `src/c/analyzer.c` with `gcc -O2 -Wall -Wextra -o src/c/analyzer src/c/analyzer.c` (zero warnings).
2. Run CLI smoke tests across valid C, string/comment traps, delimiter/else errors, and recursion, validating JSON via `node`.
3. Start `server/index.js` and verify `POST /api/analyze` (200, 400, OPTIONS) and `GET /api/health` via `curl`.

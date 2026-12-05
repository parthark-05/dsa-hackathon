# PLAN.md — C Code Execution Analyzer & Syntax Validator (C-Native + HTTP)

## 1. Objective & Constraints
- **Problem Statement:** Code Execution Analyzer and Syntax Validator — lightweight C syntax validator and execution analyzer built **in C using stacks** over an HTTP endpoint.
- **Time Budget:** 2.5 hours.
- **Grading Weight:** 15/20 marks come from understanding, explanation, presentation, and communication; 5/20 from implementation/working demo.
- **Execution Workflow:** Plan here; hand off to `agy` (and your buddy's ChatGPT session) to build and verify against `SPEC.md` and `ANALYZER.md`.

## 2. Architecture & Ownership
- **C Analyzer (`src/c/analyzer.c` -> `./src/c/analyzer`):** Pure C implementation (`gcc -O2 -Wall -Wextra`) reading C source from `stdin` and printing JSON (`AnalysisResult`) to `stdout` using explicit stack structs (`push`, `pop`, `peek`, `isEmpty`).
- **HTTP Wrapper (`server/index.js`):** Tiny Node HTTP server exposing `POST /api/analyze` (`{ "code": "..." }`) that spawns `./src/c/analyzer` via `spawnSync` with `input: code` (no shell) and returns the JSON response.
- **Frontend Visualizer (`ui/`):** Split-pane web app with C editor, live line/error highlights, animated LIFO stacks (Delimiter Stack + Call Stack), step scrubber (`Prev` / `Play` / `Next`), complexity badges ($O(n)$ time and $O(n)$ space), and 4 C presets.

## 3. 2.5-Hour Build Schedule

| Window | Core Deliverable | Verification Gate |
| :--- | :--- | :--- |
| **0:00 – 0:20** | Commit `PLAN.md`, `SPEC.md`, `ANALYZER.md`; scaffold `src/c/`, `server/`, `ui/`. | `gcc --version` and `node -v` confirmed; repo branches/folders clean. |
| **0:20 – 1:10** | Implement `src/c/analyzer.c` (Pass 1 lexer, Pass 2 Delimiter & Control stacks, Pass 3 Call Stack trace + JSON serializer). | `./analyzer < presets/valid.c` outputs valid JSON matching `SPEC.md`. |
| **1:10 – 1:40** | Build `POST /api/analyze` in `server/index.js` + connect frontend UI to live HTTP endpoint. | `curl -X POST http://localhost:3000/api/analyze` returns `200` + analyzer JSON. |
| **1:40 – 2:10** | Wire 4 C presets, step scrubber, line error highlights, and $O(n)$ complexity summary; test edge cases. | Strings (`" ) "`), comments (`// {`), mismatched brackets, and orphan `else` pass. |
| **2:10 – 2:30** | Rehearse 3-minute live demo + judge Q&A on stack invariants and lexer state machine. | Clean end-to-end walkthrough without live typing errors. |
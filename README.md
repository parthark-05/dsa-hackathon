# DSA Hackathon — Stack Syntax Analyzer

The project visualizes a 3-pass stack-based C syntax validator and call-stack tracer. The analyzer itself runs in the compiled C backend (`src/c/analyzer.c`); the web UI in [`ui/`](ui/) is served directly by [`server/index.js`](server/index.js).

## Quick Start

```bash
node server/index.js
```

Then open `http://localhost:3000` in your browser (`server/index.js` auto-compiles `src/c/analyzer.c` with `gcc` if the binary is not already built).

## Scope

The C engine validates matching and nesting for `()`, `[]`, and `{}`, tracks control-flow blocks (`if`/`else`, `for`, `while`, `switch`), and simulates runtime call-stack frames (`CALL_PUSH` / `RETURN_POP`) in $O(n)$ time and space.

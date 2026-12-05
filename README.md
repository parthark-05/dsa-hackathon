# DSA Hackathon — Stack Syntax Analyzer

The project visualizes a stack-based bracket validator. The analyzer itself belongs in the C backend; the Vite frontend presents the C service's ordered stack trace.

## Frontend

See [`frontend/README.md`](frontend/README.md) for setup and the `/api/validate` response contract. The frontend includes fixed trace fixtures for presentation demos while the C service is being developed.

## Scope

The stack validates matching and nesting for `()`, `[]`, and `{}`. The project reports bracket-related errors; it does not execute submitted code or validate a language's complete grammar.

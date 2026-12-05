# Stacktrace — C Stack Analyzer

Vite + React frontend for the bracket validator. The C service performs all analysis; the frontend only displays the ordered delimiter-stack trace.

## Run the project

Start the backend from the repository root:

```sh
node server/index.js
```

Then, in another terminal:

```sh
cd frontend
npm install
npm run dev
```

Open the exact local URL printed by Vite. The frontend uses port `5173` and will stop with a clear port-in-use error rather than silently switching to a different project. The Vite proxy forwards `/api` to `http://localhost:3000`.

Preset examples show fixed presentation traces. Select **Run analyzer** to send the source to the C backend at `POST /api/analyze`; it reads `syntaxSteps` and displays only delimiter-stack operations.

Set `VITE_BACKEND_URL` in `.env.local` only if the backend is running on another address.

'use strict';

const http = require('http');
const path = require('path');
const fs = require('fs');
const { spawnSync } = require('child_process');

const PORT = Number(process.env.PORT) || 3000;
const MAX_CODE_BYTES = 100 * 1024;
const MAX_HTTP_BODY_BYTES = 256 * 1024;
const ANALYZER_TIMEOUT_MS = 2000;
const ANALYZER_MAX_BUFFER = 5 * 1024 * 1024;

const BIN_NAME = process.platform === 'win32' ? 'analyzer.exe' : 'analyzer';
const SRC_FILE = path.resolve(__dirname, '../src/c/analyzer.c');
const ANALYZER_BIN = fs.existsSync(`./src/c/${BIN_NAME}`)
  ? `./src/c/${BIN_NAME}`
  : path.resolve(__dirname, '../src/c', BIN_NAME);
const UI_DIR = path.resolve(__dirname, '../ui');

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
};

function ensureAnalyzerBinary() {
  if (fs.existsSync(ANALYZER_BIN)) return true;
  console.log(`[startup] ${ANALYZER_BIN} not found; compiling ${SRC_FILE}...`);
  const compile = spawnSync(
    'gcc',
    ['-O2', '-Wall', '-Wextra', '-o', ANALYZER_BIN, SRC_FILE],
    { encoding: 'utf8' }
  );
  if (compile.error || compile.status !== 0) {
    console.error(
      '[startup] Failed to compile C analyzer:',
      compile.error ? compile.error.message : compile.stderr
    );
    return false;
  }
  console.log(`[startup] Compiled ${ANALYZER_BIN} successfully.`);
  return true;
}

function setCorsHeaders(res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
}

function sendJson(res, statusCode, payload) {
  const body = typeof payload === 'string' ? payload : JSON.stringify(payload);
  setCorsHeaders(res);
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(body, 'utf8'),
  });
  res.end(body);
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let totalBytes = 0;
    let settled = false;

    req.on('data', (chunk) => {
      if (settled) return;
      totalBytes += chunk.length;
      if (totalBytes > MAX_HTTP_BODY_BYTES) {
        settled = true;
        const err = new Error('Request payload exceeds maximum allowed size');
        err.statusCode = 400;
        req.destroy();
        reject(err);
        return;
      }
      chunks.push(chunk);
    });

    req.on('end', () => {
      if (settled) return;
      settled = true;
      const raw = Buffer.concat(chunks).toString('utf8');
      if (!raw.trim()) {
        const err = new Error('Request body is empty; expected JSON { "code": "..." }');
        err.statusCode = 400;
        reject(err);
        return;
      }
      try {
        resolve(JSON.parse(raw));
      } catch (_parseErr) {
        const err = new Error('Malformed JSON request body');
        err.statusCode = 400;
        reject(err);
      }
    });

    req.on('error', (err) => {
      if (settled) return;
      settled = true;
      err.statusCode = 400;
      reject(err);
    });
  });
}

async function handleAnalyze(req, res) {
  let body;
  try {
    body = await readJsonBody(req);
  } catch (err) {
    sendJson(res, err.statusCode || 400, { error: err.message });
    return;
  }

  if (!body || typeof body !== 'object' || typeof body.code !== 'string') {
    sendJson(res, 400, {
      error: "Request body must include a string 'code' field",
    });
    return;
  }

  const codeBytes = Buffer.byteLength(body.code, 'utf8');
  if (codeBytes > MAX_CODE_BYTES) {
    sendJson(res, 400, {
      error: `Input code exceeds maximum 100 KB limit (${codeBytes} bytes > ${MAX_CODE_BYTES} bytes)`,
    });
    return;
  }

  const result = spawnSync(ANALYZER_BIN, [], {
    input: body.code,
    timeout: ANALYZER_TIMEOUT_MS,
    maxBuffer: ANALYZER_MAX_BUFFER,
    encoding: 'utf8',
  });

  if (result.error) {
    console.error('[analyzer error]', result.error);
    sendJson(res, 500, {
      error: 'C analyzer binary failed or timed out',
      details: result.error.message,
    });
    return;
  }

  if (result.status !== 0) {
    const stderrSnippet = (result.stderr || '').slice(0, 500);
    console.error('[analyzer non-zero exit]', result.status, stderrSnippet);
    sendJson(res, 500, {
      error: 'C analyzer binary exited with non-zero status',
      status: result.status,
      details: stderrSnippet,
    });
    return;
  }

  try {
    JSON.parse(result.stdout);
  } catch (parseErr) {
    console.error('[analyzer invalid JSON]', parseErr.message);
    sendJson(res, 500, {
      error: 'C analyzer binary returned malformed JSON',
      details: parseErr.message,
    });
    return;
  }

  sendJson(res, 200, result.stdout);
}

function serveStaticUi(reqPath, res) {
  let decodedPath;
  try {
    decodedPath = decodeURIComponent(reqPath);
  } catch (_err) {
    return false;
  }

  const relativePath = decodedPath === '/' ? 'index.html' : decodedPath.replace(/^\/+/, '');
  const resolvedPath = path.resolve(UI_DIR, relativePath);
  if (resolvedPath !== UI_DIR && !resolvedPath.startsWith(UI_DIR + path.sep)) {
    return false;
  }
  if (!fs.existsSync(resolvedPath) || !fs.statSync(resolvedPath).isFile()) {
    return false;
  }

  const ext = path.extname(resolvedPath).toLowerCase();
  const contentType = MIME_TYPES[ext] || 'application/octet-stream';
  const content = fs.readFileSync(resolvedPath);
  setCorsHeaders(res);
  res.writeHead(200, {
    'Content-Type': contentType,
    'Content-Length': content.length,
  });
  res.end(content);
  return true;
}

function createServer() {
  return http.createServer((req, res) => {
    const reqUrl = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);

    if (req.method === 'OPTIONS') {
      setCorsHeaders(res);
      res.writeHead(204);
      res.end();
      return;
    }

    if (req.method === 'GET' && reqUrl.pathname === '/api/health') {
      sendJson(res, 200, {
        status: 'ok',
        analyzer: ANALYZER_BIN,
        maxCodeBytes: MAX_CODE_BYTES,
      });
      return;
    }

    if (req.method === 'POST' && reqUrl.pathname === '/api/analyze') {
      handleAnalyze(req, res).catch((err) => {
        console.error('[server unhandled error]', err);
        sendJson(res, 500, { error: 'Internal server error' });
      });
      return;
    }

    if (req.method === 'GET' && !reqUrl.pathname.startsWith('/api/')) {
      if (serveStaticUi(reqUrl.pathname, res)) {
        return;
      }
    }

    sendJson(res, 404, {
      error: `Route not found: ${req.method} ${reqUrl.pathname}`,
    });
  });
}

if (require.main === module) {
  ensureAnalyzerBinary();
  const server = createServer();
  server.listen(PORT, () => {
    console.log(`C Analyzer backend & UI listening on http://localhost:${PORT}`);
  });
}

module.exports = { createServer };

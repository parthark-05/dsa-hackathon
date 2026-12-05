/**
 * Frontend adapter for the C analyzer service.
 * The frontend displays the ordered stack trace; it contains no validator.
 */
export async function validateWithBackend(code, { signal } = {}) {
  const response = await fetch('/api/validate', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ code }),
    signal,
  });

  if (!response.ok) {
    const detail = await response.text().catch(() => '');
    throw new Error(detail || `Analyzer returned HTTP ${response.status}`);
  }

  const payload = await response.json();
  if (typeof payload.isValid !== 'boolean' || !Array.isArray(payload.trace)) {
    throw new Error('The C backend response must include isValid and an ordered trace array.');
  }
  return payload;
}

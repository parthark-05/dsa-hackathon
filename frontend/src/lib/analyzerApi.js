/**
 * Frontend adapter for the C analyzer service.
 * The frontend displays the ordered stack trace; it contains no validator.
 */
export async function validateWithBackend(code, { signal } = {}) {
  const response = await fetch('/api/analyze', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ code }),
    signal,
  });

  if (!response.ok) {
    const detail = await response.json().catch(() => ({}));
    throw new Error(detail.details || detail.error || `Analyzer returned HTTP ${response.status}`);
  }

  const result = await response.json();
  if (!Array.isArray(result.syntaxSteps) || !Array.isArray(result.errors)) {
    throw new Error('The C backend response must include syntaxSteps and errors.');
  }

  // The C backend also records control-stack events. This project view is
  // deliberately limited to the problem statement's delimiter stack.
  const trace = result.syntaxSteps
    .filter((event) => event.stackType === 'DELIMITER')
    .map((event, index) => ({
      step: index + 1,
      action: event.action,
      char: event.symbol || null,
      line: event.line,
      col: event.col,
      reason: event.reason,
      stackSnapshot: (event.stackSnapshot || []).map((item) => item.symbol),
      isError: event.isError,
    }));
  const errors = result.errors.map((error) => ({ ...error, column: error.col }));
  const bracketErrors = errors.filter((error) => [
    'UNEXPECTED_CLOSING', 'MISMATCHED_DELIMITER', 'UNCLOSED_DELIMITER',
  ].includes(error.type));
  const summary = result.summary || {};

  return {
    ...result,
    isValid: bracketErrors.length === 0,
    error: bracketErrors[0] || null,
    errors: bracketErrors,
    trace,
    metrics: {
      maxStackDepth: summary.maxBracketDepth,
      executionTimeMs: null,
      timeComplexity: summary.timeComplexity || 'O(n)',
      spaceComplexity: summary.spaceComplexity || 'O(n)',
      totalSteps: trace.length,
    },
  };
}

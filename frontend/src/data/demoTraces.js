// Fixed presentation fixtures. The frontend does not validate these snippets;
// the C service owns the analyzer. Replace fixtures with API responses on Run.
const trace = (entries) => entries.map((entry, index) => ({ step: index + 1, ...entry }));

export const demos = [
  {
    id: 'valid-json',
    label: 'Valid Nested JSON',
    icon: 'braces',
    code: `{
  "user": {
    "name": "Ada",
    "roles": ["admin", "editor"]
  }
}`,
    result: {
      isValid: true,
      metrics: { totalSteps: 6, maxStackDepth: 3, executionTimeMs: 0.18 },
      error: null,
      trace: trace([
        { action: 'PUSH', char: '{', line: 1, col: 1, stackSnapshot: ['{'], pairId: 'json-root' },
        { action: 'PUSH', char: '{', line: 2, col: 11, stackSnapshot: ['{', '{'], pairId: 'json-user' },
        { action: 'PUSH', char: '[', line: 4, col: 14, stackSnapshot: ['{', '{', '['], pairId: 'json-roles' },
        { action: 'POP', char: ']', line: 4, col: 33, stackSnapshot: ['{', '{'], pairId: 'json-roles' },
        { action: 'POP', char: '}', line: 5, col: 3, stackSnapshot: ['{'], pairId: 'json-user' },
        { action: 'POP', char: '}', line: 6, col: 1, stackSnapshot: [], pairId: 'json-root' },
      ]),
    },
  },
  {
    id: 'missing-closer',
    label: 'Missing Closing Brace',
    icon: 'alert',
    code: `function createUser() {
  return {
    name: "Ada",
    active: true
  };`,
    result: {
      isValid: false,
      metrics: { totalSteps: 3, maxStackDepth: 2, executionTimeMs: 0.12 },
      error: {
        type: 'UNCLOSED_OPENING_BRACKET',
        message: "Unclosed '{' from Line 1, Col 24",
        line: 5,
        column: 5,
        expected: '}',
        found: null,
      },
      trace: trace([
        { action: 'PUSH', char: '(', line: 1, col: 21, stackSnapshot: ['('], pairId: 'fn-parens' },
        { action: 'POP', char: ')', line: 1, col: 22, stackSnapshot: [], pairId: 'fn-parens' },
        { action: 'PUSH', char: '{', line: 1, col: 24, stackSnapshot: ['{'], pairId: 'fn-body' },
        { action: 'PUSH', char: '{', line: 2, col: 10, stackSnapshot: ['{', '{'], pairId: 'object-body' },
        { action: 'POP', char: '}', line: 5, col: 3, stackSnapshot: ['{'], pairId: 'object-body' },
        { action: 'ERROR', char: null, line: 5, col: 5, stackSnapshot: ['{'], pairId: null },
      ]),
    },
  },
  {
    id: 'cross-nested',
    label: 'Cross-Nested Trap ([)]',
    icon: 'cross',
    code: `const values = {
  list: [1, 2, 3)
};`,
    result: {
      isValid: false,
      metrics: { totalSteps: 4, maxStackDepth: 3, executionTimeMs: 0.14 },
      error: {
        type: 'MISMATCHED_CLOSING_BRACKET',
        message: "Expected ']' to close '[' from Line 2, Col 9, but found ')'",
        line: 2,
        column: 18,
        expected: ']',
        found: ')',
      },
      trace: trace([
        { action: 'PUSH', char: '{', line: 1, col: 16, stackSnapshot: ['{'], pairId: 'trap-root' },
        { action: 'PUSH', char: '[', line: 2, col: 9, stackSnapshot: ['{', '['], pairId: 'trap-array' },
        { action: 'ERROR', char: ')', line: 2, col: 18, stackSnapshot: ['{', '['], pairId: null },
      ]),
    },
  },
  {
    id: 'deep-nesting',
    label: 'Deep Recursion',
    icon: 'layers',
    code: `function walk(node) {
  if (node) {
    return walk(node.next);
  }
}`,
    result: {
      isValid: true,
      metrics: { totalSteps: 6, maxStackDepth: 3, executionTimeMs: 0.16 },
      error: null,
      trace: trace([
        { action: 'PUSH', char: '(', line: 1, col: 14, stackSnapshot: ['('], pairId: 'walk-params' },
        { action: 'POP', char: ')', line: 1, col: 19, stackSnapshot: [], pairId: 'walk-params' },
        { action: 'PUSH', char: '{', line: 1, col: 21, stackSnapshot: ['{'], pairId: 'walk-body' },
        { action: 'PUSH', char: '(', line: 2, col: 5, stackSnapshot: ['{', '('], pairId: 'if-parens' },
        { action: 'POP', char: ')', line: 2, col: 10, stackSnapshot: ['{'], pairId: 'if-parens' },
        { action: 'PUSH', char: '{', line: 2, col: 12, stackSnapshot: ['{', '{'], pairId: 'if-body' },
        { action: 'PUSH', char: '(', line: 3, col: 16, stackSnapshot: ['{', '{', '('], pairId: 'walk-call' },
        { action: 'POP', char: ')', line: 3, col: 26, stackSnapshot: ['{', '{'], pairId: 'walk-call' },
        { action: 'POP', char: '}', line: 4, col: 3, stackSnapshot: ['{'], pairId: 'if-body' },
        { action: 'POP', char: '}', line: 5, col: 1, stackSnapshot: [], pairId: 'walk-body' },
      ]),
    },
  },
];

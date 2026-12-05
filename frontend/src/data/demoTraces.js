// Fixed display fixtures only. All submitted source is analyzed by the C service.
const trace = (entries) => entries.map((entry, index) => ({ step: index + 1, ...entry }));

export const demos = [
  {
    id: 'balanced-c', label: 'Balanced C', icon: 'braces',
    code: `#include <stdio.h>\nint main(void) {\n  int grid[2] = { 1, 2 };\n  return grid[0];\n}`,
    result: {
      isValid: true,
      metrics: { totalSteps: 10, maxStackDepth: 3, executionTimeMs: 0.2, timeComplexity: 'O(n)', spaceComplexity: 'O(n)' },
      error: null,
      trace: trace([
        { action: 'PUSH', char: '(', line: 2, col: 9, stackSnapshot: ['('], pairId: 'main-params' },
        { action: 'POP', char: ')', line: 2, col: 13, stackSnapshot: [], pairId: 'main-params' },
        { action: 'PUSH', char: '{', line: 2, col: 15, stackSnapshot: ['{'], pairId: 'main-body' },
        { action: 'PUSH', char: '[', line: 3, col: 11, stackSnapshot: ['{', '['], pairId: 'grid-size' },
        { action: 'POP', char: ']', line: 3, col: 13, stackSnapshot: ['{'], pairId: 'grid-size' },
        { action: 'PUSH', char: '{', line: 3, col: 17, stackSnapshot: ['{', '{'], pairId: 'initializer' },
        { action: 'POP', char: '}', line: 3, col: 24, stackSnapshot: ['{'], pairId: 'initializer' },
        { action: 'PUSH', char: '[', line: 4, col: 14, stackSnapshot: ['{', '['], pairId: 'return-index' },
        { action: 'POP', char: ']', line: 4, col: 16, stackSnapshot: ['{'], pairId: 'return-index' },
        { action: 'POP', char: '}', line: 5, col: 1, stackSnapshot: [], pairId: 'main-body' },
      ]),
    },
  },
  {
    id: 'missing-closer', label: 'Missing Closing Brace', icon: 'alert',
    code: `int main(void) {\n  if (1) {\n    return 0;`,
    result: {
      isValid: false,
      metrics: { totalSteps: 8, maxStackDepth: 2, executionTimeMs: 0.15, timeComplexity: 'O(n)', spaceComplexity: 'O(n)' },
      error: { type: 'UNCLOSED_DELIMITER', message: "Unclosed '{' from Line 2, Col 10", line: 2, column: 10, expected: '}', found: null },
      trace: trace([
        { action: 'PUSH', char: '(', line: 1, col: 9, stackSnapshot: ['('], pairId: 'main-params' },
        { action: 'POP', char: ')', line: 1, col: 13, stackSnapshot: [], pairId: 'main-params' },
        { action: 'PUSH', char: '{', line: 1, col: 15, stackSnapshot: ['{'], pairId: 'main-body' },
        { action: 'PUSH', char: '(', line: 2, col: 6, stackSnapshot: ['{', '('], pairId: 'if-condition' },
        { action: 'POP', char: ')', line: 2, col: 8, stackSnapshot: ['{'], pairId: 'if-condition' },
        { action: 'PUSH', char: '{', line: 2, col: 10, stackSnapshot: ['{', '{'], pairId: 'if-body' },
        { action: 'ERROR', char: '}', line: 2, col: 10, stackSnapshot: ['{'], pairId: null },
        { action: 'ERROR', char: '}', line: 1, col: 15, stackSnapshot: [], pairId: null },
      ]),
    },
  },
  {
    id: 'cross-nested', label: 'Incorrect Nesting', icon: 'cross',
    code: `int main(void) {\n  if (items[0)\n}`,
    result: {
      isValid: false,
      metrics: { totalSteps: 7, maxStackDepth: 2, executionTimeMs: 0.16, timeComplexity: 'O(n)', spaceComplexity: 'O(n)' },
      error: { type: 'MISMATCHED_DELIMITER', message: "Expected ']' but found ')'", line: 2, column: 14, expected: ']', found: ')' },
      trace: trace([
        { action: 'PUSH', char: '(', line: 1, col: 9, stackSnapshot: ['('], pairId: 'main-params' },
        { action: 'POP', char: ')', line: 1, col: 13, stackSnapshot: [], pairId: 'main-params' },
        { action: 'PUSH', char: '{', line: 1, col: 15, stackSnapshot: ['{'], pairId: 'main-body' },
        { action: 'PUSH', char: '(', line: 2, col: 6, stackSnapshot: ['{', '('], pairId: 'if-condition' },
        { action: 'PUSH', char: '[', line: 2, col: 10, stackSnapshot: ['{', '(', '['], pairId: 'array-index' },
        { action: 'ERROR', char: ')', line: 2, col: 12, stackSnapshot: ['{', '(', '['], pairId: null },
        { action: 'ERROR', char: '}', line: 3, col: 1, stackSnapshot: ['{', '(', '['], pairId: null },
      ]),
    },
  },
  {
    id: 'deep-nesting', label: 'Nested Scopes', icon: 'layers',
    code: `int main(void) {\n  if (1) {\n    while (1) {\n      return 0;\n    }\n  }\n}`,
    result: {
      isValid: true,
      metrics: { totalSteps: 12, maxStackDepth: 3, executionTimeMs: 0.19, timeComplexity: 'O(n)', spaceComplexity: 'O(n)' },
      error: null,
      trace: trace([
        { action: 'PUSH', char: '(', line: 1, col: 9, stackSnapshot: ['('], pairId: 'main-params' },
        { action: 'POP', char: ')', line: 1, col: 13, stackSnapshot: [], pairId: 'main-params' },
        { action: 'PUSH', char: '{', line: 1, col: 15, stackSnapshot: ['{'], pairId: 'main-body' },
        { action: 'PUSH', char: '(', line: 2, col: 6, stackSnapshot: ['{', '('], pairId: 'if-condition' },
        { action: 'POP', char: ')', line: 2, col: 8, stackSnapshot: ['{'], pairId: 'if-condition' },
        { action: 'PUSH', char: '{', line: 2, col: 10, stackSnapshot: ['{', '{'], pairId: 'if-body' },
        { action: 'PUSH', char: '(', line: 3, col: 12, stackSnapshot: ['{', '{', '('], pairId: 'while-condition' },
        { action: 'POP', char: ')', line: 3, col: 14, stackSnapshot: ['{', '{'], pairId: 'while-condition' },
        { action: 'PUSH', char: '{', line: 3, col: 16, stackSnapshot: ['{', '{', '{'], pairId: 'while-body' },
        { action: 'POP', char: '}', line: 5, col: 5, stackSnapshot: ['{', '{'], pairId: 'while-body' },
        { action: 'POP', char: '}', line: 6, col: 3, stackSnapshot: ['{'], pairId: 'if-body' },
        { action: 'POP', char: '}', line: 7, col: 1, stackSnapshot: [], pairId: 'main-body' },
      ]),
    },
  },
];

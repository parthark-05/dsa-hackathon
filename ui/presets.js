export const PRESETS = [
  {
    id: 'simple',
    label: '0. Simple Stack',
    badge: 'BASICS',
    description: 'Minimal 7-line C program showing clean PUSH and POP stack operations.',
    code: `int main() {
  int nums[2] = {4, 8};
  if (nums[0] < 8) {
    return 1;
  }
  return 0;
}
`,
  },
  {
    id: 'valid',
    label: '1. Valid C Program',
    badge: 'BALANCED',
    description: 'Functions, loops, arrays, and nested if/else blocks.',
    code: `#include <stdio.h>

int sumPositive(int arr[], int n) {
  int total = 0;
  for (int i = 0; i < n; i++) {
    if (arr[i] > 0) {
      total = total + arr[i];
    } else {
      total = total + 0;
    }
  }
  return total;
}

int main() {
  int nums[3] = {10, 20, 30};
  int res = sumPositive(nums, 3);
  return res;
}
`,
  },
  {
    id: 'trap',
    label: '2. String & Comment Trap',
    badge: 'LEXER FILTER',
    description: 'Pass 1 lexer ignores delimiters and else inside strings, chars, and comments.',
    code: `int main() {
  // Line comment trap: { ( [ else
  /* Block comment trap: ([)]
     Unclosed { and orphan else ignored */
  char *msg = "Tricky { [ ( ) ] } and \\"escaped\\" quotes";
  char closingChar = ')';
  char quoteChar = '\\'';

  if (msg[0] == 'T' && closingChar == ')') {
    return 1;
  }
  return 0;
}
`,
  },
  {
    id: 'mismatch',
    label: '3. Bracket & Else Errors',
    badge: 'ERROR TRACE',
    description: 'Triggers mismatched delimiter, orphan else, and unclosed brace detection.',
    code: `int main() {
  int arr[3] = {1, 2, 3);

  if (arr[0] > 0) {
    arr[0] = 10;
  } else {
    arr[0] = 0;
  } else {
    arr[0] = -1;
  }

  if (arr[1] == 2) {
    return 1;
  return 0;
}
`,
  },
  {
    id: 'recursion',
    label: '4. Call Stack Recursion',
    badge: 'CALL TRACE',
    description: 'Pass 3 traces CALL_PUSH and RETURN_POP frames up to the 64-frame safety cap.',
    code: `int factorial(int n) {
  if (n <= 1) {
    return 1;
  } else {
    return n * factorial(n - 1);
  }
}

int compute(int x) {
  return factorial(x);
}

int main() {
  int ans = compute(4);
  return ans;
}
`,
  },
];

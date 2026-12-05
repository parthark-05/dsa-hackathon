#include <ctype.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

#define MAX_INPUT_BYTES (100 * 1024)
#define MAX_TOKENS (MAX_INPUT_BYTES + 4)

#define DELIM_STACK_CAP 1024
#define CONTROL_STACK_CAP 1024
#define CALL_STACK_CAP 256
#define MAX_CALL_TRACE_DEPTH 64

#define MAX_SYNTAX_STEPS 4096
#define MAX_CALL_STEPS 2048
#define MAX_ERRORS 256
#define MAX_FUNCS 256
#define MAX_SNAPSHOT_POOL 262144

/* ============================================================================
 * 1. Explicit Stack Data Structures & Operations
 * ============================================================================ */

typedef struct {
    char symbol;
    int line;
    int col;
} DelimiterItem;

typedef struct {
    DelimiterItem items[DELIM_STACK_CAP];
    int top;
} DelimiterStack;

enum {
    KIND_IF = 1,
    KIND_FOR = 2,
    KIND_WHILE = 3,
    KIND_SWITCH = 4
};

enum {
    CTRL_HEADER = 0,
    CTRL_EXPECT_BODY = 1,
    CTRL_IN_BRACED_BODY = 2,
    CTRL_IN_STMT_BODY = 3,
    CTRL_AWAITING_ELSE = 4
};

typedef struct {
    int kind;
    int braceDepth;
    int hasElse;
    int line;
    int col;
    int state;
    int headerParenDepth;
    int hasSeenParen;
} ControlItem;

typedef struct {
    ControlItem items[CONTROL_STACK_CAP];
    int top;
} ControlStack;

typedef struct {
    char funcName[64];
    int line;
    int depth;
} CallItem;

typedef struct {
    CallItem items[CALL_STACK_CAP];
    int top;
} CallStack;

static void initDelimiterStack(DelimiterStack *s) { s->top = -1; }
static int isDelimiterEmpty(const DelimiterStack *s) { return s->top < 0; }
static int isDelimiterFull(const DelimiterStack *s) { return s->top >= DELIM_STACK_CAP - 1; }
static int pushDelimiter(DelimiterStack *s, DelimiterItem item) {
    if (isDelimiterFull(s)) return 0;
    s->items[++s->top] = item;
    return 1;
}
static int popDelimiter(DelimiterStack *s, DelimiterItem *out) {
    if (isDelimiterEmpty(s)) return 0;
    if (out) *out = s->items[s->top];
    s->top--;
    return 1;
}
static DelimiterItem *peekDelimiter(DelimiterStack *s) {
    if (isDelimiterEmpty(s)) return NULL;
    return &s->items[s->top];
}

static void initControlStack(ControlStack *s) { s->top = -1; }
static int isControlEmpty(const ControlStack *s) { return s->top < 0; }
static int isControlFull(const ControlStack *s) { return s->top >= CONTROL_STACK_CAP - 1; }
static int pushControl(ControlStack *s, ControlItem item) {
    if (isControlFull(s)) return 0;
    s->items[++s->top] = item;
    return 1;
}
static int popControl(ControlStack *s, ControlItem *out) {
    if (isControlEmpty(s)) return 0;
    if (out) *out = s->items[s->top];
    s->top--;
    return 1;
}
static ControlItem *peekControl(ControlStack *s) {
    if (isControlEmpty(s)) return NULL;
    return &s->items[s->top];
}

static void initCallStack(CallStack *s) { s->top = -1; }
static int isCallEmpty(const CallStack *s) { return s->top < 0; }
static int isCallFull(const CallStack *s) { return s->top >= CALL_STACK_CAP - 1; }
static int pushCall(CallStack *s, CallItem item) {
    if (isCallFull(s)) return 0;
    s->items[++s->top] = item;
    return 1;
}
static int popCall(CallStack *s, CallItem *out) {
    if (isCallEmpty(s)) return 0;
    if (out) *out = s->items[s->top];
    s->top--;
    return 1;
}
static CallItem *peekCall(CallStack *s) {
    if (isCallEmpty(s)) return NULL;
    return &s->items[s->top];
}

#define initStack(s) _Generic((s), \
    DelimiterStack *: initDelimiterStack, \
    ControlStack *: initControlStack, \
    CallStack *: initCallStack)(s)

#define isEmpty(s) _Generic((s), \
    DelimiterStack *: isDelimiterEmpty, \
    const DelimiterStack *: isDelimiterEmpty, \
    ControlStack *: isControlEmpty, \
    const ControlStack *: isControlEmpty, \
    CallStack *: isCallEmpty, \
    const CallStack *: isCallEmpty)(s)

#define isFull(s) _Generic((s), \
    DelimiterStack *: isDelimiterFull, \
    const DelimiterStack *: isDelimiterFull, \
    ControlStack *: isControlFull, \
    const ControlStack *: isControlFull, \
    CallStack *: isCallFull, \
    const CallStack *: isCallFull)(s)

#define push(s, item) _Generic((s), \
    DelimiterStack *: pushDelimiter, \
    ControlStack *: pushControl, \
    CallStack *: pushCall)(s, item)

#define pop(s, out) _Generic((s), \
    DelimiterStack *: popDelimiter, \
    ControlStack *: popControl, \
    CallStack *: popCall)(s, out)

#define peek(s) _Generic((s), \
    DelimiterStack *: peekDelimiter, \
    ControlStack *: peekControl, \
    CallStack *: peekCall)(s)

/* ============================================================================
 * 2. Tokens, Analysis Output Structures & Global Buffers
 * ============================================================================ */

typedef enum {
    TOK_DELIM = 1,
    TOK_SEMI = 2,
    TOK_KEYWORD = 3,
    TOK_IDENT = 4
} TokenType;

typedef struct {
    TokenType type;
    char lexeme[64];
    int line;
    int col;
} Token;

typedef struct {
    char symbol[16];
    int line;
    int col;
} SnapshotItem;

typedef struct {
    int stepIndex;
    int line;
    int col;
    char action[16];
    char symbol[16];
    char stackType[16];
    char reason[256];
    int snapshotStart;
    int snapshotCount;
    int isError;
} SyntaxStep;

typedef struct {
    int stepIndex;
    int line;
    char action[16];
    char functionName[64];
    char snapshot[MAX_CALL_TRACE_DEPTH][64];
    int snapshotCount;
    char note[256];
} CallStackStep;

typedef struct {
    char type[32];
    char message[256];
    int line;
    int col;
    int hasExpected;
    char expected[16];
    int hasFound;
    char found[16];
} ErrorItem;

typedef struct {
    char name[64];
    int defLine;
    int openBraceIdx;
    int closeBraceIdx;
} FunctionDef;

static char srcBuf[MAX_INPUT_BYTES + 2];
static Token tokens[MAX_TOKENS];
static int tokenCount = 0;

static SnapshotItem snapshotPool[MAX_SNAPSHOT_POOL];
static int snapshotPoolCount = 0;

static SyntaxStep syntaxSteps[MAX_SYNTAX_STEPS];
static int syntaxStepCount = 0;

static CallStackStep callStackSteps[MAX_CALL_STEPS];
static int callStackStepCount = 0;

static ErrorItem errors[MAX_ERRORS];
static int errorCount = 0;
static int totalErrorCount = 0;

static FunctionDef funcs[MAX_FUNCS];
static int funcCount = 0;

static int totalLines = 0;
static int maxBracketDepth = 0;
static int maxControlDepth = 0;
static int maxCallDepth = 0;

/* ============================================================================
 * 3. JSON Output Helpers
 * ============================================================================ */

static void printJsonString(const char *s) {
    putchar('"');
    if (s) {
        for (const unsigned char *p = (const unsigned char *)s; *p; p++) {
            unsigned char c = *p;
            switch (c) {
                case '"':  fputs("\\\"", stdout); break;
                case '\\': fputs("\\\\", stdout); break;
                case '\b': fputs("\\b", stdout); break;
                case '\f': fputs("\\f", stdout); break;
                case '\n': fputs("\\n", stdout); break;
                case '\r': fputs("\\r", stdout); break;
                case '\t': fputs("\\t", stdout); break;
                default:
                    if (c < 0x20) {
                        printf("\\u%04x", (unsigned int)c);
                    } else {
                        putchar((int)c);
                    }
                    break;
            }
        }
    }
    putchar('"');
}

/* ============================================================================
 * 4. Pass 1 — O(n) State-Machine Lexer
 * ============================================================================ */

typedef enum {
    LEX_NORMAL = 0,
    LEX_STRING,
    LEX_CHAR,
    LEX_LINE_COMMENT,
    LEX_BLOCK_COMMENT
} LexState;

static int isCKeyword(const char *word) {
    static const char *const keywords[] = {
        "if", "else", "for", "while", "switch", "return",
        "int", "void", "char", "float", "double", "sizeof"
    };
    size_t n = sizeof(keywords) / sizeof(keywords[0]);
    for (size_t i = 0; i < n; i++) {
        if (strcmp(word, keywords[i]) == 0) {
            return 1;
        }
    }
    return 0;
}

static void addToken(TokenType type, const char *lexeme, int line, int col) {
    if (tokenCount >= MAX_TOKENS) return;
    Token *t = &tokens[tokenCount++];
    t->type = type;
    snprintf(t->lexeme, sizeof(t->lexeme), "%s", lexeme);
    t->line = line;
    t->col = col;
}

static void runLexer(const char *src, size_t len) {
    LexState state = LEX_NORMAL;
    int line = 1;
    int col = 1;
    size_t i = 0;

    while (i < len) {
        char c = src[i];

        if (state == LEX_LINE_COMMENT) {
            if (c == '\n') {
                state = LEX_NORMAL;
                line++;
                col = 1;
            } else {
                col++;
            }
            i++;
            continue;
        }

        if (state == LEX_BLOCK_COMMENT) {
            if (c == '*' && i + 1 < len && src[i + 1] == '/') {
                state = LEX_NORMAL;
                i += 2;
                col += 2;
            } else if (c == '\n') {
                line++;
                col = 1;
                i++;
            } else {
                col++;
                i++;
            }
            continue;
        }

        if (state == LEX_STRING) {
            if (c == '\\' && i + 1 < len) {
                if (src[i + 1] == '\n') {
                    line++;
                    col = 1;
                } else {
                    col += 2;
                }
                i += 2;
                continue;
            }
            if (c == '"') {
                state = LEX_NORMAL;
                i++;
                col++;
                continue;
            }
            if (c == '\n') {
                state = LEX_NORMAL;
                line++;
                col = 1;
                i++;
                continue;
            }
            i++;
            col++;
            continue;
        }

        if (state == LEX_CHAR) {
            if (c == '\\' && i + 1 < len) {
                if (src[i + 1] == '\n') {
                    line++;
                    col = 1;
                } else {
                    col += 2;
                }
                i += 2;
                continue;
            }
            if (c == '\'') {
                state = LEX_NORMAL;
                i++;
                col++;
                continue;
            }
            if (c == '\n') {
                state = LEX_NORMAL;
                line++;
                col = 1;
                i++;
                continue;
            }
            i++;
            col++;
            continue;
        }

        /* LEX_NORMAL */
        if (c == '\n') {
            line++;
            col = 1;
            i++;
            continue;
        }
        if (isspace((unsigned char)c)) {
            col++;
            i++;
            continue;
        }
        if (c == '/' && i + 1 < len && src[i + 1] == '/') {
            state = LEX_LINE_COMMENT;
            i += 2;
            col += 2;
            continue;
        }
        if (c == '/' && i + 1 < len && src[i + 1] == '*') {
            state = LEX_BLOCK_COMMENT;
            i += 2;
            col += 2;
            continue;
        }
        if (c == '"') {
            state = LEX_STRING;
            i++;
            col++;
            continue;
        }
        if (c == '\'') {
            state = LEX_CHAR;
            i++;
            col++;
            continue;
        }
        if (c == '(' || c == ')' || c == '{' || c == '}' || c == '[' || c == ']') {
            char buf[2] = { c, '\0' };
            addToken(TOK_DELIM, buf, line, col);
            i++;
            col++;
            continue;
        }
        if (c == ';') {
            addToken(TOK_SEMI, ";", line, col);
            i++;
            col++;
            continue;
        }
        if (isalpha((unsigned char)c) || c == '_') {
            int startCol = col;
            char ident[64];
            size_t k = 0;
            while (i < len && (isalnum((unsigned char)src[i]) || src[i] == '_')) {
                if (k < sizeof(ident) - 1) {
                    ident[k++] = src[i];
                }
                i++;
                col++;
            }
            ident[k] = '\0';
            addToken(isCKeyword(ident) ? TOK_KEYWORD : TOK_IDENT, ident, line, startCol);
            continue;
        }

        i++;
        col++;
    }

    if (len == 0) {
        totalLines = 0;
    } else if (src[len - 1] == '\n') {
        totalLines = line - 1;
    } else {
        totalLines = line;
    }
}

/* ============================================================================
 * 5. Pass 2 — Dual-Stack Syntax & Control-Flow Validator
 * ============================================================================ */

static const char *controlKindName(int kind) {
    switch (kind) {
        case KIND_IF: return "if";
        case KIND_FOR: return "for";
        case KIND_WHILE: return "while";
        case KIND_SWITCH: return "switch";
        default: return "control";
    }
}

static int controlKindFromLexeme(const char *lexeme) {
    if (strcmp(lexeme, "if") == 0) return KIND_IF;
    if (strcmp(lexeme, "for") == 0) return KIND_FOR;
    if (strcmp(lexeme, "while") == 0) return KIND_WHILE;
    if (strcmp(lexeme, "switch") == 0) return KIND_SWITCH;
    return 0;
}

static char matchingCloseFor(char openCh) {
    switch (openCh) {
        case '(': return ')';
        case '{': return '}';
        case '[': return ']';
        default: return '?';
    }
}

static int delimitersMatch(char openCh, char closeCh) {
    return (openCh == '(' && closeCh == ')') ||
           (openCh == '{' && closeCh == '}') ||
           (openCh == '[' && closeCh == ']');
}

static void recordError(const char *type, const char *message, int line, int col,
                        const char *expected, const char *found) {
    totalErrorCount++;
    if (errorCount >= MAX_ERRORS) return;
    ErrorItem *e = &errors[errorCount++];
    snprintf(e->type, sizeof(e->type), "%s", type);
    snprintf(e->message, sizeof(e->message), "%s", message);
    e->line = line;
    e->col = col;
    if (expected) {
        e->hasExpected = 1;
        snprintf(e->expected, sizeof(e->expected), "%s", expected);
    } else {
        e->hasExpected = 0;
        e->expected[0] = '\0';
    }
    if (found) {
        e->hasFound = 1;
        snprintf(e->found, sizeof(e->found), "%s", found);
    } else {
        e->hasFound = 0;
        e->found[0] = '\0';
    }
}

static void recordDelimiterStep(int line, int col, const char *action, const char *symbol,
                                const char *reason, const DelimiterStack *ds, int isError) {
    if (syntaxStepCount >= MAX_SYNTAX_STEPS) return;
    SyntaxStep *st = &syntaxSteps[syntaxStepCount];
    st->stepIndex = syntaxStepCount;
    syntaxStepCount++;
    st->line = line;
    st->col = col;
    snprintf(st->action, sizeof(st->action), "%s", action);
    snprintf(st->symbol, sizeof(st->symbol), "%s", symbol);
    snprintf(st->stackType, sizeof(st->stackType), "DELIMITER");
    snprintf(st->reason, sizeof(st->reason), "%s", reason);
    st->isError = isError;

    st->snapshotStart = snapshotPoolCount;
    st->snapshotCount = 0;
    for (int i = 0; i <= ds->top && snapshotPoolCount < MAX_SNAPSHOT_POOL; i++) {
        SnapshotItem *snap = &snapshotPool[snapshotPoolCount++];
        snap->symbol[0] = ds->items[i].symbol;
        snap->symbol[1] = '\0';
        snap->line = ds->items[i].line;
        snap->col = ds->items[i].col;
        st->snapshotCount++;
    }
}

static void recordControlStep(int line, int col, const char *action, const char *symbol,
                              const char *reason, const ControlStack *cs, int isError) {
    if (syntaxStepCount >= MAX_SYNTAX_STEPS) return;
    SyntaxStep *st = &syntaxSteps[syntaxStepCount];
    st->stepIndex = syntaxStepCount;
    syntaxStepCount++;
    st->line = line;
    st->col = col;
    snprintf(st->action, sizeof(st->action), "%s", action);
    snprintf(st->symbol, sizeof(st->symbol), "%s", symbol);
    snprintf(st->stackType, sizeof(st->stackType), "CONTROL");
    snprintf(st->reason, sizeof(st->reason), "%s", reason);
    st->isError = isError;

    st->snapshotStart = snapshotPoolCount;
    st->snapshotCount = 0;
    for (int i = 0; i <= cs->top && snapshotPoolCount < MAX_SNAPSHOT_POOL; i++) {
        SnapshotItem *snap = &snapshotPool[snapshotPoolCount++];
        snprintf(snap->symbol, sizeof(snap->symbol), "%s", controlKindName(cs->items[i].kind));
        snap->line = cs->items[i].line;
        snap->col = cs->items[i].col;
        st->snapshotCount++;
    }
}

static void cascadeControlCompletion(ControlStack *cs, int curBraceDepth, int line, int col) {
    while (!isEmpty(cs)) {
        ControlItem *top = peek(cs);
        if (top->braceDepth > curBraceDepth) {
            ControlItem popped;
            pop(cs, &popped);
            char reason[256];
            snprintf(reason, sizeof(reason), "Popped '%s' block on scope exit", controlKindName(popped.kind));
            recordControlStep(line, col, "POP", controlKindName(popped.kind), reason, cs, 0);
            continue;
        }
        if (top->braceDepth < curBraceDepth) {
            break;
        }
        if (top->state == CTRL_IN_BRACED_BODY || top->state == CTRL_IN_STMT_BODY) {
            if (top->kind == KIND_IF && top->hasElse == 0) {
                top->state = CTRL_AWAITING_ELSE;
                break;
            }
            ControlItem popped;
            pop(cs, &popped);
            char reason[256];
            snprintf(reason, sizeof(reason), "Completed '%s' control block", controlKindName(popped.kind));
            recordControlStep(line, col, "POP", controlKindName(popped.kind), reason, cs, 0);
            continue;
        }
        break;
    }
}

static void flushAwaitingElse(ControlStack *cs, int curBraceDepth, int line, int col, const char *nextLexeme) {
    while (!isEmpty(cs)) {
        ControlItem *top = peek(cs);
        if (top->braceDepth > curBraceDepth) {
            ControlItem popped;
            pop(cs, &popped);
            char reason[256];
            snprintf(reason, sizeof(reason), "Completed '%s' control block", controlKindName(popped.kind));
            recordControlStep(line, col, "POP", controlKindName(popped.kind), reason, cs, 0);
            continue;
        }
        if (top->state == CTRL_AWAITING_ELSE) {
            if (nextLexeme != NULL && strcmp(nextLexeme, "else") == 0 && top->braceDepth == curBraceDepth) {
                break;
            }
            ControlItem popped;
            pop(cs, &popped);
            char reason[256];
            snprintf(reason, sizeof(reason), "Completed 'if' control block without else");
            recordControlStep(line, col, "POP", controlKindName(popped.kind), reason, cs, 0);
            cascadeControlCompletion(cs, curBraceDepth, line, col);
            continue;
        }
        break;
    }
}

static void runSyntaxValidator(void) {
    DelimiterStack delimStack;
    ControlStack ctrlStack;
    initStack(&delimStack);
    initStack(&ctrlStack);

    int curBraceDepth = 0;

    for (int i = 0; i < tokenCount; i++) {
        const Token *tok = &tokens[i];

        /* Flush any completed 'if' waiting for an optional 'else' if next token is not 'else' */
        flushAwaitingElse(&ctrlStack, curBraceDepth, tok->line, tok->col, tok->lexeme);

        if (tok->type == TOK_DELIM) {
            char ch = tok->lexeme[0];
            if (ch == '(' || ch == '{' || ch == '[') {
                /* Update any outer control block before pushing '{' */
                ControlItem *ctop = peek(&ctrlStack);
                if (ctop) {
                    if (ctop->state == CTRL_HEADER) {
                        if (ch == '(') {
                            ctop->hasSeenParen = 1;
                            ctop->headerParenDepth++;
                        }
                    } else if (ctop->state == CTRL_EXPECT_BODY && ctop->braceDepth == curBraceDepth) {
                        if (ch == '{') {
                            ctop->state = CTRL_IN_BRACED_BODY;
                        } else {
                            ctop->state = CTRL_IN_STMT_BODY;
                        }
                    }
                }

                DelimiterItem item = { ch, tok->line, tok->col };
                if (!isFull(&delimStack)) {
                    push(&delimStack, item);
                    if (delimStack.top + 1 > maxBracketDepth) {
                        maxBracketDepth = delimStack.top + 1;
                    }
                }
                if (ch == '{') {
                    curBraceDepth++;
                }

                char reason[256];
                snprintf(reason, sizeof(reason), "Pushed '%c' onto delimiter stack", ch);
                recordDelimiterStep(tok->line, tok->col, "PUSH", tok->lexeme, reason, &delimStack, 0);
            } else {
                /* Closing delimiter: ), }, ] */
                if (isEmpty(&delimStack)) {
                    char msg[256];
                    snprintf(msg, sizeof(msg),
                             "Unexpected closing delimiter '%c' at line %d, col %d",
                             ch, tok->line, tok->col);
                    recordError("UNEXPECTED_CLOSING", msg, tok->line, tok->col, NULL, tok->lexeme);
                    recordDelimiterStep(tok->line, tok->col, "ERROR", tok->lexeme, msg, &delimStack, 1);
                } else {
                    DelimiterItem *dtop = peek(&delimStack);
                    if (!delimitersMatch(dtop->symbol, ch)) {
                        char expStr[2] = { matchingCloseFor(dtop->symbol), '\0' };
                        char msg[256];
                        snprintf(msg, sizeof(msg),
                                 "Expected '%s' to match '%c' at line %d, col %d, but found '%c'",
                                 expStr, dtop->symbol, dtop->line, dtop->col, ch);
                        recordError("MISMATCHED_DELIMITER", msg, tok->line, tok->col, expStr, tok->lexeme);
                        recordDelimiterStep(tok->line, tok->col, "ERROR", tok->lexeme, msg, &delimStack, 1);
                    } else {
                        DelimiterItem popped;
                        pop(&delimStack, &popped);
                        if (ch == '}' && curBraceDepth > 0) {
                            curBraceDepth--;
                        }
                        char reason[256];
                        snprintf(reason, sizeof(reason),
                                 "Popped '%c' matching '%c' from line %d, col %d",
                                 popped.symbol, ch, popped.line, popped.col);
                        recordDelimiterStep(tok->line, tok->col, "POP", tok->lexeme, reason, &delimStack, 0);

                        /* Update control stack after closing ')' or '}' */
                        ControlItem *ctop = peek(&ctrlStack);
                        if (ctop && ch == ')' && ctop->state == CTRL_HEADER) {
                            if (ctop->headerParenDepth > 0) {
                                ctop->headerParenDepth--;
                            }
                            if (ctop->hasSeenParen && ctop->headerParenDepth == 0) {
                                ctop->state = CTRL_EXPECT_BODY;
                            }
                        } else if (ch == '}') {
                            cascadeControlCompletion(&ctrlStack, curBraceDepth, tok->line, tok->col);
                        }
                    }
                }
            }
            continue;
        }

        if (tok->type == TOK_KEYWORD) {
            int kind = controlKindFromLexeme(tok->lexeme);
            if (kind != 0) {
                /* If an outer control statement was expecting a single-statement body, mark it active */
                ControlItem *ctop = peek(&ctrlStack);
                if (ctop && ctop->state == CTRL_EXPECT_BODY && ctop->braceDepth == curBraceDepth) {
                    ctop->state = CTRL_IN_STMT_BODY;
                }

                ControlItem item;
                item.kind = kind;
                item.braceDepth = curBraceDepth;
                item.hasElse = 0;
                item.line = tok->line;
                item.col = tok->col;
                item.state = CTRL_HEADER;
                item.headerParenDepth = 0;
                item.hasSeenParen = 0;

                if (!isFull(&ctrlStack)) {
                    push(&ctrlStack, item);
                    if (ctrlStack.top + 1 > maxControlDepth) {
                        maxControlDepth = ctrlStack.top + 1;
                    }
                }

                char reason[256];
                snprintf(reason, sizeof(reason), "Pushed '%s' onto control stack", tok->lexeme);
                recordControlStep(tok->line, tok->col, "PUSH", tok->lexeme, reason, &ctrlStack, 0);
                continue;
            }

            if (strcmp(tok->lexeme, "else") == 0) {
                ControlItem *ctop = peek(&ctrlStack);
                if (ctop != NULL &&
                    ctop->kind == KIND_IF &&
                    ctop->state == CTRL_AWAITING_ELSE &&
                    ctop->braceDepth == curBraceDepth &&
                    ctop->hasElse == 0) {
                    ctop->hasElse = 1;
                    ctop->state = CTRL_EXPECT_BODY;
                } else {
                    char msg[256];
                    snprintf(msg, sizeof(msg),
                             "Orphan 'else' without matching 'if' at line %d, col %d",
                             tok->line, tok->col);
                    recordError("ORPHAN_ELSE", msg, tok->line, tok->col, "if", "else");
                    recordControlStep(tok->line, tok->col, "ERROR", "else", msg, &ctrlStack, 1);
                }
                continue;
            }
        }

        if (tok->type == TOK_SEMI) {
            ControlItem *ctop = peek(&ctrlStack);
            if (ctop && ctop->braceDepth == curBraceDepth &&
                (ctop->state == CTRL_EXPECT_BODY || ctop->state == CTRL_IN_STMT_BODY)) {
                ctop->state = CTRL_IN_STMT_BODY;
                cascadeControlCompletion(&ctrlStack, curBraceDepth, tok->line, tok->col);
            }
            continue;
        }

        /* Any other token (keyword like return/int or identifier) */
        ControlItem *ctop = peek(&ctrlStack);
        if (ctop && ctop->braceDepth == curBraceDepth && ctop->state == CTRL_EXPECT_BODY) {
            ctop->state = CTRL_IN_STMT_BODY;
        }
    }

    /* Flush remaining control frames that were awaiting an optional else at EOF */
    int eofLine = totalLines > 0 ? totalLines : 1;
    flushAwaitingElse(&ctrlStack, 0, eofLine, 1, NULL);

    /* At EOF: pop any unclosed delimiters and record UNCLOSED_DELIMITER errors */
    while (!isEmpty(&delimStack)) {
        DelimiterItem unclosed;
        pop(&delimStack, &unclosed);

        char expStr[2] = { matchingCloseFor(unclosed.symbol), '\0' };
        char symStr[2] = { unclosed.symbol, '\0' };
        char msg[256];
        snprintf(msg, sizeof(msg),
                 "Unclosed delimiter '%c' from line %d, col %d reached EOF (expected '%s')",
                 unclosed.symbol, unclosed.line, unclosed.col, expStr);
        recordError("UNCLOSED_DELIMITER", msg, unclosed.line, unclosed.col, expStr, NULL);
        recordDelimiterStep(unclosed.line, unclosed.col, "ERROR", symStr, msg, &delimStack, 1);
    }
}

/* ============================================================================
 * 6. Pass 3 — C Call Stack Execution Simulator
 * ============================================================================ */

static int findMatchingParen(int openIdx, int limitIdx) {
    int depth = 0;
    for (int i = openIdx; i <= limitIdx && i < tokenCount; i++) {
        if (tokens[i].type == TOK_DELIM) {
            if (tokens[i].lexeme[0] == '(') depth++;
            else if (tokens[i].lexeme[0] == ')') {
                depth--;
                if (depth == 0) return i;
            }
        }
    }
    return -1;
}

static int findMatchingBrace(int openIdx) {
    int depth = 0;
    for (int i = openIdx; i < tokenCount; i++) {
        if (tokens[i].type == TOK_DELIM) {
            if (tokens[i].lexeme[0] == '{') depth++;
            else if (tokens[i].lexeme[0] == '}') {
                depth--;
                if (depth == 0) return i;
            }
        }
    }
    return tokenCount - 1;
}

static int isControlOrBuiltinKeyword(const char *lexeme) {
    static const char *const excluded[] = {
        "if", "else", "for", "while", "switch", "return", "sizeof",
        "int", "void", "char", "float", "double"
    };
    size_t n = sizeof(excluded) / sizeof(excluded[0]);
    for (size_t i = 0; i < n; i++) {
        if (strcmp(lexeme, excluded[i]) == 0) return 1;
    }
    return 0;
}

static void collectFunctionDefs(void) {
    int braceDepth = 0;
    int lastStmtBoundary = -1;

    for (int i = 0; i < tokenCount; i++) {
        const Token *tok = &tokens[i];
        if (tok->type == TOK_DELIM) {
            char ch = tok->lexeme[0];
            if (ch == '{') {
                braceDepth++;
            } else if (ch == '}') {
                if (braceDepth > 0) braceDepth--;
                if (braceDepth == 0) lastStmtBoundary = i;
            }
            continue;
        }
        if (tok->type == TOK_SEMI && braceDepth == 0) {
            lastStmtBoundary = i;
            continue;
        }

        if (braceDepth == 0 &&
            tok->type == TOK_IDENT &&
            i > lastStmtBoundary + 1 &&
            i + 1 < tokenCount &&
            tokens[i + 1].type == TOK_DELIM &&
            tokens[i + 1].lexeme[0] == '(') {
            int closeParen = findMatchingParen(i + 1, tokenCount - 1);
            if (closeParen > 0 &&
                closeParen + 1 < tokenCount &&
                tokens[closeParen + 1].type == TOK_DELIM &&
                tokens[closeParen + 1].lexeme[0] == '{') {
                int openBrace = closeParen + 1;
                int closeBrace = findMatchingBrace(openBrace);
                if (funcCount < MAX_FUNCS) {
                    FunctionDef *fn = &funcs[funcCount++];
                    snprintf(fn->name, sizeof(fn->name), "%s", tok->lexeme);
                    fn->defLine = tok->line;
                    fn->openBraceIdx = openBrace;
                    fn->closeBraceIdx = closeBrace;
                }
                i = closeBrace;
                lastStmtBoundary = closeBrace;
            }
        }
    }
}

static int findFunctionDef(const char *name) {
    for (int i = 0; i < funcCount; i++) {
        if (strcmp(funcs[i].name, name) == 0) return i;
    }
    return -1;
}

static void recordCallStep(int line, const char *action, const char *funcName,
                           const CallStack *cs, const char *note) {
    if (callStackStepCount >= MAX_CALL_STEPS) return;
    CallStackStep *st = &callStackSteps[callStackStepCount];
    st->stepIndex = callStackStepCount;
    callStackStepCount++;
    st->line = line;
    snprintf(st->action, sizeof(st->action), "%s", action);
    snprintf(st->functionName, sizeof(st->functionName), "%s", funcName);
    snprintf(st->note, sizeof(st->note), "%s", note);

    st->snapshotCount = 0;
    for (int i = 0; i <= cs->top && st->snapshotCount < MAX_CALL_TRACE_DEPTH; i++) {
        snprintf(st->snapshot[st->snapshotCount],
                 sizeof(st->snapshot[st->snapshotCount]),
                 "%s()", cs->items[i].funcName);
        st->snapshotCount++;
    }
}

static void simulateFunction(CallStack *cs, int funcIdx, int callLine, const char *callerName);

static void scanRangeForCalls(CallStack *cs, int startIdx, int endIdx, const char *callerName) {
    for (int i = startIdx; i <= endIdx && i < tokenCount; i++) {
        if (tokens[i].type == TOK_IDENT &&
            !isControlOrBuiltinKeyword(tokens[i].lexeme) &&
            i + 1 <= endIdx &&
            tokens[i + 1].type == TOK_DELIM &&
            tokens[i + 1].lexeme[0] == '(') {
            int closeParen = findMatchingParen(i + 1, endIdx);
            if (closeParen < 0) continue;

            /* Trace nested calls inside argument list first */
            if (closeParen > i + 2) {
                scanRangeForCalls(cs, i + 2, closeParen - 1, callerName);
            }

            const char *callee = tokens[i].lexeme;
            int callLine = tokens[i].line;
            int calleeIdx = findFunctionDef(callee);

            if (calleeIdx >= 0) {
                simulateFunction(cs, calleeIdx, callLine, callerName);
            } else {
                int curDepth = cs->top + 1;
                if (curDepth < MAX_CALL_TRACE_DEPTH &&
                    !isFull(cs) &&
                    callStackStepCount + curDepth + 3 < MAX_CALL_STEPS) {
                    CallItem extItem;
                    snprintf(extItem.funcName, sizeof(extItem.funcName), "%s", callee);
                    extItem.line = callLine;
                    extItem.depth = curDepth + 1;
                    push(cs, extItem);
                    if (cs->top + 1 > maxCallDepth) maxCallDepth = cs->top + 1;

                    char note[256];
                    snprintf(note, sizeof(note), "Called %s() from %s() at line %d",
                             callee, callerName, callLine);
                    recordCallStep(callLine, "CALL_PUSH", callee, cs, note);

                    CallItem popped;
                    pop(cs, &popped);
                    snprintf(note, sizeof(note), "Returned from %s() to %s() at line %d",
                             callee, callerName, callLine);
                    recordCallStep(callLine, "RETURN_POP", callee, cs, note);
                }
            }

            i = closeParen;
        }
    }
}

static void simulateFunction(CallStack *cs, int funcIdx, int callLine, const char *callerName) {
    const FunctionDef *fn = &funcs[funcIdx];
    int curDepth = cs->top + 1;

    /* Enforce recursion/call depth cap (64) and preserve step room to unwind cleanly */
    if (curDepth >= MAX_CALL_TRACE_DEPTH ||
        isFull(cs) ||
        callStackStepCount + curDepth + 2 >= MAX_CALL_STEPS) {
        return;
    }

    CallItem frame;
    snprintf(frame.funcName, sizeof(frame.funcName), "%s", fn->name);
    frame.line = callLine;
    frame.depth = curDepth + 1;
    push(cs, frame);

    CallItem *topFrame = peek(cs);
    if (topFrame && topFrame->depth > maxCallDepth) {
        maxCallDepth = topFrame->depth;
    }

    char note[256];
    if (callerName != NULL) {
        snprintf(note, sizeof(note), "Called %s() from %s() at line %d",
                 fn->name, callerName, callLine);
    } else {
        snprintf(note, sizeof(note), "Entered %s() at line %d", fn->name, callLine);
    }
    recordCallStep(callLine, "CALL_PUSH", fn->name, cs, note);

    int localBraceDepth = 0;
    int pendingControlHeader = 0; /* 1 while inside if/for/while/switch (...) */
    int controlHeaderParen = 0;
    int controlHeaderSeenParen = 0;
    int pendingControlStmt = 0;   /* >0 when inside an unbraced control body */
    int returnedTopLevel = 0;
    int returnLine = tokens[fn->closeBraceIdx].line;

    for (int i = fn->openBraceIdx + 1; i < fn->closeBraceIdx; i++) {
        const Token *tok = &tokens[i];
        if (tok->type == TOK_DELIM) {
            if (tok->lexeme[0] == '(') {
                if (pendingControlHeader) {
                    controlHeaderSeenParen = 1;
                    controlHeaderParen++;
                }
            } else if (tok->lexeme[0] == ')') {
                if (pendingControlHeader && controlHeaderParen > 0) {
                    controlHeaderParen--;
                    if (controlHeaderSeenParen && controlHeaderParen == 0) {
                        pendingControlHeader = 0;
                        pendingControlStmt++;
                    }
                }
            } else if (tok->lexeme[0] == '{') {
                if (localBraceDepth == 0 && pendingControlStmt > 0) {
                    pendingControlStmt = 0;
                }
                localBraceDepth++;
            } else if (tok->lexeme[0] == '}') {
                if (localBraceDepth > 0) localBraceDepth--;
            }
            continue;
        }

        if (tok->type == TOK_SEMI) {
            if (localBraceDepth == 0 && !pendingControlHeader && pendingControlStmt > 0) {
                pendingControlStmt = 0;
            }
            continue;
        }

        if (tok->type == TOK_KEYWORD) {
            if (strcmp(tok->lexeme, "if") == 0 ||
                strcmp(tok->lexeme, "for") == 0 ||
                strcmp(tok->lexeme, "while") == 0 ||
                strcmp(tok->lexeme, "switch") == 0) {
                pendingControlHeader = 1;
                controlHeaderParen = 0;
                controlHeaderSeenParen = 0;
                continue;
            }
            if (strcmp(tok->lexeme, "else") == 0) {
                if (localBraceDepth == 0) {
                    pendingControlStmt++;
                }
                continue;
            }
            if (strcmp(tok->lexeme, "return") == 0) {
                /* Scan any function calls in the return expression up to ';' */
                int semiIdx = i + 1;
                while (semiIdx < fn->closeBraceIdx && tokens[semiIdx].type != TOK_SEMI) {
                    semiIdx++;
                }
                if (semiIdx > i + 1) {
                    scanRangeForCalls(cs, i + 1, semiIdx - 1, fn->name);
                }
                if (localBraceDepth == 0 && pendingControlStmt == 0) {
                    returnedTopLevel = 1;
                    returnLine = tok->line;
                    break;
                }
                if (localBraceDepth == 0 && pendingControlStmt > 0) {
                    pendingControlStmt = 0;
                }
                i = semiIdx;
                continue;
            }
        }

        if (tok->type == TOK_IDENT &&
            !isControlOrBuiltinKeyword(tok->lexeme) &&
            i + 1 < fn->closeBraceIdx &&
            tokens[i + 1].type == TOK_DELIM &&
            tokens[i + 1].lexeme[0] == '(') {
            int closeParen = findMatchingParen(i + 1, fn->closeBraceIdx - 1);
            if (closeParen < 0) continue;

            if (closeParen > i + 2) {
                scanRangeForCalls(cs, i + 2, closeParen - 1, fn->name);
            }

            const char *callee = tok->lexeme;
            int innerCallLine = tok->line;
            int calleeIdx = findFunctionDef(callee);

            if (calleeIdx >= 0) {
                simulateFunction(cs, calleeIdx, innerCallLine, fn->name);
            } else {
                int nowDepth = cs->top + 1;
                if (nowDepth < MAX_CALL_TRACE_DEPTH &&
                    !isFull(cs) &&
                    callStackStepCount + nowDepth + 3 < MAX_CALL_STEPS) {
                    CallItem extItem;
                    snprintf(extItem.funcName, sizeof(extItem.funcName), "%s", callee);
                    extItem.line = innerCallLine;
                    extItem.depth = nowDepth + 1;
                    push(cs, extItem);
                    if (cs->top + 1 > maxCallDepth) maxCallDepth = cs->top + 1;

                    snprintf(note, sizeof(note), "Called %s() from %s() at line %d",
                             callee, fn->name, innerCallLine);
                    recordCallStep(innerCallLine, "CALL_PUSH", callee, cs, note);

                    CallItem popped;
                    pop(cs, &popped);
                    snprintf(note, sizeof(note), "Returned from %s() to %s() at line %d",
                             callee, fn->name, innerCallLine);
                    recordCallStep(innerCallLine, "RETURN_POP", callee, cs, note);
                }
            }

            i = closeParen;
        }
    }

    CallItem popped;
    pop(cs, &popped);
    if (returnedTopLevel) {
        snprintf(note, sizeof(note), "Returned from %s() at line %d", fn->name, returnLine);
    } else {
        snprintf(note, sizeof(note), "Exited %s() at line %d", fn->name, returnLine);
    }
    recordCallStep(returnLine, "RETURN_POP", fn->name, cs, note);
}

static void runCallStackSimulator(void) {
    collectFunctionDefs();
    if (funcCount == 0) return;

    int entryIdx = findFunctionDef("main");
    if (entryIdx < 0) entryIdx = 0;

    CallStack cs;
    initStack(&cs);
    simulateFunction(&cs, entryIdx, funcs[entryIdx].defLine, NULL);
}

/* ============================================================================
 * 7. JSON Serialization
 * ============================================================================ */

static void printAnalysisJson(void) {
    int isValid = (totalErrorCount == 0) ? 1 : 0;

    puts("{");
    printf("  \"isValid\": %s,\n", isValid ? "true" : "false");

    puts("  \"summary\": {");
    printf("    \"totalLines\": %d,\n", totalLines);
    printf("    \"tokensScanned\": %d,\n", tokenCount);
    printf("    \"maxBracketDepth\": %d,\n", maxBracketDepth);
    printf("    \"maxControlDepth\": %d,\n", maxControlDepth);
    printf("    \"maxCallDepth\": %d,\n", maxCallDepth);
    fputs("    \"timeComplexity\": ", stdout); printJsonString("O(n)"); puts(",");
    fputs("    \"spaceComplexity\": ", stdout); printJsonString("O(n)"); puts("");
    puts("  },");

    puts("  \"errors\": [");
    for (int i = 0; i < errorCount; i++) {
        const ErrorItem *e = &errors[i];
        puts("    {");
        fputs("      \"type\": ", stdout); printJsonString(e->type); puts(",");
        fputs("      \"message\": ", stdout); printJsonString(e->message); puts(",");
        printf("      \"line\": %d,\n", e->line);
        printf("      \"col\": %d", e->col);
        if (e->hasExpected) {
            puts(",");
            fputs("      \"expected\": ", stdout); printJsonString(e->expected);
        }
        if (e->hasFound) {
            puts(",");
            fputs("      \"found\": ", stdout); printJsonString(e->found);
        }
        puts("");
        printf("    }%s\n", (i + 1 < errorCount) ? "," : "");
    }
    puts("  ],");

    puts("  \"syntaxSteps\": [");
    for (int i = 0; i < syntaxStepCount; i++) {
        const SyntaxStep *st = &syntaxSteps[i];
        puts("    {");
        printf("      \"stepIndex\": %d,\n", st->stepIndex);
        printf("      \"line\": %d,\n", st->line);
        printf("      \"col\": %d,\n", st->col);
        fputs("      \"action\": ", stdout); printJsonString(st->action); puts(",");
        fputs("      \"symbol\": ", stdout); printJsonString(st->symbol); puts(",");
        fputs("      \"stackType\": ", stdout); printJsonString(st->stackType); puts(",");
        fputs("      \"reason\": ", stdout); printJsonString(st->reason); puts(",");
        puts("      \"stackSnapshot\": [");
        for (int j = 0; j < st->snapshotCount; j++) {
            const SnapshotItem *snap = &snapshotPool[st->snapshotStart + j];
            fputs("        { \"symbol\": ", stdout);
            printJsonString(snap->symbol);
            printf(", \"line\": %d, \"col\": %d }%s\n",
                   snap->line, snap->col,
                   (j + 1 < st->snapshotCount) ? "," : "");
        }
        puts("      ],");
        printf("      \"isError\": %s\n", st->isError ? "true" : "false");
        printf("    }%s\n", (i + 1 < syntaxStepCount) ? "," : "");
    }
    puts("  ],");

    puts("  \"callStackSteps\": [");
    for (int i = 0; i < callStackStepCount; i++) {
        const CallStackStep *cs = &callStackSteps[i];
        puts("    {");
        printf("      \"stepIndex\": %d,\n", cs->stepIndex);
        printf("      \"line\": %d,\n", cs->line);
        fputs("      \"action\": ", stdout); printJsonString(cs->action); puts(",");
        fputs("      \"functionName\": ", stdout); printJsonString(cs->functionName); puts(",");
        fputs("      \"callStackSnapshot\": [", stdout);
        for (int j = 0; j < cs->snapshotCount; j++) {
            if (j > 0) fputs(", ", stdout);
            printJsonString(cs->snapshot[j]);
        }
        puts("],");
        fputs("      \"note\": ", stdout); printJsonString(cs->note); puts("");
        printf("    }%s\n", (i + 1 < callStackStepCount) ? "," : "");
    }
    puts("  ]");

    puts("}");
}

/* ============================================================================
 * 8. Entry Point
 * ============================================================================ */

int main(void) {
    size_t totalRead = 0;
    while (totalRead < MAX_INPUT_BYTES + 1) {
        size_t chunk = fread(srcBuf + totalRead, 1, (MAX_INPUT_BYTES + 1) - totalRead, stdin);
        if (chunk == 0) break;
        totalRead += chunk;
    }

    if (ferror(stdin)) {
        fprintf(stderr, "Error: failed reading stdin\n");
        return 1;
    }
    if (totalRead > MAX_INPUT_BYTES) {
        fprintf(stderr, "Error: input exceeds 100 KB limit (%d bytes)\n", MAX_INPUT_BYTES);
        return 1;
    }

    srcBuf[totalRead] = '\0';

    runLexer(srcBuf, totalRead);
    runSyntaxValidator();
    runCallStackSimulator();
    printAnalysisJson();

    return 0;
}

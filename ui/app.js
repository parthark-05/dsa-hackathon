import { PRESETS } from './presets.js';

const C_KEYWORDS = new Set([
  'if', 'else', 'for', 'while', 'switch', 'case', 'default', 'break',
  'continue', 'return', 'sizeof', 'struct', 'typedef', 'const',
]);

const C_TYPES = new Set([
  'int', 'void', 'char', 'float', 'double', 'long', 'short', 'unsigned', 'signed',
]);

const CUSTOM_PROGRAMS_KEY = 'stacktrace_custom_programs_v1';

function loadCustomPrograms() {
  try {
    const raw = localStorage.getItem(CUSTOM_PROGRAMS_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch (_err) {
    return [];
  }
}

function saveCustomPrograms(list) {
  try {
    localStorage.setItem(CUSTOM_PROGRAMS_KEY, JSON.stringify(list));
  } catch (_err) {
    // Ignore storage quota errors
  }
}

const state = {
  activePresetId: PRESETS[0].id,
  customPrograms: loadCustomPrograms(),
  code: PRESETS[0].code,
  dirty: false,
  loading: false,
  minimalView: false,
  analysis: null,
  latencyMs: null,
  activeTab: 'syntax', // 'syntax' | 'call'
  syntaxFilter: 'ALL', // 'ALL' | 'DELIMITER' | 'CONTROL' | 'ERROR'
  syntaxStepIdx: 0,
  callStepIdx: 0,
  syntaxPlaying: false,
  callPlaying: false,
  syntaxSpeed: 1,
  callSpeed: 1,
  syntaxTimer: null,
  callTimer: null,
};

const el = {
  minimalViewBtn: document.getElementById('minimal-view-btn'),
  toggleAddProgramBtn: document.getElementById('toggle-add-program-btn'),
  customProgramDrawer: document.getElementById('custom-program-drawer'),
  useEditorCodeBtn: document.getElementById('use-editor-code-btn'),
  customProgramName: document.getElementById('custom-program-name'),
  customProgramCode: document.getElementById('custom-program-code'),
  cancelCustomProgramBtn: document.getElementById('cancel-custom-program-btn'),
  presetButtons: document.getElementById('preset-buttons'),
  healthPill: document.getElementById('health-pill'),
  healthText: document.getElementById('health-text'),
  analyzeBtn: document.getElementById('analyze-btn'),
  resetBtn: document.getElementById('reset-btn'),
  verdictBadge: document.getElementById('verdict-badge'),
  verdictText: document.getElementById('verdict-text'),
  metricTime: document.getElementById('metric-time'),
  metricSpace: document.getElementById('metric-space'),
  metricBracket: document.getElementById('metric-bracket'),
  metricControl: document.getElementById('metric-control'),
  metricCall: document.getElementById('metric-call'),
  metricTokens: document.getElementById('metric-tokens'),
  metricLatency: document.getElementById('metric-latency'),
  codeInput: document.getElementById('code-input'),
  editorGutter: document.getElementById('editor-gutter'),
  editorBackdrop: document.getElementById('editor-backdrop'),
  cursorPos: document.getElementById('cursor-pos'),
  docStats: document.getElementById('doc-stats'),
  statusNote: document.getElementById('status-note'),
  errorsCount: document.getElementById('errors-count'),
  errorsList: document.getElementById('errors-list'),
  tabBtnSyntax: document.getElementById('tab-btn-syntax'),
  tabBtnCall: document.getElementById('tab-btn-call'),
  tabPanelSyntax: document.getElementById('tab-panel-syntax'),
  tabPanelCall: document.getElementById('tab-panel-call'),
  syntaxCountBadge: document.getElementById('syntax-count-badge'),
  callCountBadge: document.getElementById('call-count-badge'),
  synPrevBtn: document.getElementById('syn-prev-btn'),
  synPlayBtn: document.getElementById('syn-play-btn'),
  synNextBtn: document.getElementById('syn-next-btn'),
  synScrubber: document.getElementById('syn-scrubber'),
  synStepCounter: document.getElementById('syn-step-counter'),
  synFilters: document.getElementById('syn-filters'),
  synStepBanner: document.getElementById('syn-step-banner'),
  synActionPill: document.getElementById('syn-action-pill'),
  synStacktypePill: document.getElementById('syn-stacktype-pill'),
  synLocPill: document.getElementById('syn-loc-pill'),
  synReasonText: document.getElementById('syn-reason-text'),
  delimCard: document.getElementById('delim-stage').closest('.tower-card'),
  ctrlCard: document.getElementById('ctrl-stage').closest('.tower-card'),
  delimTopVal: document.getElementById('delim-top-val'),
  ctrlTopVal: document.getElementById('ctrl-top-val'),
  delimBlocks: document.getElementById('delim-blocks'),
  ctrlBlocks: document.getElementById('ctrl-blocks'),
  delimCount: document.getElementById('delim-count'),
  ctrlCount: document.getElementById('ctrl-count'),
  synTraceList: document.getElementById('syn-trace-list'),
  callPrevBtn: document.getElementById('call-prev-btn'),
  callPlayBtn: document.getElementById('call-play-btn'),
  callNextBtn: document.getElementById('call-next-btn'),
  callScrubber: document.getElementById('call-scrubber'),
  callStepCounter: document.getElementById('call-step-counter'),
  callStepBanner: document.getElementById('call-step-banner'),
  callActionPill: document.getElementById('call-action-pill'),
  callFuncPill: document.getElementById('call-func-pill'),
  callLocPill: document.getElementById('call-loc-pill'),
  callNoteText: document.getElementById('call-note-text'),
  callCard: document.getElementById('call-stage').closest('.tower-card'),
  callTopVal: document.getElementById('call-top-val'),
  callBlocks: document.getElementById('call-blocks'),
  callCount: document.getElementById('call-count'),
  callTraceList: document.getElementById('call-trace-list'),
};

function escapeHtml(str) {
  return str
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function getFilteredSyntaxSteps() {
  const all = state.analysis?.syntaxSteps || [];
  if (state.syntaxFilter === 'ALL') return all;
  if (state.syntaxFilter === 'ERROR') return all.filter((s) => s.isError || s.action === 'ERROR');
  return all.filter((s) => s.stackType === state.syntaxFilter);
}

function getActiveStepInfo() {
  if (state.activeTab === 'call') {
    const steps = state.analysis?.callStackSteps || [];
    const step = steps[state.callStepIdx] || null;
    return { tab: 'call', line: step?.line || null, col: null, isError: false };
  }
  const steps = getFilteredSyntaxSteps();
  const step = steps[state.syntaxStepIdx] || null;
  return {
    tab: 'syntax',
    line: step?.line || null,
    col: step?.col || null,
    isError: Boolean(step?.isError || step?.action === 'ERROR'),
  };
}

function getErrorMapByLine() {
  const map = new Map();
  const errors = state.analysis?.errors || [];
  for (const err of errors) {
    if (!map.has(err.line)) map.set(err.line, []);
    map.get(err.line).push(err);
  }
  return map;
}

/**
 * Colorizes a single line purely for display, while highlighting
 * optional active-step or error column positions without altering text layout.
 */
function renderDecoratedLine(lineText, lineNumber, activeInfo, lineErrors, inBlockComment) {
  const activeCol = activeInfo.line === lineNumber && activeInfo.col ? activeInfo.col : null;
  const errorCols = new Set((lineErrors || []).map((e) => e.col).filter(Boolean));
  const len = lineText.length;

  // Build per-character CSS class tokens for simple visual C highlighting
  const classes = new Array(len).fill('');
  let i = 0;
  let blockComment = inBlockComment;
  while (i < len) {
    if (blockComment) {
      classes[i] = 'tok-comment';
      if (lineText[i] === '*' && lineText[i + 1] === '/') {
        if (i + 1 < len) classes[i + 1] = 'tok-comment';
        i += 2;
        blockComment = false;
        continue;
      }
      i++;
      continue;
    }

    const ch = lineText[i];
    if (ch === '/' && lineText[i + 1] === '*') {
      classes[i] = 'tok-comment';
      classes[i + 1] = 'tok-comment';
      i += 2;
      blockComment = true;
      continue;
    }
    if (ch === '/' && lineText[i + 1] === '/') {
      for (let k = i; k < len; k++) classes[k] = 'tok-comment';
      break;
    }
    if (ch === '#') {
      for (let k = i; k < len; k++) classes[k] = 'tok-preproc';
      break;
    }
    if (ch === '"' || ch === "'") {
      const quote = ch;
      let k = i + 1;
      while (k < len) {
        if (lineText[k] === '\\' && k + 1 < len) {
          k += 2;
          continue;
        }
        if (lineText[k] === quote) {
          k++;
          break;
        }
        k++;
      }
      for (let m = i; m < k; m++) classes[m] = 'tok-string';
      i = k;
      continue;
    }
    if (/[A-Za-z_]/.test(ch)) {
      let k = i + 1;
      while (k < len && /[A-Za-z0-9_]/.test(lineText[k])) k++;
      const word = lineText.slice(i, k);
      const cls = C_KEYWORDS.has(word) ? 'tok-keyword' : C_TYPES.has(word) ? 'tok-type' : '';
      if (cls) {
        for (let m = i; m < k; m++) classes[m] = cls;
      }
      i = k;
      continue;
    }
    if (/[0-9]/.test(ch)) {
      let k = i + 1;
      while (k < len && /[0-9xXa-fA-F.]/.test(lineText[k])) k++;
      for (let m = i; m < k; m++) classes[m] = 'tok-number';
      i = k;
      continue;
    }
    i++;
  }

  let html = '';
  for (let idx = 0; idx < len; idx++) {
    const col = idx + 1;
    let cls = classes[idx];
    if (errorCols.has(col)) cls = `${cls} tok-error-col`.trim();
    if (activeCol === col) cls = `${cls} tok-active-col`.trim();
    const ch = escapeHtml(lineText[idx]);
    html += cls ? `<span class="${cls}">${ch}</span>` : ch;
  }

  return { html: html || ' ', nextBlockComment: blockComment };
}

function renderEditor() {
  const lines = state.code.split('\n');
  const activeInfo = getActiveStepInfo();
  const errorMap = getErrorMapByLine();

  // Gutter
  const gutterFrag = document.createDocumentFragment();
  for (let i = 0; i < lines.length; i++) {
    const lineNum = i + 1;
    const div = document.createElement('div');
    div.className = 'gutter-line';
    const hasErr = errorMap.has(lineNum);
    const isActive = activeInfo.line === lineNum;
    if (hasErr) div.classList.add('is-error');
    if (isActive) div.classList.add('is-active');

    if (hasErr || isActive) {
      const marker = document.createElement('span');
      marker.className = `gutter-marker ${hasErr ? 'mark-error' : 'mark-active'}`;
      div.appendChild(marker);
    }

    const numSpan = document.createElement('span');
    numSpan.textContent = String(lineNum);
    div.appendChild(numSpan);
    gutterFrag.appendChild(div);
  }
  el.editorGutter.replaceChildren(gutterFrag);

  // Backdrop lines
  let inBlockComment = false;
  const linesHtml = lines
    .map((lineText, idx) => {
      const lineNum = idx + 1;
      const lineErrors = errorMap.get(lineNum);
      const isActive = activeInfo.line === lineNum;
      const lineClasses = ['code-line'];
      if (lineErrors) lineClasses.push('is-error-line');
      if (isActive) lineClasses.push('is-active-line');
      const decorated = renderDecoratedLine(lineText, lineNum, activeInfo, lineErrors, inBlockComment);
      inBlockComment = decorated.nextBlockComment;
      return `<span class="${lineClasses.join(' ')}">${decorated.html}</span>`;
    })
    .join('');
  el.editorBackdrop.innerHTML = linesHtml;

  el.docStats.textContent = `${lines.length} lines \u00b7 ${state.code.length} chars`;
  syncEditorScroll();
}

function syncEditorScroll() {
  el.editorGutter.scrollTop = el.codeInput.scrollTop;
  el.editorBackdrop.scrollTop = el.codeInput.scrollTop;
  el.editorBackdrop.scrollLeft = el.codeInput.scrollLeft;
}

function scrollLineIntoView(lineNum) {
  if (!lineNum) return;
  const lineHeight = parseFloat(getComputedStyle(el.codeInput).lineHeight) || 26;
  const targetTop = Math.max(0, (lineNum - 4) * lineHeight);
  el.codeInput.scrollTop = targetTop;
  syncEditorScroll();
}

function updateCursorReadout() {
  const pos = el.codeInput.selectionStart || 0;
  const before = state.code.slice(0, pos);
  const rows = before.split('\n');
  el.cursorPos.textContent = `Ln ${rows.length}, Col ${rows[rows.length - 1].length + 1}`;
}

function renderSummaryAndErrors() {
  const data = state.analysis;
  if (!data) {
    el.verdictBadge.className = 'verdict-badge is-idle';
    el.verdictText.textContent = 'READY TO ANALYZE';
    el.metricBracket.textContent = '—';
    el.metricControl.textContent = '—';
    el.metricCall.textContent = '—';
    el.metricTokens.textContent = '—';
    el.metricLatency.textContent = '—';
    el.errorsCount.className = 'errors-count';
    el.errorsCount.textContent = '0 ERRORS';
    el.errorsList.innerHTML = '<div class="errors-empty">Run analysis to inspect syntax and control-flow diagnostics.</div>';
    el.syntaxCountBadge.textContent = '0';
    el.callCountBadge.textContent = '0';
    return;
  }

  const errors = data.errors || [];
  if (state.dirty) {
    el.verdictBadge.className = 'verdict-badge is-stale';
    el.verdictText.textContent = 'EDITED · RE-RUN ANALYZER';
  } else if (data.isValid) {
    el.verdictBadge.className = 'verdict-badge is-valid';
    el.verdictText.textContent = 'SYNTAX VALID · 0 ERRORS';
  } else {
    el.verdictBadge.className = 'verdict-badge is-error';
    el.verdictText.textContent = `SYNTAX ERRORS (${errors.length})`;
  }

  const s = data.summary || {};
  el.metricTime.textContent = s.timeComplexity || 'O(n)';
  el.metricSpace.textContent = s.spaceComplexity || 'O(n)';
  el.metricBracket.textContent = s.maxBracketDepth ?? '—';
  el.metricControl.textContent = s.maxControlDepth ?? '—';
  el.metricCall.textContent = s.maxCallDepth ?? '—';
  el.metricTokens.textContent = s.tokensScanned ?? '—';
  el.metricLatency.textContent = state.latencyMs !== null ? `${state.latencyMs.toFixed(1)} ms` : '—';

  el.syntaxCountBadge.textContent = String((data.syntaxSteps || []).length);
  el.callCountBadge.textContent = String((data.callStackSteps || []).length);

  if (errors.length === 0) {
    el.errorsCount.className = 'errors-count is-clean';
    el.errorsCount.textContent = '0 ERRORS';
    el.errorsList.innerHTML = '<div class="errors-clean">All delimiters and control-flow structures balanced cleanly in O(n) pass.</div>';
  } else {
    el.errorsCount.className = 'errors-count has-errors';
    el.errorsCount.textContent = `${errors.length} ERROR${errors.length > 1 ? 'S' : ''}`;
    const frag = document.createDocumentFragment();
    errors.forEach((err) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'error-item';
      btn.innerHTML = `
        <span class="error-type-tag">${escapeHtml(err.type || 'ERROR')}</span>
        <span class="error-msg" title="${escapeHtml(err.message || '')}">${escapeHtml(err.message || '')}</span>
        <span class="error-loc">L${err.line}:C${err.col}</span>
      `;
      btn.addEventListener('click', () => jumpToError(err));
      frag.appendChild(btn);
    });
    el.errorsList.replaceChildren(frag);
  }
}

function jumpToError(err) {
  stopPlayback('syntax');
  setActiveTab('syntax');
  const steps = getFilteredSyntaxSteps();
  let matchIdx = steps.findIndex((s) => (s.isError || s.action === 'ERROR') && s.line === err.line && s.col === err.col);
  if (matchIdx < 0 && state.syntaxFilter !== 'ALL') {
    state.syntaxFilter = 'ALL';
    renderFilterChips();
    const allSteps = state.analysis?.syntaxSteps || [];
    matchIdx = allSteps.findIndex((s) => (s.isError || s.action === 'ERROR') && s.line === err.line && s.col === err.col);
  }
  if (matchIdx >= 0) {
    state.syntaxStepIdx = matchIdx;
  }
  renderSyntaxView();
  renderEditor();
  scrollLineIntoView(err.line);
}

/**
 * Reads the latest Delimiter & Control snapshots emitted by the C backend up to
 * the currently selected step (preserving exact C stack state without JS parsing).
 */
function getDualSnapshotsAtStep(filteredSteps, idx) {
  const allSteps = state.analysis?.syntaxSteps || [];
  const current = filteredSteps[idx] || null;
  if (!current) return { delimiter: [], control: [], current: null };

  let delimiter = [];
  let control = [];
  for (let i = 0; i < allSteps.length; i++) {
    const st = allSteps[i];
    if (st.stepIndex > current.stepIndex) break;
    if (st.stackType === 'DELIMITER') delimiter = st.stackSnapshot || [];
    if (st.stackType === 'CONTROL') control = st.stackSnapshot || [];
  }
  return { delimiter, control, current };
}

function renderStackBlocks(container, items, emptyLabel) {
  if (!items.length) {
    container.innerHTML = `<div class="stack-empty-msg">${escapeHtml(emptyLabel)}</div>`;
    return;
  }
  const frag = document.createDocumentFragment();
  items.forEach((item, idx) => {
    const div = document.createElement('div');
    const isTop = idx === items.length - 1;
    div.className = `stack-block depth-${idx % 4}${isTop ? ' is-top' : ''}`;
    div.innerHTML = `
      <span class="block-idx">${String(idx + 1).padStart(2, '0')}</span>
      <span class="block-sym">${escapeHtml(item.symbol)}</span>
      <span class="block-loc">${isTop ? '<span class="top-tag">TOP</span> ' : ''}L${item.line}:C${item.col}</span>
    `;
    frag.appendChild(div);
  });
  container.replaceChildren(frag);
}

function renderSyntaxView() {
  const steps = getFilteredSyntaxSteps();
  const total = steps.length;
  if (state.syntaxStepIdx >= total) state.syntaxStepIdx = Math.max(0, total - 1);

  el.synPrevBtn.disabled = total === 0 || state.syntaxStepIdx <= 0;
  el.synNextBtn.disabled = total === 0 || state.syntaxStepIdx >= total - 1;
  el.synPlayBtn.disabled = total === 0;
  el.synPlayBtn.textContent = state.syntaxPlaying ? 'Pause' : 'Play';
  el.synScrubber.max = String(Math.max(0, total - 1));
  el.synScrubber.value = String(total ? state.syntaxStepIdx : 0);
  el.synStepCounter.textContent = `STEP ${total ? state.syntaxStepIdx + 1 : 0} / ${total}`;

  const { delimiter, control, current } = getDualSnapshotsAtStep(steps, state.syntaxStepIdx);

  el.delimCard.classList.remove('is-highlighted', 'is-error-flash');
  el.ctrlCard.classList.remove('is-highlighted', 'is-error-flash');

  if (!current) {
    el.synStepBanner.className = 'step-banner is-idle';
    el.synActionPill.textContent = 'IDLE';
    el.synStacktypePill.textContent = '—';
    el.synLocPill.textContent = 'Ln —, Col —';
    el.synReasonText.textContent = state.analysis
      ? 'No steps match the current filter.'
      : 'Click Analyze Code or select a preset to trace stack operations.';
  } else {
    const isErr = Boolean(current.isError || current.action === 'ERROR');
    const modeClass = isErr ? 'is-error' : current.action === 'POP' ? 'is-pop' : 'is-push';
    el.synStepBanner.className = `step-banner ${modeClass}`;
    el.synActionPill.textContent = `${current.action} '${current.symbol}'`;
    el.synStacktypePill.textContent = `${current.stackType} STACK`;
    el.synLocPill.textContent = `Ln ${current.line}, Col ${current.col}`;
    el.synReasonText.textContent = current.reason || '';

    const activeCard = current.stackType === 'CONTROL' ? el.ctrlCard : el.delimCard;
    activeCard.classList.add(isErr ? 'is-error-flash' : 'is-highlighted');
  }

  el.delimTopVal.textContent = delimiter.length ? delimiter[delimiter.length - 1].symbol : '—';
  el.delimCount.textContent = `${delimiter.length} ITEM${delimiter.length === 1 ? '' : 'S'}`;
  renderStackBlocks(el.delimBlocks, delimiter, 'Delimiter stack empty');

  el.ctrlTopVal.textContent = control.length ? control[control.length - 1].symbol : '—';
  el.ctrlCount.textContent = `${control.length} ITEM${control.length === 1 ? '' : 'S'}`;
  renderStackBlocks(el.ctrlBlocks, control, 'Control stack empty');

  // Trace log list
  if (!total) {
    el.synTraceList.innerHTML = '<div class="errors-empty">No syntax steps available.</div>';
    return;
  }
  const frag = document.createDocumentFragment();
  steps.forEach((st, idx) => {
    const row = document.createElement('button');
    row.type = 'button';
    const isErr = Boolean(st.isError || st.action === 'ERROR');
    row.className = `trace-row${idx === state.syntaxStepIdx ? ' is-current' : ''}${isErr ? ' is-err' : ''}`;
    const actCls = isErr ? 'act-err' : st.action === 'POP' ? 'act-pop' : 'act-push';
    row.innerHTML = `
      <span>#${st.stepIndex + 1}</span>
      <span class="trace-row-act ${actCls}">${escapeHtml(st.action)} ${escapeHtml(st.symbol)}</span>
      <span class="trace-row-msg">${escapeHtml(st.stackType)} · ${escapeHtml(st.reason)}</span>
      <span>L${st.line}:${st.col}</span>
    `;
    row.addEventListener('click', () => {
      stopPlayback('syntax');
      state.syntaxStepIdx = idx;
      renderSyntaxView();
      renderEditor();
      scrollLineIntoView(st.line);
    });
    frag.appendChild(row);
  });
  el.synTraceList.replaceChildren(frag);
  const activeRow = el.synTraceList.children[state.syntaxStepIdx];
  if (activeRow) activeRow.scrollIntoView({ block: 'nearest' });
}

function renderCallView() {
  const steps = state.analysis?.callStackSteps || [];
  const total = steps.length;
  if (state.callStepIdx >= total) state.callStepIdx = Math.max(0, total - 1);

  el.callPrevBtn.disabled = total === 0 || state.callStepIdx <= 0;
  el.callNextBtn.disabled = total === 0 || state.callStepIdx >= total - 1;
  el.callPlayBtn.disabled = total === 0;
  el.callPlayBtn.textContent = state.callPlaying ? 'Pause' : 'Play';
  el.callScrubber.max = String(Math.max(0, total - 1));
  el.callScrubber.value = String(total ? state.callStepIdx : 0);
  el.callStepCounter.textContent = `STEP ${total ? state.callStepIdx + 1 : 0} / ${total}`;

  const current = steps[state.callStepIdx] || null;
  const snapshot = current?.callStackSnapshot || [];

  el.callCard.classList.remove('is-highlighted');
  if (!current) {
    el.callStepBanner.className = 'step-banner is-idle';
    el.callActionPill.textContent = 'IDLE';
    el.callFuncPill.textContent = '—';
    el.callLocPill.textContent = 'Ln —';
    el.callNoteText.textContent = state.analysis
      ? 'No C function definitions or calls detected.'
      : 'Run analysis on a C program with functions to trace runtime call frames.';
  } else {
    const modeClass = current.action === 'RETURN_POP' ? 'is-pop' : 'is-push';
    el.callStepBanner.className = `step-banner ${modeClass}`;
    el.callActionPill.textContent = current.action;
    el.callFuncPill.textContent = `${current.functionName}()`;
    el.callLocPill.textContent = `Ln ${current.line}`;
    el.callNoteText.textContent = current.note || '';
    el.callCard.classList.add('is-highlighted');
  }

  el.callTopVal.textContent = snapshot.length ? snapshot[snapshot.length - 1] : '—';
  el.callCount.textContent = `${snapshot.length} FRAME${snapshot.length === 1 ? '' : 'S'}`;

  if (!snapshot.length) {
    el.callBlocks.innerHTML = '<div class="stack-empty-msg">Call stack empty</div>';
  } else {
    const frag = document.createDocumentFragment();
    snapshot.forEach((fnLabel, idx) => {
      const div = document.createElement('div');
      const isTop = idx === snapshot.length - 1;
      div.className = `stack-block call-frame depth-${idx % 4}${isTop ? ' is-top' : ''}`;
      div.innerHTML = `
        <span class="block-idx">0x${String(idx + 1).padStart(2, '0')}</span>
        <span class="block-sym">${escapeHtml(fnLabel)}</span>
        <span class="block-loc">${isTop ? '<span class="top-tag">ACTIVE</span>' : `DEPTH ${idx + 1}`}</span>
      `;
      frag.appendChild(div);
    });
    el.callBlocks.replaceChildren(frag);
  }

  if (!total) {
    el.callTraceList.innerHTML = '<div class="errors-empty">No call stack steps recorded.</div>';
    return;
  }
  const listFrag = document.createDocumentFragment();
  steps.forEach((st, idx) => {
    const row = document.createElement('button');
    row.type = 'button';
    row.className = `trace-row${idx === state.callStepIdx ? ' is-current' : ''}`;
    const actCls = st.action === 'RETURN_POP' ? 'act-pop' : 'act-push';
    row.innerHTML = `
      <span>#${st.stepIndex + 1}</span>
      <span class="trace-row-act ${actCls}">${escapeHtml(st.action === 'CALL_PUSH' ? 'PUSH' : 'POP')}</span>
      <span class="trace-row-msg">${escapeHtml(st.note || st.functionName)}</span>
      <span>L${st.line}</span>
    `;
    row.addEventListener('click', () => {
      stopPlayback('call');
      state.callStepIdx = idx;
      renderCallView();
      renderEditor();
      scrollLineIntoView(st.line);
    });
    listFrag.appendChild(row);
  });
  el.callTraceList.replaceChildren(listFrag);
  const activeRow = el.callTraceList.children[state.callStepIdx];
  if (activeRow) activeRow.scrollIntoView({ block: 'nearest' });
}

function setActiveTab(tab) {
  state.activeTab = tab;
  const isSyntax = tab === 'syntax';
  el.tabBtnSyntax.classList.toggle('is-active', isSyntax);
  el.tabBtnCall.classList.toggle('is-active', !isSyntax);
  el.tabBtnSyntax.setAttribute('aria-selected', String(isSyntax));
  el.tabBtnCall.setAttribute('aria-selected', String(!isSyntax));
  el.tabPanelSyntax.hidden = !isSyntax;
  el.tabPanelCall.hidden = isSyntax;
  renderEditor();
}

function stopPlayback(which) {
  if (which === 'syntax' || which === 'both') {
    state.syntaxPlaying = false;
    if (state.syntaxTimer) clearInterval(state.syntaxTimer);
    state.syntaxTimer = null;
  }
  if (which === 'call' || which === 'both') {
    state.callPlaying = false;
    if (state.callTimer) clearInterval(state.callTimer);
    state.callTimer = null;
  }
}

function togglePlayback(which) {
  if (which === 'syntax') {
    const steps = getFilteredSyntaxSteps();
    if (!steps.length) return;
    if (state.syntaxPlaying) {
      stopPlayback('syntax');
      renderSyntaxView();
      return;
    }
    if (state.syntaxStepIdx >= steps.length - 1) state.syntaxStepIdx = 0;
    state.syntaxPlaying = true;
    renderSyntaxView();
    state.syntaxTimer = setInterval(() => {
      const currentSteps = getFilteredSyntaxSteps();
      if (state.syntaxStepIdx >= currentSteps.length - 1) {
        stopPlayback('syntax');
        renderSyntaxView();
        return;
      }
      state.syntaxStepIdx++;
      renderSyntaxView();
      renderEditor();
    }, Math.round(680 / state.syntaxSpeed));
  } else {
    const steps = state.analysis?.callStackSteps || [];
    if (!steps.length) return;
    if (state.callPlaying) {
      stopPlayback('call');
      renderCallView();
      return;
    }
    if (state.callStepIdx >= steps.length - 1) state.callStepIdx = 0;
    state.callPlaying = true;
    renderCallView();
    state.callTimer = setInterval(() => {
      const currentSteps = state.analysis?.callStackSteps || [];
      if (state.callStepIdx >= currentSteps.length - 1) {
        stopPlayback('call');
        renderCallView();
        return;
      }
      state.callStepIdx++;
      renderCallView();
      renderEditor();
    }, Math.round(680 / state.callSpeed));
  }
}

function getAllPrograms() {
  return [...PRESETS, ...state.customPrograms];
}

function setSectionCollapsed(sectionName, collapsed) {
  const section = document.querySelector(`[data-section="${sectionName}"]`);
  const btn = document.querySelector(`[data-toggle-section="${sectionName}"]`);
  if (!section || !btn) return;
  section.classList.toggle('is-collapsed', collapsed);
  btn.setAttribute('aria-expanded', String(!collapsed));
  if (sectionName === 'summary') {
    btn.textContent = collapsed ? '+ Show Metrics' : '− Hide Metrics';
  } else {
    btn.textContent = collapsed ? '+ Show' : '− Hide';
  }
}

function toggleMinimalView(forceState) {
  state.minimalView = typeof forceState === 'boolean' ? forceState : !state.minimalView;
  el.minimalViewBtn.classList.toggle('is-active', state.minimalView);
  el.minimalViewBtn.setAttribute('aria-pressed', String(state.minimalView));
  el.minimalViewBtn.textContent = state.minimalView ? 'Full View' : 'Minimal View';

  if (state.minimalView) {
    setSectionCollapsed('summary', true);
    setSectionCollapsed('synLog', true);
    setSectionCollapsed('callLog', true);
    const hasErrors = (state.analysis?.errors || []).length > 0;
    setSectionCollapsed('diagnostics', !hasErrors);
  } else {
    ['presets', 'summary', 'editor', 'diagnostics', 'visualizer', 'synLog', 'callLog'].forEach((name) => {
      setSectionCollapsed(name, false);
    });
  }
}

function openCustomProgramDrawer(prefillFromEditor = false) {
  setSectionCollapsed('presets', false);
  el.customProgramDrawer.hidden = false;
  if (prefillFromEditor || !el.customProgramCode.value.trim()) {
    el.customProgramCode.value = prefillFromEditor
      ? state.code
      : `int main() {\n  int arr[2] = {1, 2};\n  if (arr[0] < arr[1]) {\n    return 1;\n  }\n  return 0;\n}\n`;
  }
  el.customProgramName.focus();
}

function deleteCustomProgram(id) {
  state.customPrograms = state.customPrograms.filter((p) => p.id !== id);
  saveCustomPrograms(state.customPrograms);
  if (state.activePresetId === id) {
    loadPreset(PRESETS[0]);
    return;
  }
  renderPresets();
}

function renderPresets() {
  const frag = document.createDocumentFragment();
  getAllPrograms().forEach((preset) => {
    const isCustom = Boolean(preset.isCustom);
    const group = document.createElement('div');
    group.className = 'preset-chip-group';

    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `preset-btn${state.activePresetId === preset.id ? ' is-active' : ''}`;
    btn.textContent = preset.label;
    btn.title = preset.description || 'Custom C program';
    btn.addEventListener('click', () => loadPreset(preset));
    group.appendChild(btn);

    if (isCustom) {
      const delBtn = document.createElement('button');
      delBtn.type = 'button';
      delBtn.className = 'preset-del-btn';
      delBtn.title = `Remove "${preset.label}"`;
      delBtn.setAttribute('aria-label', `Remove ${preset.label}`);
      delBtn.textContent = '×';
      delBtn.addEventListener('click', () => deleteCustomProgram(preset.id));
      group.appendChild(delBtn);
    }

    frag.appendChild(group);
  });
  el.presetButtons.replaceChildren(frag);
}

function renderFilterChips() {
  el.synFilters.querySelectorAll('.filter-chip').forEach((btn) => {
    btn.classList.toggle('is-active', btn.dataset.filter === state.syntaxFilter);
  });
}

async function checkHealth() {
  try {
    const res = await fetch('/api/health');
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const body = await res.json();
    if (body.status === 'ok') {
      el.healthPill.className = 'health-pill is-live';
      el.healthText.textContent = 'C ENGINE LIVE';
      return;
    }
    throw new Error('Unexpected health response');
  } catch (_err) {
    el.healthPill.className = 'health-pill is-offline';
    el.healthText.textContent = 'C ENGINE OFFLINE';
  }
}

async function analyzeCode() {
  if (state.loading) return;
  stopPlayback('both');
  state.loading = true;
  el.analyzeBtn.disabled = true;
  el.statusNote.textContent = 'Running 3-pass C analyzer...';

  const startedAt = performance.now();
  try {
    const response = await fetch('/api/analyze', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ code: state.code }),
    });
    const elapsed = performance.now() - startedAt;
    const payload = await response.json().catch(() => null);
    if (!response.ok) {
      throw new Error(payload?.error || `HTTP ${response.status}`);
    }
    state.analysis = payload;
    state.latencyMs = elapsed;
    state.dirty = false;
    state.syntaxStepIdx = 0;
    state.callStepIdx = 0;
    el.healthPill.className = 'health-pill is-live';
    el.healthText.textContent = 'C ENGINE LIVE';
    el.statusNote.textContent = `Analyzed via ./src/c/analyzer in ${elapsed.toFixed(1)} ms`;
  } catch (err) {
    el.healthPill.className = 'health-pill is-offline';
    el.healthText.textContent = 'ANALYZER ERROR';
    el.statusNote.textContent = `Backend error: ${err.message}`;
    el.verdictBadge.className = 'verdict-badge is-error';
    el.verdictText.textContent = 'BACKEND UNAVAILABLE';
  } finally {
    state.loading = false;
    el.analyzeBtn.disabled = false;
    renderSummaryAndErrors();
    renderSyntaxView();
    renderCallView();
    renderEditor();
  }
}

function loadPreset(preset) {
  stopPlayback('both');
  state.activePresetId = preset.id;
  state.code = preset.code;
  state.dirty = false;
  el.codeInput.value = preset.code;
  renderPresets();
  updateCursorReadout();
  if (preset.id === 'recursion') {
    setActiveTab('call');
  } else {
    setActiveTab('syntax');
  }
  analyzeCode();
}

function bindEvents() {
  el.analyzeBtn.addEventListener('click', analyzeCode);
  el.resetBtn.addEventListener('click', () => {
    const preset = getAllPrograms().find((p) => p.id === state.activePresetId) || PRESETS[0];
    loadPreset(preset);
  });

  el.minimalViewBtn.addEventListener('click', () => toggleMinimalView());

  document.querySelectorAll('[data-toggle-section]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const name = btn.dataset.toggleSection;
      const section = document.querySelector(`[data-section="${name}"]`);
      if (!section) return;
      setSectionCollapsed(name, !section.classList.contains('is-collapsed'));
    });
  });

  el.toggleAddProgramBtn.addEventListener('click', () => {
    if (el.customProgramDrawer.hidden) {
      openCustomProgramDrawer(false);
    } else {
      el.customProgramDrawer.hidden = true;
    }
  });

  el.useEditorCodeBtn.addEventListener('click', () => {
    el.customProgramCode.value = state.code;
  });

  el.cancelCustomProgramBtn.addEventListener('click', () => {
    el.customProgramDrawer.hidden = true;
  });

  el.customProgramDrawer.addEventListener('submit', (event) => {
    event.preventDefault();
    const label = el.customProgramName.value.trim();
    const code = el.customProgramCode.value;
    if (!label || !code.trim()) return;

    const customPreset = {
      id: `custom-${Date.now()}`,
      label,
      description: 'User custom C program',
      code: code.endsWith('\n') ? code : `${code}\n`,
      isCustom: true,
    };
    state.customPrograms = [...state.customPrograms, customPreset];
    saveCustomPrograms(state.customPrograms);
    el.customProgramName.value = '';
    el.customProgramCode.value = '';
    el.customProgramDrawer.hidden = true;
    loadPreset(customPreset);
  });

  el.codeInput.addEventListener('input', () => {
    state.code = el.codeInput.value;
    state.dirty = true;
    state.activePresetId = null;
    stopPlayback('both');
    renderPresets();
    renderSummaryAndErrors();
    renderEditor();
    updateCursorReadout();
    el.statusNote.textContent = 'Source modified · Press Analyze Code (Ctrl+Enter)';
  });

  el.codeInput.addEventListener('scroll', syncEditorScroll);
  el.codeInput.addEventListener('click', updateCursorReadout);
  el.codeInput.addEventListener('keyup', updateCursorReadout);

  el.codeInput.addEventListener('keydown', (event) => {
    if ((event.ctrlKey || event.metaKey) && event.key === 'Enter') {
      event.preventDefault();
      analyzeCode();
      return;
    }
    if (event.key === 'Tab') {
      event.preventDefault();
      const start = el.codeInput.selectionStart;
      const end = el.codeInput.selectionEnd;
      const val = el.codeInput.value;
      el.codeInput.value = `${val.slice(0, start)}  ${val.slice(end)}`;
      el.codeInput.selectionStart = el.codeInput.selectionEnd = start + 2;
      el.codeInput.dispatchEvent(new Event('input'));
    }
  });

  el.tabBtnSyntax.addEventListener('click', () => setActiveTab('syntax'));
  el.tabBtnCall.addEventListener('click', () => setActiveTab('call'));

  el.synPrevBtn.addEventListener('click', () => {
    stopPlayback('syntax');
    state.syntaxStepIdx = Math.max(0, state.syntaxStepIdx - 1);
    renderSyntaxView();
    renderEditor();
    scrollLineIntoView(getActiveStepInfo().line);
  });
  el.synNextBtn.addEventListener('click', () => {
    stopPlayback('syntax');
    const max = Math.max(0, getFilteredSyntaxSteps().length - 1);
    state.syntaxStepIdx = Math.min(max, state.syntaxStepIdx + 1);
    renderSyntaxView();
    renderEditor();
    scrollLineIntoView(getActiveStepInfo().line);
  });
  el.synPlayBtn.addEventListener('click', () => togglePlayback('syntax'));
  el.synScrubber.addEventListener('input', (e) => {
    stopPlayback('syntax');
    state.syntaxStepIdx = Number(e.target.value);
    renderSyntaxView();
    renderEditor();
    scrollLineIntoView(getActiveStepInfo().line);
  });

  document.querySelectorAll('.speed-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.syntaxSpeed = Number(btn.dataset.speed);
      document.querySelectorAll('.speed-btn').forEach((b) => b.classList.toggle('is-active', b === btn));
      if (state.syntaxPlaying) {
        stopPlayback('syntax');
        togglePlayback('syntax');
      }
    });
  });

  el.synFilters.querySelectorAll('.filter-chip').forEach((btn) => {
    btn.addEventListener('click', () => {
      stopPlayback('syntax');
      state.syntaxFilter = btn.dataset.filter;
      state.syntaxStepIdx = 0;
      renderFilterChips();
      renderSyntaxView();
      renderEditor();
    });
  });

  el.callPrevBtn.addEventListener('click', () => {
    stopPlayback('call');
    state.callStepIdx = Math.max(0, state.callStepIdx - 1);
    renderCallView();
    renderEditor();
    scrollLineIntoView(getActiveStepInfo().line);
  });
  el.callNextBtn.addEventListener('click', () => {
    stopPlayback('call');
    const max = Math.max(0, (state.analysis?.callStackSteps || []).length - 1);
    state.callStepIdx = Math.min(max, state.callStepIdx + 1);
    renderCallView();
    renderEditor();
    scrollLineIntoView(getActiveStepInfo().line);
  });
  el.callPlayBtn.addEventListener('click', () => togglePlayback('call'));
  el.callScrubber.addEventListener('input', (e) => {
    stopPlayback('call');
    state.callStepIdx = Number(e.target.value);
    renderCallView();
    renderEditor();
    scrollLineIntoView(getActiveStepInfo().line);
  });

  document.querySelectorAll('.call-speed-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.callSpeed = Number(btn.dataset.speed);
      document.querySelectorAll('.call-speed-btn').forEach((b) => b.classList.toggle('is-active', b === btn));
      if (state.callPlaying) {
        stopPlayback('call');
        togglePlayback('call');
      }
    });
  });
}

function init() {
  el.codeInput.value = state.code;
  renderPresets();
  renderFilterChips();
  renderEditor();
  updateCursorReadout();
  bindEvents();
  checkHealth();
  analyzeCode();
}

init();

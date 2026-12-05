import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import CodeMirror from '@uiw/react-codemirror';
import { javascript } from '@codemirror/lang-javascript';
import { Decoration, EditorView } from '@codemirror/view';
import { StateEffect, StateField } from '@codemirror/state';
import { bracketMatching } from '@codemirror/language';
import { eventOffset, pairedPositionMap } from '../lib/tracePositions.js';
import PairingOverlay from './PairingOverlay.jsx';

const setMarks = StateEffect.define();
const scannerField = StateField.define({
  create: () => Decoration.none,
  update(decorations, transaction) {
    decorations = decorations.map(transaction.changes);
    for (const effect of transaction.effects) {
      if (!effect.is(setMarks)) continue;
      const { scan, error, traceMarks = [] } = effect.value;
      const ranges = [];
      const classesByPosition = new Map();
      const addClassAt = (position, className) => {
        if (position === null || position === undefined || position < 0 || position >= transaction.state.doc.length) return;
        classesByPosition.set(position, [...(classesByPosition.get(position) || []), className]);
      };
      const addPosition = (position, className) => {
        addClassAt(position, className);
      };
      const addRanges = () => {
        const lines = new Set();
        classesByPosition.forEach((classes, position) => {
          const line = transaction.state.doc.lineAt(position);
          if (!lines.has(line.from)) {
            ranges.push(Decoration.line({ class: 'cm-scan-line' }).range(line.from));
            lines.add(line.from);
          }
          ranges.push(Decoration.mark({ class: [...new Set(classes)].join(' ') }).range(position, Math.min(position + 1, line.to)));
        });
      };
      traceMarks.forEach(({ position, className }) => addClassAt(position, className));
      addPosition(scan, 'cm-scan-char');
      addPosition(error, 'cm-error-char');
      addRanges();
      return Decoration.set(ranges, true);
    }
    return decorations;
  },
  provide: (field) => EditorView.decorations.from(field),
});

const editorTheme = EditorView.theme({
  '&': { backgroundColor: 'transparent', color: '#F1F5F9', height: '100%', fontSize: '13px' },
  '.cm-scroller': { fontFamily: '"DM Mono", monospace', lineHeight: '1.8', overflow: 'auto' },
  '.cm-gutters': { backgroundColor: 'transparent', border: 'none', color: '#64748B' },
  '.cm-activeLineGutter': { backgroundColor: 'transparent', color: '#00F0FF' },
  '.cm-line': { paddingLeft: '12px' },
  '.cm-cursor': { borderLeftColor: '#00F0FF' },
  '.cm-selectionBackground, ::selection': { backgroundColor: '#00F0FF2B !important' },
  '.cm-scan-line': { backgroundColor: '#00F0FF0D' },
  '.cm-scan-char': { backgroundColor: '#00F0FF', color: '#090A0F !important', borderRadius: '3px', boxShadow: '0 0 18px #00F0FF' },
  '.cm-error-char': { backgroundColor: '#FF2A5F', color: '#fff !important', borderRadius: '3px', textDecoration: 'underline wavy #FF2A5F 2px', boxShadow: '0 0 18px #FF2A5F' },
  '.cm-depth-cyan': { color: '#00F0FF' },
  '.cm-depth-violet': { color: '#A879FF' },
  '.cm-depth-mint': { color: '#00E676' },
  '.cm-depth-amber': { color: '#FFB800' },
  '.cm-matchingBracket': { color: '#00E676 !important', backgroundColor: '#00E67622' },
}, { dark: true });

export default function CodeEditor({ code, onChange, currentEvent, error, trace, onErrorPosition }) {
  const viewRef = useRef(null);
  const wrapperRef = useRef(null);
  const [arc, setArc] = useState(null);
  const extensions = useMemo(() => [javascript(), bracketMatching(), scannerField, editorTheme], []);
  const scanPosition = currentEvent ? eventOffset(code, currentEvent) : null;
  const errorPosition = error?.line ? eventOffset(code, { line: error.line, col: error.column || 1 }) : null;
  const pairMap = useMemo(() => pairedPositionMap(code, trace), [code, trace]);
  const traceMarks = useMemo(() => trace.flatMap((event) => {
    if (!['PUSH', 'POP'].includes(event.action) || !event.char) return [];
    const position = eventOffset(code, event);
    const depth = event.action === 'PUSH' ? (event.stackSnapshot?.length || 1) - 1 : (event.stackSnapshot?.length || 0);
    return [{ position, className: `cm-depth-${['cyan', 'violet', 'mint', 'amber'][depth % 4]}` }];
  }), [code, trace]);

  useEffect(() => {
    if (!viewRef.current) return;
    viewRef.current.dispatch({ effects: setMarks.of({ scan: scanPosition, error: errorPosition, traceMarks }) });
    if (!errorPosition || !onErrorPosition) { onErrorPosition?.(null); return; }
    const frame = window.requestAnimationFrame(() => {
      const coords = viewRef.current?.coordsAtPos(errorPosition);
      const box = wrapperRef.current?.getBoundingClientRect();
      if (coords && box) onErrorPosition({ x: coords.left + coords.width / 2 - box.left, y: coords.top + coords.height / 2 - box.top });
    });
    return () => window.cancelAnimationFrame(frame);
  }, [scanPosition, errorPosition, traceMarks, code, onErrorPosition]);

  const handlePointerMove = useCallback((event) => {
    const view = viewRef.current;
    const wrapper = wrapperRef.current;
    if (!view || !wrapper) return;
    const position = view.posAtCoords({ x: event.clientX, y: event.clientY });
    if (position === null) { setArc(null); return; }
    const character = code[position];
    if (!'()[]{}'.includes(character || '')) { setArc(null); return; }
    const peer = pairMap.pairs.get(position);
    const sourceCoords = view.coordsAtPos(position);
    const targetCoords = peer === undefined ? null : view.coordsAtPos(peer);
    const box = wrapper.getBoundingClientRect();
    if (!sourceCoords) { setArc(null); return; }
    const start = { x: sourceCoords.left + sourceCoords.width / 2 - box.left, y: sourceCoords.top + sourceCoords.height / 2 - box.top };
    if (!targetCoords && !pairMap.orphans.has(position)) { setArc(null); return; }
    const end = targetCoords
      ? { x: targetCoords.left + targetCoords.width / 2 - box.left, y: targetCoords.top + targetCoords.height / 2 - box.top }
      : { x: Math.min(box.width - 24, start.x + 125), y: Math.max(20, start.y - 76) };
    setArc({ start, end, paired: Boolean(targetCoords), warning: error?.type?.includes('UNCLOSED') });
  }, [code, pairMap, error]);

  return (
    <div className="editor-viewport" ref={wrapperRef} onMouseMove={handlePointerMove} onMouseLeave={() => setArc(null)}>
      <CodeMirror
        value={code}
        height="100%"
        extensions={extensions}
        onChange={onChange}
        onCreateEditor={(view) => { viewRef.current = view; }}
        basicSetup={{ foldGutter: true, highlightSelectionMatches: true, autocompletion: false, closeBrackets: false }}
        aria-label="Code sample editor"
      />
      <PairingOverlay arc={arc} />
    </div>
  );
}

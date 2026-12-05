import { useCallback, useMemo, useRef, useState, useEffect } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Braces, ChevronDown, CircleAlert, Code2, FileCode2, LoaderCircle, Play, ShieldCheck } from 'lucide-react';
import CodeEditor from './CodeEditor.jsx';
import StackTower from './StackTower.jsx';
import Scrubber from './Scrubber.jsx';
import ComplexityHud from './ComplexityHud.jsx';
import TraceConsole from './TraceConsole.jsx';

function setTilt(event) {
  const rect = event.currentTarget.getBoundingClientRect();
  const x = (event.clientX - rect.left) / rect.width;
  const y = (event.clientY - rect.top) / rect.height;
  const rotateY = (x - 0.5) * 5;
  const rotateX = (0.5 - y) * 5;
  event.currentTarget.style.setProperty('--spot-x', `${x * 100}%`);
  event.currentTarget.style.setProperty('--spot-y', `${y * 100}%`);
  event.currentTarget.style.transform = `perspective(1200px) rotateX(${rotateX}deg) rotateY(${rotateY}deg)`;
}

function resetTilt(event) {
  event.currentTarget.style.transform = 'perspective(1200px) rotateX(0deg) rotateY(0deg)';
  event.currentTarget.style.setProperty('--spot-x', '50%');
  event.currentTarget.style.setProperty('--spot-y', '50%');
}

export default function AnalyzerWorkspace({ code, onCodeChange, payload, activeStep, stepIndex, setStepIndex, playing, setPlaying, speed, setSpeed, onAnalyze, loading, apiMessage, workspaceView }) {
  const gridRef = useRef(null);
  const [errorAnchor, setErrorAnchor] = useState(null);
  const [laser, setLaser] = useState(null);
  const trace = payload?.trace || [];
  const stack = activeStep?.stackSnapshot || [];
  const focusedError = activeStep?.action === 'ERROR' ? payload?.error : null;
  const warningError = focusedError?.type?.includes('UNCLOSED');
  const currentLine = activeStep?.line || payload?.error?.line;
  const currentColumn = activeStep?.col || payload?.error?.column;
  const metrics = payload?.metrics;
  const resultIsValid = payload?.isValid;
  const diagnostics = useMemo(() => {
    if (!payload?.error) return null;
    return { type: payload.error.type?.replaceAll('_', ' ') || 'SYNTAX ERROR', message: payload.error.message, line: payload.error.line, column: payload.error.column };
  }, [payload]);
  const updateSpot = useCallback((event) => setTilt(event), []);
  const receiveErrorAnchor = useCallback((point) => {
    setErrorAnchor(point);
    if (!point || !gridRef.current) { setLaser(null); return; }
    const gridBox = gridRef.current.getBoundingClientRect();
    const towerBox = gridRef.current.querySelector('.tower-stage')?.getBoundingClientRect();
    if (!towerBox) return;
    setLaser({
      start: { x: point.x + (gridRef.current.querySelector('.editor-viewport')?.getBoundingClientRect().left || 0) - gridBox.left, y: point.y + (gridRef.current.querySelector('.editor-viewport')?.getBoundingClientRect().top || 0) - gridBox.top },
      end: { x: towerBox.left - gridBox.left + towerBox.width * 0.48, y: towerBox.top - gridBox.top + 15 },
      width: gridBox.width,
      height: gridBox.height,
    });
  }, []);

  useEffect(() => {
    const onKeyDown = (event) => {
      if ((event.metaKey || event.ctrlKey) && event.key === 'Enter') {
        event.preventDefault();
        onAnalyze();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onAnalyze]);

  return (
    <div className="workspace-shell">
      {workspaceView === 'trace' ? <TraceConsole trace={trace} stepIndex={stepIndex} setStepIndex={setStepIndex} /> : <div className="workspace-grid" ref={gridRef}>
        <section className="glass-panel editor-panel tilt-panel" onPointerMove={updateSpot} onPointerLeave={resetTilt}>
          <div className="panel-heading editor-heading">
          <div className="file-tab"><FileCode2 size={15} /><span>source.sample</span><span className="file-extension">C</span></div>
          <div className="editor-meta"><span>UTF-8</span><span>STACK TRACE FROM C</span><ChevronDown size={13} /></div>
          </div>
          <div className="editor-subbar"><span><i className="language-dot" /> C SOURCE</span><span>{code.split('\n').length} LINES · {code.length} CHARS</span></div>
          <CodeEditor code={code} onChange={onCodeChange} currentEvent={activeStep} error={payload?.error} trace={trace} onErrorPosition={receiveErrorAnchor} />
          <div className="editor-bottomline"><span><span className="keyboard-key">⌘</span> + ENTER TO ANALYZE</span><span>{currentLine ? `Ln ${currentLine}, Col ${currentColumn || 1}` : 'Ready'}</span></div>
        </section>

        <StackTower snapshot={stack} event={activeStep} error={focusedError} />
        {focusedError && laser && (
          <svg className={`workspace-error-connector ${warningError ? 'is-warning' : ''}`} viewBox={`0 0 ${laser.width} ${laser.height}`} preserveAspectRatio="none" aria-hidden="true">
            <path d={`M ${laser.start.x} ${laser.start.y} C ${laser.start.x + 90} ${laser.start.y - 30}, ${laser.end.x - 75} ${laser.end.y - 25}, ${laser.end.x} ${laser.end.y}`} />
            <circle cx={laser.start.x} cy={laser.start.y} r="3" /><circle cx={laser.end.x} cy={laser.end.y} r="3" />
          </svg>
        )}
      </div>}

      <div className="trace-bar glass-panel">
        <Scrubber count={trace.length} index={stepIndex} setIndex={setStepIndex} playing={playing} setPlaying={setPlaying} speed={speed} setSpeed={setSpeed} />
        <button className="analyze-button" onClick={onAnalyze} disabled={loading}>
          {loading ? <LoaderCircle className="spin" size={16} /> : <Play size={15} fill="currentColor" />}
          {loading ? 'Analyzing' : 'Run analyzer'}
        </button>
      </div>

      <AnimatePresence mode="wait">
        {diagnostics && (
          <motion.div className={`diagnostic-banner ${diagnostics.type.includes('UNCLOSED') ? 'is-warning' : ''}`} key={diagnostics.type + diagnostics.line} initial={{ opacity: 0, y: -10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }}>
            <div className="diagnostic-icon"><CircleAlert size={17} /></div>
            <div className="diagnostic-copy"><span>{diagnostics.type}</span><b>{diagnostics.message}</b></div>
            <div className="diagnostic-location">L{diagnostics.line || '—'} : C{diagnostics.column || '—'}</div>
          </motion.div>
        )}
      </AnimatePresence>

      <div className="workspace-feedback">
        <span className={`feedback-icon ${resultIsValid === false ? 'feedback-error' : resultIsValid ? 'feedback-valid' : ''}`}>
          {resultIsValid === false ? <CircleAlert size={14} /> : resultIsValid ? <ShieldCheck size={14} /> : <Code2 size={14} />}
        </span>
        <span>{apiMessage}</span>
        <span className="feedback-spacer" />
        <span className="trace-source-label"><Braces size={13} /> {payload ? `${trace.length} STACK EVENTS` : 'WAITING FOR C TRACE'}</span>
      </div>

      <ComplexityHud metrics={metrics} depth={stack.length} />
    </div>
  );
}

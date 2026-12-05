import { useEffect, useMemo, useState } from 'react';
import { ArrowDown, ArrowUpRight, Braces, Check, CircleAlert, Code2, Layers3, LoaderCircle, Play, RotateCcw, Sparkles, X } from 'lucide-react';
import { demos } from './data/demoTraces.js';
import { validateWithBackend } from './lib/analyzerApi.js';
import Landing from './components/Landing.jsx';
import AnalyzerWorkspace from './components/AnalyzerWorkspace.jsx';

const iconMap = { braces: Braces, alert: CircleAlert, cross: X, layers: Layers3 };

export default function App() {
  const [code, setCode] = useState(demos[0].code);
  const [payload, setPayload] = useState(demos[0].result);
  const [selectedDemo, setSelectedDemo] = useState(demos[0].id);
  const [step, setStep] = useState(0);
  const [speed, setSpeed] = useState(1);
  const [playing, setPlaying] = useState(false);
  const [loading, setLoading] = useState(false);
  const [apiMessage, setApiMessage] = useState('Preset trace loaded · demo mode');
  const [workspaceView, setWorkspaceView] = useState('analyzer');

  const trace = payload?.trace || [];
  const activeStep = trace[step] || null;

  useEffect(() => {
    if (!playing || !trace.length) return undefined;
    const timer = window.setInterval(() => {
      setStep((current) => {
        if (current >= trace.length - 1) {
          setPlaying(false);
          return current;
        }
        return current + 1;
      });
    }, 760 / speed);
    return () => window.clearInterval(timer);
  }, [playing, speed, trace.length]);

  const loadDemo = (demo) => {
    setCode(demo.code);
    setPayload(demo.result);
    setSelectedDemo(demo.id);
    setStep(0);
    setPlaying(false);
    setApiMessage('Preset trace loaded · demo mode');
  };

  const editCode = (value) => {
    setCode(value);
    setPayload(null);
    setSelectedDemo(null);
    setStep(0);
    setPlaying(false);
    setApiMessage('Code changed · run the C analyzer to generate a trace');
  };

  const analyze = async () => {
    setLoading(true);
    setPlaying(false);
    setApiMessage('Sending source to the C analyzer…');
    try {
      const result = await validateWithBackend(code);
      setPayload(result);
      setStep(0);
      setApiMessage('Live C trace connected');
    } catch (error) {
      setStep(0);
      const demo = demos.find((item) => item.id === selectedDemo && item.code === code);
      if (demo) {
        setPayload(demo.result);
        setApiMessage(`C backend unavailable (${error.message}) · showing preset trace`);
      } else {
        setPayload(null);
        setApiMessage(`C backend unavailable: ${error.message}. Start the C backend to analyze edited code.`);
      }
    } finally {
      setLoading(false);
    }
  };

  const resultLabel = useMemo(() => {
    if (!payload) return 'AWAITING TRACE';
    return payload.isValid ? 'BRACKETS BALANCED' : payload.error?.type?.replaceAll('_', ' ') || 'SYNTAX ERROR';
  }, [payload]);
  const resultTone = payload?.isValid ? 'status-valid' : payload?.error?.type?.includes('UNCLOSED') ? 'status-warning' : payload ? 'status-error' : 'status-idle';

  return (
    <div className="app-shell">
      <header className="topbar">
        <a className="brand" href="#top" aria-label="Stacktrace home">
          <span className="brand-mark"><span>{'{'}</span><span>{'}'}</span></span>
          <span>stack<span className="brand-muted">trace</span><small>SYNTAX ANALYZER</small></span>
        </a>
        <nav className="top-nav" aria-label="Main navigation">
          <a href="#how-it-works">How it works</a>
          <a href="#analyzer">Analyzer</a>
        </nav>
        <a className="nav-cta" href="#analyzer">Open analyzer <ArrowUpRight size={15} /></a>
      </header>

      <main id="top">
        <Landing />

        <section className="analyzer-section" id="analyzer">
          <div className="analyzer-heading">
            <div>
              <div className="section-kicker"><span className="live-indicator" /> INTERACTIVE STACK TRACE</div>
              <h1>See the stack <span>think.</span></h1>
              <p>Step through each bracket operation and watch the LIFO rule unfold.</p>
            </div>
            <div className={`result-status ${resultTone}`}>
              {payload ? payload.isValid ? <Check size={15} /> : <CircleAlert size={15} /> : <Sparkles size={15} />}
              <span>{resultLabel}</span>
            </div>
          </div>

          <div className="preset-row">
            <div className="preset-label"><Sparkles size={14} /> BREAK-TEST PRESETS</div>
            {demos.map((demo) => {
              const Icon = iconMap[demo.icon];
              return (
                <button key={demo.id} className={`preset-chip ${selectedDemo === demo.id ? 'is-active' : ''}`} onClick={() => loadDemo(demo)}>
                  <Icon size={14} />{demo.label}
                </button>
              );
            })}
          </div>

          <div className="workspace-toolbar">
            <div className="workspace-tabs" role="tablist" aria-label="Analyzer views">
              <button className={`workspace-tab ${workspaceView === 'analyzer' ? 'tab-active' : ''}`} role="tab" aria-selected={workspaceView === 'analyzer'} onClick={() => setWorkspaceView('analyzer')}><Code2 size={14} /> analyzer</button>
              <button className={`workspace-tab ${workspaceView === 'trace' ? 'tab-active' : ''}`} role="tab" aria-selected={workspaceView === 'trace'} onClick={() => setWorkspaceView('trace')}>trace console <span className="tab-count">{trace.length}</span></button>
            </div>
            <div className="toolbar-right"><span className={`connection-pill ${payload ? 'connected' : 'disconnected'}`}><i />{apiMessage.startsWith('Live') ? 'C BACKEND LIVE' : 'TRACE PREVIEW'}</span>
              <button className="reset-button" onClick={() => { loadDemo(demos[0]); }} title="Reset to valid sample"><RotateCcw size={14} /> Reset</button>
            </div>
          </div>

          <AnalyzerWorkspace
            code={code}
            onCodeChange={editCode}
            payload={payload}
            activeStep={activeStep}
            stepIndex={step}
            setStepIndex={setStep}
            playing={playing}
            setPlaying={setPlaying}
            speed={speed}
            setSpeed={setSpeed}
            onAnalyze={analyze}
            loading={loading}
            apiMessage={apiMessage}
            selectedDemo={selectedDemo}
            workspaceView={workspaceView}
          />
          <div className="workspace-footnote"><span><ArrowDown size={13} /> Source analysis stays in the C backend</span><span>Stack operations: PUSH · PEEK · POP</span></div>
        </section>

        <footer className="site-footer">
          <div className="brand footer-brand"><span className="brand-mark"><span>{'{'}</span><span>{'}'}</span></span><span>stack<span className="brand-muted">trace</span><small>SYNTAX ANALYZER</small></span></div>
          <p>One scan. One stack. Every bracket accounted for.</p>
          <span className="footer-note">BUILT TO MAKE LIFO VISIBLE</span>
        </footer>
      </main>
      <div className="ambient-orb orb-one" /><div className="ambient-orb orb-two" />
    </div>
  );
}

import { ArrowDownToLine, ArrowUpFromLine, CircleAlert, ListTree } from 'lucide-react';

const icons = { PUSH: ArrowDownToLine, POP: ArrowUpFromLine, ERROR: CircleAlert };

export default function TraceConsole({ trace = [], stepIndex, setStepIndex }) {
  return (
    <section className="trace-console glass-panel" aria-label="Stack trace events">
      <header className="trace-console-heading">
        <div><ListTree size={18} /><span><b>Stack trace</b><small>Each row is one C analyzer stack operation</small></span></div>
        <span className="trace-console-total">{trace.length} EVENTS</span>
      </header>
      {trace.length ? (
        <ol className="trace-event-list">
          {trace.map((event, index) => {
            const Icon = icons[event.action] || ListTree;
            return (
              <li key={`${event.step ?? index}-${event.action}-${event.line}-${event.col}`}>
                <button className={`trace-event ${index === stepIndex ? 'is-current' : ''} ${event.action === 'ERROR' ? 'has-error' : ''}`} onClick={() => setStepIndex(index)} aria-current={index === stepIndex ? 'step' : undefined}>
                  <span className="trace-event-number">{String(index + 1).padStart(2, '0')}</span>
                  <span className={`trace-action action-${event.action?.toLowerCase()}`}><Icon size={15} />{event.action}</span>
                  <code>{event.char || '—'}</code>
                  <span className="trace-event-location">Line {event.line ?? '—'} · Col {event.col ?? '—'}</span>
                  <span className="trace-stack-snapshot">[{(event.stackSnapshot || []).join(' ')}]</span>
                </button>
              </li>
            );
          })}
        </ol>
      ) : (
        <div className="trace-console-empty"><ListTree size={24} /><b>No trace yet</b><span>Choose a preset or connect the C backend to produce stack events.</span></div>
      )}
    </section>
  );
}

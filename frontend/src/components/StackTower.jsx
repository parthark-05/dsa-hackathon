import { AnimatePresence, motion } from 'framer-motion';
import { Layers3, RotateCcw } from 'lucide-react';

const depthColors = ['cyan', 'violet', 'mint', 'amber'];

export default function StackTower({ snapshot = [], event, error }) {
  const action = event?.action;
  const warning = error?.type?.includes('UNCLOSED');
  const towerClass = action === 'ERROR' ? warning ? 'tower-warning' : 'tower-error' : action === 'POP' ? 'tower-pop' : action === 'PUSH' ? 'tower-push' : '';
  const moveSpotlight = (pointer) => {
    const rect = pointer.currentTarget.getBoundingClientRect();
    const x = (pointer.clientX - rect.left) / rect.width;
    const y = (pointer.clientY - rect.top) / rect.height;
    pointer.currentTarget.style.setProperty('--spot-x', `${x * 100}%`);
    pointer.currentTarget.style.setProperty('--spot-y', `${y * 100}%`);
    pointer.currentTarget.style.transform = `perspective(1200px) rotateX(${(0.5 - y) * 5}deg) rotateY(${(x - 0.5) * 5}deg)`;
  };
  const resetSpotlight = (pointer) => {
    pointer.currentTarget.style.transform = 'perspective(1200px) rotateX(0deg) rotateY(0deg)';
    pointer.currentTarget.style.setProperty('--spot-x', '50%');
    pointer.currentTarget.style.setProperty('--spot-y', '50%');
  };
  return (
    <section className={`glass-panel stack-panel tilt-panel ${towerClass}`} onPointerMove={moveSpotlight} onPointerLeave={resetSpotlight} aria-label="Live stack visualization">
      <div className="panel-heading">
        <div>
          <span className="eyebrow">MEMORY VIEW</span>
          <h2>Stack tower</h2>
        </div>
        <span className="panel-icon"><Layers3 size={17} /></span>
      </div>
      <div className="stack-status-row">
        <span><i className={`status-dot ${snapshot.length ? 'is-active' : ''}`} />{snapshot.length ? 'TRACKING OPEN BRACKETS' : 'STACK EMPTY'}</span>
        <span>TOP <b>{snapshot.length ? snapshot[snapshot.length - 1] : '—'}</b></span>
      </div>
      <div className="tower-stage">
        <div className="tower-grid" />
        <div className="tower-rail" />
        <div className="stack-depth-labels" aria-hidden="true">
          <span>TOP</span><span>0x04</span><span>0x03</span><span>0x02</span><span>0x01</span>
        </div>
        <div className="stack-blocks" aria-live="polite">
          <AnimatePresence initial={false} mode="popLayout">
            {snapshot.map((bracket, index) => (
              <motion.div
                className={`stack-block depth-${depthColors[index % depthColors.length]}`}
                key={`${index}-${bracket}`}
                layout
                initial={{ opacity: 0, y: -28, z: -65, rotateX: -22, scale: 0.82 }}
                animate={{ opacity: 1, y: 0, z: 0, rotateX: 0, scale: 1 }}
                exit={{ opacity: 0, y: -34, z: 72, rotateX: 28, scale: 0.72, filter: 'blur(6px)' }}
                transition={{ type: 'spring', stiffness: 420, damping: 28 }}
                title={`Stack depth ${index + 1}`}
              >
                <span className="block-index">{String(index + 1).padStart(2, '0')}</span>
                <span className="block-glyph">{bracket}</span>
                <span className="block-label">OPEN SCOPE</span>
                <span className="block-face" />
              </motion.div>
            ))}
          </AnimatePresence>
          {!snapshot.length && (
            <motion.div className="stack-empty" initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
              <RotateCcw size={19} />
              <span>Waiting for an opener</span>
              <small>Push events appear here</small>
            </motion.div>
          )}
        </div>
        <div className="tower-base"><span>STACK BASE</span><b>{String(snapshot.length).padStart(2, '0')} ITEMS</b></div>
        {error && <div className={`tower-error-note ${warning ? 'is-warning' : ''}`}><span>!</span>{error.type?.replaceAll('_', ' ') || 'SYNTAX COLLISION'}</div>}
      </div>
      <div className="stack-footer"><span>LAST OPERATION</span><b className={`op-${action?.toLowerCase() || 'idle'}`}>{action || 'IDLE'}</b><span>{event?.char ? `TOKEN ${event.char}` : 'NO TOKEN'}</span></div>
    </section>
  );
}

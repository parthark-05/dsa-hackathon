import { Pause, Play, StepBack, StepForward } from 'lucide-react';

const speeds = [0.5, 1, 2];

export default function Scrubber({ count, index, setIndex, playing, setPlaying, speed, setSpeed }) {
  const max = Math.max(0, count - 1);
  return (
    <div className="scrubber" aria-label="Trace playback controls">
      <div className="scrubber-topline">
        <div className="step-counter"><span>TRACE PLAYBACK</span><b>STEP {count ? index + 1 : 0} <i>/</i> {count}</b></div>
        <div className="speed-options" role="group" aria-label="Playback speed">
          {speeds.map((value) => <button key={value} className={speed === value ? 'is-selected' : ''} onClick={() => setSpeed(value)}>{value}×</button>)}
        </div>
      </div>
      <div className="scrubber-controls">
        <div className="playback-buttons">
          <button className="icon-button" onClick={() => { setPlaying(false); setIndex((current) => Math.max(0, current - 1)); }} aria-label="Step backward"><StepBack size={17} /></button>
          <button className="play-button" onClick={() => setPlaying(!playing)} aria-label={playing ? 'Pause playback' : 'Play playback'}>
            {playing ? <Pause size={16} fill="currentColor" /> : <Play size={16} fill="currentColor" />}
          </button>
          <button className="icon-button" onClick={() => { setPlaying(false); setIndex((current) => Math.min(max, current + 1)); }} aria-label="Step forward"><StepForward size={17} /></button>
        </div>
        <input aria-label="Scrub through stack operations" type="range" min="0" max={max} value={Math.min(index, max)} onChange={(event) => { setPlaying(false); setIndex(Number(event.target.value)); }} style={{ '--range-progress': count > 1 ? `${(index / max) * 100}%` : '0%' }} />
        <span className="scrubber-end"><b>{count ? `#${String(index + 1).padStart(2, '0')}` : '—'}</b><span>{count ? `${count} operations` : 'no trace'}</span></span>
      </div>
    </div>
  );
}

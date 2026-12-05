export default function PairingOverlay({ arc }) {
  if (!arc) return null;
  const { start, end, paired } = arc;
  const lift = Math.max(32, Math.min(120, Math.abs(end.x - start.x) * 0.28));
  const control1 = { x: start.x + (end.x - start.x) * 0.22, y: Math.min(start.y, end.y) - lift };
  const control2 = { x: start.x + (end.x - start.x) * 0.78, y: Math.min(start.y, end.y) - lift };
  return (
    <svg className={`pairing-overlay ${paired ? 'is-paired' : arc.warning ? 'is-warning' : 'is-orphaned'}`} aria-hidden="true">
      <path d={`M ${start.x} ${start.y} C ${control1.x} ${control1.y}, ${control2.x} ${control2.y}, ${end.x} ${end.y}`} />
      <circle cx={start.x} cy={start.y} r="3" />
      <circle cx={end.x} cy={end.y} r="3" />
    </svg>
  );
}

import { Activity, Clock3, Layers3, Timer } from 'lucide-react';

function display(value, suffix = '') {
  return value === undefined || value === null ? '—' : `${value}${suffix}`;
}

export default function ComplexityHud({ metrics, depth = 0 }) {
  const cards = [
    { icon: Activity, label: 'TIME COMPLEXITY', value: metrics?.timeComplexity || 'O(n)' },
    { icon: Layers3, label: 'SPACE COMPLEXITY', value: metrics?.spaceComplexity || 'O(n)' },
    { icon: Clock3, label: 'MAX STACK DEPTH', value: display(metrics?.maxStackDepth ?? (metrics ? 0 : null)) },
    { icon: Timer, label: 'EXECUTION TIME', value: display(metrics?.executionTimeMs, ' ms') },
  ];
  return (
    <div className="complexity-hud" aria-label="Complexity and runtime metrics">
      {cards.map(({ icon: Icon, label, value }, index) => (
        <div className={`hud-metric metric-${index + 1}`} key={label}>
          <Icon size={15} />
          <span>{label}</span>
          <b>{label === 'MAX STACK DEPTH' && metrics ? Math.max(depth, metrics.maxStackDepth || 0) : value}</b>
        </div>
      ))}
    </div>
  );
}

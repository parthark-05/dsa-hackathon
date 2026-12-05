export function lineColumnToOffset(source, line = 1, column = 1) {
  const rows = source.split('\n');
  const safeLine = Math.max(1, Math.min(line, rows.length));
  let offset = 0;
  for (let row = 0; row < safeLine - 1; row += 1) offset += rows[row].length + 1;
  return offset + Math.max(0, Math.min(column - 1, rows[safeLine - 1].length));
}

export function eventOffset(source, event) {
  if (!event || !event.line || !event.col) return null;
  return lineColumnToOffset(source, event.line, event.col);
}

export function pairedPositionMap(source, trace = []) {
  const byPair = new Map();
  trace.forEach((event) => {
    if (event.pairId && event.line && event.col) {
      const bucket = byPair.get(event.pairId) || [];
      bucket.push({ ...event, offset: eventOffset(source, event) });
      byPair.set(event.pairId, bucket);
    }
  });
  const pairs = new Map();
  const orphans = new Set();
  byPair.forEach((events) => {
    if (events.length === 2) {
      pairs.set(events[0].offset, events[1].offset);
      pairs.set(events[1].offset, events[0].offset);
    } else if (events.length === 1 && events[0].action === 'PUSH') {
      orphans.add(events[0].offset);
    }
  });
  trace.forEach((event) => {
    if (event.action === 'ERROR' && event.char && event.line && event.col) {
      orphans.add(eventOffset(source, event));
    }
  });
  return { pairs, orphans };
}

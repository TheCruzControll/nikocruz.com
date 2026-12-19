const day = 86400000;
const iso = stamp => new Date(stamp).toISOString().slice(0, 10);

// The JSON mirror exposes the same public calendar without requiring HTML
// parsing. Ask for this fixed account only and validate each day before use.
export const mirrorUrl='https://github-contributions-api.jogruber.de/v4/TheCruzControll?y=last';
export function readMirror({contributions}) {
  const cells = new Map();
  if (!Array.isArray(contributions) || contributions.length>400) throw new Error('Invalid data');
  for (const {date,level,count} of contributions) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !Number.isInteger(level) || level < 0 || level > 4 ||
        !Number.isSafeInteger(count) || count < 0) throw new Error('Invalid calendar');
    cells.set(date, {level,count});
  }
  return summarize(cells);
}

export function summarize(cells) {
  const through = [...cells.keys()].sort().at(-1);
  if (!through) throw new Error('No calendar data');
  const last = Date.parse(through);
  if (!Number.isFinite(last)) throw new Error('Invalid date');
  const start = last - (49 + new Date(last).getUTCDay()) * day;
  const levels = Array(56).fill(null);
  let activeDays = 0, total = 0;
  for (let i = 0; start + i*day <= last; i++) {
    const cell = cells.get(iso(start + i*day));
    if (!cell) throw new Error('Incomplete calendar data');
    levels[i] = cell.level;
    if (cell.level > 0) activeDays++;
    total += cell.count;
  }
  return {start:iso(start), through, levels, activeDays, contributions:Number.isSafeInteger(total) ? total : null};
}


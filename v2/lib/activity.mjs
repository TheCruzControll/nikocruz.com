import { summarize, readMirror, mirrorUrl } from '../public/calendar.mjs';

// This is the same calendar GitHub embeds on the public profile. Only request
// this one account, without cookies, an access token, or any visitor headers.
const calendarUrl = 'https://github.com/users/TheCruzControll/contributions';
const attr = (tag, name) => tag.match(new RegExp('\\s'+name+'=["\x27]([^"\x27]+)'))?.[1];

export function readCalendar(html) {
  const counts = new Map();
  for (const [_, tag, n] of html.matchAll(/(<tool-tip\b[^>]*>)\s*(No|[0-9,]+) contributions?\b/gi)) {
    counts.set(attr(tag, 'for'), n.toLowerCase() === 'no' ? 0 : Number(n.replaceAll(',', '')));
  }
  // GitHub delivers rows by weekday. Map them by date so the laptop has a
  // column per week, Sunday at the top, and an incomplete current week.
  const cells = new Map();
  for (const [tag] of html.matchAll(/<td\b[^>]*>/gi)) {
    const date = attr(tag, 'data-date'), level = attr(tag, 'data-level');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !/^[0-4]$/.test(level)) continue;
    cells.set(date, {level: Number(level), count: counts.get(attr(tag, 'id'))});
  }
  return summarize(cells);
}

let cached;
async function request(url, accept) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 4500);
  try {
    const response = await fetch(url, {
      headers: {'User-Agent':'Niko-Cruz-Portfolio', Accept:accept, 'Accept-Language':'en-US'},
      redirect: 'manual', signal:controller.signal
    });
    if (!response.ok) throw new Error('HTTP ' + response.status);
    return await response.text();
  } finally {
    clearTimeout(timeout);
  }
}

export async function activity() {
  if (cached && Date.now() - cached.fetchedAt < 300000) return cached;
  let data;
  try {
    data = readCalendar(await request(calendarUrl, 'text/html'));
  } catch (error) {
    console.warn('Public calendar', error.name, error.message.slice(0, 100));
    data = readMirror(JSON.parse(await request(mirrorUrl,'application/json')));
  }
  cached = {...data, fetchedAt:Date.now()};
  return cached;
}

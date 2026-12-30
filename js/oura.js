// Reads the text an iPhone Shortcut copies from Apple Health, where the Oura app puts its data.
// One reading per line:  Steps | when | count     Sleep | start | end | stage
import { addDays } from './model.js';

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];

// Understands 2026-12-29T22:41:00-08:00 and the iPhone's own "Dec 29, 2026 at 10:41 PM".
// Returns the clock time written in the text, so a trip across time zones does not move a night.
export function readWhen(text) {
  const t = text.normalize('NFKC').replace(/\s+/g, ' ').trim();
  const iso = t.match(/^(\d{4})-(\d\d)-(\d\d)(?:[T ](\d\d):(\d\d))?/);
  let y, mo, d, h, mi, timed;
  if (iso) {
    [y, mo, d, h, mi] = [iso[1], iso[2], iso[3], iso[4] || 0, iso[5] || 0].map(Number);
    timed = Boolean(iso[4]);
  } else {
    const long = t.match(/^(?:[a-z]+, )?([a-z]{3})[a-z]*\.? (\d{1,2}), (\d{4})(?:,? (?:at )?(\d{1,2}):(\d\d)(?::\d\d)? ?([ap])\.?m)?/i);
    const short = t.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4}|\d\d)(?:,? (?:at )?(\d{1,2}):(\d\d)(?::\d\d)? ?([ap])\.?m)?/i);
    const m = long || short;
    if (!m) return null;
    mo = long ? MONTHS.indexOf(m[1].toLowerCase()) + 1 : Number(m[1]);
    d = Number(m[2]);
    y = Number(m[3]) + (m[3].length === 2 ? 2000 : 0);
    timed = Boolean(m[4]);
    h = timed ? (Number(m[4]) % 12) + (m[6].toLowerCase() === 'p' ? 12 : 0) : 0;
    mi = timed ? Number(m[5]) : 0;
  }
  const at = new Date(Date.UTC(y, mo - 1, d, h, mi));
  if (Number.isNaN(at.getTime()) || at.getUTCMonth() !== mo - 1 || at.getUTCDate() !== d || h > 23 || mi > 59) return null;
  const iso8601 = at.toISOString();
  return { key: iso8601.slice(0, 10), time: iso8601.slice(11, 16), minute: at.getTime() / 60000, timed };
}

// Minutes covered by the pieces, counting overlaps once.
function covered(pieces) {
  let total = 0, end = -Infinity;
  for (const p of [...pieces].sort((a, b) => a.from.minute - b.from.minute)) {
    total += Math.max(0, p.to.minute - Math.max(end, p.from.minute));
    end = Math.max(end, p.to.minute);
  }
  return total;
}

export function parseOura(text) {
  const steps = {};
  const pieces = [];
  for (const line of String(text).slice(0, 500000).split(/\r?\n/)) {
    const [type, a, b, c] = line.split('|').map((s) => s.trim());
    if (/^steps$/i.test(type) && b) {
      const when = readWhen(a), n = parseFloat(b.replace(/,/g, ''));
      if (when && n >= 0) steps[when.key] = (steps[when.key] || 0) + n;
    } else if (/^sleep$/i.test(type) && c) {
      const from = readWhen(a), to = readWhen(b);
      const asleep = /asleep|core|deep|rem/i.test(c);
      if (asleep && from?.timed && to?.timed && to.minute > from.minute && to.minute - from.minute < 1440) pieces.push({ from, to });
    }
  }
  // Pieces less than 2 hours apart are one night. The longest one ending on a day is that day's sleep, so naps do not replace it.
  const nights = [];
  for (const p of pieces.sort((x, y) => x.from.minute - y.from.minute)) {
    const last = nights.at(-1);
    if (last && p.from.minute - last.end.minute < 120) {
      last.pieces.push(p);
      if (p.to.minute > last.end.minute) last.end = p.to;
    } else nights.push({ start: p.from, end: p.to, pieces: [p] });
  }
  const sleep = {};
  for (const n of nights) {
    const asleep = covered(n.pieces);
    if (asleep >= 60 && !(sleep[n.end.key]?.asleep >= asleep)) sleep[n.end.key] = { bed: n.start.time, wake: n.end.time, asleep };
  }
  for (const k of Object.keys(steps)) steps[k] = Math.round(steps[k]);
  return { sleep, steps };
}

// Adds readings without touching anything she typed: sleep fills empty days, and steps only go up.
export function applyOura(state, found, today) {
  const ok = (k) => k <= today && k >= addDays(today, -60);
  let nights = 0, days = 0;
  for (const [k, v] of Object.entries(found.sleep)) {
    if (!ok(k) || state.days[k]?.sleep) continue;
    (state.days[k] ||= {}).sleep = v;
    nights++;
  }
  for (const [k, v] of Object.entries(found.steps)) {
    if (!ok(k) || !v || (state.days[k]?.steps ?? 0) >= v) continue;
    (state.days[k] ||= {}).steps = v;
    days++;
  }
  return { nights, days };
}

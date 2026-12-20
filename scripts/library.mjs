// Builds src/lib/library/colorhunt.json from Color Hunt's public feed.
//
//   node scripts/library.mjs               fetch the full collection
//   node scripts/library.mjs dump.json     convert an existing crawl dump
//
// The feed returns 40 palettes per page. Every tag is crawled so each
// palette carries the same categories it has on colorhunt.co.

import { readFileSync, writeFileSync } from 'node:fs';

export const TAGS = [
  'blue', 'teal', 'mint', 'green', 'sage', 'yellow', 'beige', 'brown', 'orange', 'peach', 'red', 'maroon',
  'pink', 'purple', 'navy', 'black', 'grey', 'white', 'pastel', 'vintage', 'retro', 'neon', 'gold', 'light',
  'dark', 'warm', 'cold', 'summer', 'fall', 'winter', 'spring', 'happy', 'nature', 'earth', 'night', 'space',
  'rainbow', 'gradient', 'sunset', 'sky', 'sea', 'kids', 'skin', 'food', 'cream', 'coffee', 'wedding',
  'christmas', 'halloween',
];

const DAY = 86400000;

/** Converts Color Hunt's relative dates ("3 weeks", "Yesterday") to days ago. */
export function daysAgo(text) {
  const t = String(text).trim().toLowerCase();
  if (t === 'today' || /minute|hour|second/.test(t)) return 0;
  if (t === 'yesterday') return 1;
  const m = t.match(/^(\d+)\s+(day|week|month|year)s?/);
  if (!m) return 0;
  const n = Number(m[1]);
  return n * { day: 1, week: 7, month: 30.44, year: 365.25 }[m[2]];
}

async function page(tag, step) {
  for (let attempt = 0; attempt < 4; attempt++) {
    try {
      const res = await fetch('https://colorhunt.co/php/feed.php', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8', 'X-Requested-With': 'XMLHttpRequest' },
        body: `step=${step}&sort=new&tags=${tag}&timeframe=30`,
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return JSON.parse((await res.text()) || '[]');
    } catch {
      await new Promise((r) => setTimeout(r, 1500 * (attempt + 1)));
    }
  }
  throw new Error(`Color Hunt did not answer for tag "${tag}" page ${step}`);
}

async function crawl() {
  const palettes = {};
  for (const tag of ['', ...TAGS]) {
    for (let step = 0; ; step++) {
      const items = await page(tag, step);
      if (!items.length) break;
      for (const it of items) {
        const p = (palettes[it.code] ??= { code: it.code, likes: +it.likes, date: it.date, tags: [] });
        p.likes = Math.max(p.likes, +it.likes);
        if (tag && !p.tags.includes(tag)) p.tags.push(tag);
      }
      await new Promise((r) => setTimeout(r, 120));
    }
    process.stdout.write(`${tag || 'all'} `);
  }
  return { fetchedAt: new Date().toISOString(), palettes: Object.values(palettes) };
}

export function compact(dump) {
  const at = Date.parse(dump.fetchedAt);
  const rows = dump.palettes.map((p) => {
    const date = new Date(at - daysAgo(p.date) * DAY).toISOString().slice(0, 10);
    return [p.code.toLowerCase(), p.likes, date, p.tags.map((t) => TAGS.indexOf(t)).filter((i) => i >= 0)];
  });
  return { source: 'https://colorhunt.co', fetchedAt: dump.fetchedAt, tags: TAGS, palettes: rows };
}

const input = process.argv[2];
const dump = input ? JSON.parse(readFileSync(input, 'utf8')) : await crawl();
const out = compact(dump);
writeFileSync(new URL('../src/lib/library/colorhunt.json', import.meta.url), JSON.stringify(out));
console.log(`\n${out.palettes.length} palettes written`);

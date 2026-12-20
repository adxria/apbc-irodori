/**
 * The Color Hunt palette library.
 *
 * A snapshot of the full collection ships with the app, so the library opens
 * instantly and works offline. Refresh asks Color Hunt for palettes added
 * since, and stores them locally; when the site cannot be reached the
 * snapshot simply stays in use.
 */

import { hexToLch, lchToLab, type Vec3 } from '../color/oklab';
import { isDesktop } from '../platform';

export const COLOR_TAGS = [
  'blue', 'teal', 'mint', 'green', 'sage', 'yellow', 'beige', 'brown', 'orange', 'peach', 'red', 'maroon',
  'pink', 'purple', 'navy', 'black', 'grey', 'white',
] as const;

export const THEME_TAGS = [
  'pastel', 'vintage', 'retro', 'neon', 'gold', 'light', 'dark', 'warm', 'cold', 'summer', 'fall', 'winter',
  'spring', 'happy', 'nature', 'earth', 'night', 'space', 'rainbow', 'gradient', 'sunset', 'sky', 'sea',
  'kids', 'skin', 'food', 'cream', 'coffee', 'wedding', 'christmas', 'halloween',
] as const;

export const ALL_TAGS: string[] = [...COLOR_TAGS, ...THEME_TAGS];

/** A representative swatch for each color tag, for the sidebar. */
export const TAG_SWATCH: Record<string, string> = {
  blue: '#3D7BD9', teal: '#2E9C9C', mint: '#8FD9C0', green: '#4CA55A', sage: '#9CAF88', yellow: '#F2CF4A',
  beige: '#E3D3B5', brown: '#8A5A3C', orange: '#F08A3C', peach: '#F7B89A', red: '#D9413F', maroon: '#7A2533',
  pink: '#F28DB2', purple: '#8E5CC7', navy: '#24345E', black: '#161616', grey: '#8C8C8C', white: '#F5F5F2',
};

export type Feed = 'new' | 'popular' | 'random' | 'saved';
export type Timeframe = 'month' | 'year' | 'all';

export interface LibraryPalette {
  code: string;
  colors: [string, string, string, string];
  likes: number;
  /** Date added, as a timestamp. */
  date: number;
  tags: number[];
  /** Position in Color Hunt's own newest-first order. */
  rank: number;
}

interface Snapshot {
  fetchedAt: string;
  tags: string[];
  palettes: [string, number, string, number[]][];
}

const UPDATES_KEY = 'irodori.library.updates';
const SAVED_KEY = 'irodori.library.saved';
const DAY = 86400000;

function store<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function persist(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Storage can be unavailable; the library still works for this session.
  }
}

function split(code: string): [string, string, string, string] {
  const c = code.toLowerCase();
  return [0, 6, 12, 18].map((i) => '#' + c.slice(i, i + 6).toUpperCase()) as [string, string, string, string];
}

function relativeDays(text: string): number {
  const t = text.trim().toLowerCase();
  if (t === 'today' || /minute|hour|second/.test(t)) return 0;
  if (t === 'yesterday') return 1;
  const m = t.match(/^(\d+)\s+(day|week|month|year)s?/);
  if (!m) return 0;
  return Number(m[1]) * { day: 1, week: 7, month: 30.44, year: 365.25 }[m[2] as 'day']!;
}

let labCache = new Map<string, Vec3>();
function lab(hex: string): Vec3 {
  let v = labCache.get(hex);
  if (!v) {
    v = lchToLab(hexToLch(hex)!);
    labCache.set(hex, v);
  }
  return v;
}

export function parseHexQuery(q: string): string | null {
  const s = q.trim().replace(/^#/, '');
  if (/^[0-9a-f]{6}$/i.test(s)) return '#' + s.toUpperCase();
  if (/^[0-9a-f]{3}$/i.test(s)) return '#' + s.replace(/./g, (c) => c + c).toUpperCase();
  return null;
}

interface StoredUpdate {
  code: string;
  likes: number;
  date: number;
  tags: number[];
}

class Library {
  ready = $state(false);
  palettes = $state.raw<LibraryPalette[]>([]);
  snapshotDate = $state<string>('');
  feed = $state<Feed>('new');
  timeframe = $state<Timeframe>('month');
  tag = $state<number | null>(null);
  query = $state('');
  saved = $state.raw<Set<string>>(new Set(store<string[]>(SAVED_KEY, [])));
  randomSeed = $state(1);
  refresh = $state<{ state: 'idle' | 'running' | 'done' | 'offline'; added: number; message: string }>({
    state: 'idle',
    added: 0,
    message: '',
  });
  private loading: Promise<void> | null = null;

  results = $derived.by(() => this.filter());

  load(): Promise<void> {
    this.loading ??= (async () => {
      const snap = (await import('./colorhunt.json')).default as unknown as Snapshot;
      const list: LibraryPalette[] = snap.palettes.map(([code, likes, date, tags], i) => ({
        code,
        colors: split(code),
        likes,
        date: Date.parse(date),
        tags,
        rank: i,
      }));
      const known = new Map(list.map((p) => [p.code, p]));
      const updates = store<StoredUpdate[]>(UPDATES_KEY, []);
      const added: LibraryPalette[] = [];
      for (const u of updates) {
        const p = known.get(u.code);
        if (p) {
          p.likes = Math.max(p.likes, u.likes);
          p.tags = [...new Set([...p.tags, ...u.tags])];
        } else {
          added.push({ code: u.code, colors: split(u.code), likes: u.likes, date: u.date, tags: u.tags, rank: -1 });
        }
      }
      added.sort((a, b) => b.date - a.date).forEach((p, i) => (p.rank = -added.length + i));
      this.palettes = [...added, ...list];
      this.snapshotDate = snap.fetchedAt;
      this.ready = true;
    })();
    return this.loading;
  }

  get tagName() {
    return this.tag === null ? null : ALL_TAGS[this.tag];
  }

  isSaved(code: string) {
    return this.saved.has(code);
  }

  toggleSaved(code: string) {
    const next = new Set(this.saved);
    if (next.has(code)) next.delete(code);
    else next.add(code);
    this.saved = next;
    persist(SAVED_KEY, [...next]);
  }

  shuffle() {
    this.randomSeed = (this.randomSeed * 16807 + 7) % 2147483647;
  }

  private filter(): LibraryPalette[] {
    let list = this.palettes;
    if (this.feed === 'saved') list = list.filter((p) => this.saved.has(p.code));
    if (this.tag !== null) {
      const t = this.tag;
      list = list.filter((p) => p.tags.includes(t));
    }
    const hex = parseHexQuery(this.query);
    const words = hex ? [] : this.query.trim().toLowerCase().split(/\s+/).filter(Boolean);
    if (words.length) {
      const ids = words.map((w) => ALL_TAGS.findIndex((t) => t.startsWith(w)));
      if (ids.some((i) => i < 0)) return [];
      list = list.filter((p) => ids.every((i) => p.tags.includes(i)));
    }
    if (hex) {
      const q = lab(hex);
      const scored = list.map((p) => {
        let best = Infinity;
        for (const c of p.colors) {
          const l = lab(c);
          best = Math.min(best, Math.hypot(l[0] - q[0], l[1] - q[1], l[2] - q[2]));
        }
        return { p, best };
      });
      return scored.filter((s) => s.best < 0.08).sort((a, b) => a.best - b.best).map((s) => s.p);
    }
    switch (this.feed) {
      case 'popular': {
        const now = Date.now();
        const span = this.timeframe === 'month' ? 31 * DAY : this.timeframe === 'year' ? 366 * DAY : Infinity;
        const recent = list.filter((p) => now - p.date <= span);
        const pool = recent.length >= 24 ? recent : list;
        return [...pool].sort((a, b) => b.likes - a.likes);
      }
      case 'random': {
        let s = this.randomSeed;
        const rnd = () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
        const a = [...list];
        for (let i = a.length - 1; i > 0; i--) {
          const j = Math.floor(rnd() * (i + 1));
          [a[i], a[j]] = [a[j], a[i]];
        }
        return a;
      }
      default:
        return [...list].sort((a, b) => a.rank - b.rank);
    }
  }

  /** Pulls palettes added to Color Hunt since the snapshot. */
  async update() {
    if (!isDesktop || this.refresh.state === 'running') return;
    await this.load();
    this.refresh = { state: 'running', added: 0, message: 'Checking Color Hunt for new palettes…' };
    const { invoke } = await import('@tauri-apps/api/core');
    const feed = async (tag: string, step: number) => {
      const text = await invoke<string>('colorhunt_feed', { body: `step=${step}&sort=new&tags=${tag}&timeframe=30` });
      return JSON.parse(text || '[]') as { code: string; likes: string; date: string }[];
    };
    try {
      const known = new Map(this.palettes.map((p) => [p.code, p]));
      const fresh = new Map<string, StoredUpdate>();
      const now = Date.now();
      const take = (it: { code: string; likes: string; date: string }, tag: number | null) => {
        const code = it.code.toLowerCase();
        const u = fresh.get(code) ?? { code, likes: Number(it.likes) || 0, date: now - relativeDays(it.date) * DAY, tags: [] };
        u.likes = Math.max(u.likes, Number(it.likes) || 0);
        if (tag !== null && !u.tags.includes(tag)) u.tags.push(tag);
        fresh.set(code, u);
      };
      // Newest palettes until a page holds nothing new.
      for (let step = 0; step < 25; step++) {
        const items = await feed('', step);
        items.forEach((it) => take(it, null));
        if (!items.length || items.every((it) => known.has(it.code.toLowerCase()))) break;
      }
      const newCodes = [...fresh.keys()].filter((c) => !known.has(c));
      // Tag the new palettes the same way Color Hunt does.
      if (newCodes.length) {
        for (let t = 0; t < ALL_TAGS.length; t++) {
          for (let step = 0; step < 4; step++) {
            const items = await feed(ALL_TAGS[t], step);
            items.forEach((it) => fresh.has(it.code.toLowerCase()) && take(it, t));
            if (!items.length || items.every((it) => known.has(it.code.toLowerCase()))) break;
          }
        }
      }
      const stored = new Map(store<StoredUpdate[]>(UPDATES_KEY, []).map((u) => [u.code, u]));
      for (const u of fresh.values()) stored.set(u.code, u);
      persist(UPDATES_KEY, [...stored.values()]);
      this.loading = null;
      await this.load();
      this.refresh = {
        state: 'done',
        added: newCodes.length,
        message: newCodes.length ? `Added ${newCodes.length} new palette${newCodes.length === 1 ? '' : 's'} from Color Hunt` : 'The library is up to date',
      };
    } catch {
      this.refresh = {
        state: 'offline',
        added: 0,
        message: 'Color Hunt can’t be reached right now. The built-in library is still available.',
      };
    }
  }
}

export const library = new Library();

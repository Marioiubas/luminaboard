import type { BoardElement, TextElement } from './types';

/**
 * The lines of a text on the board, worked on as lines: numbered, given bullets, sorted, mixed up, one of them
 * taken out, covered or marked. A text is kept with the breaks it was written with, so a long line may take
 * two or three of them: what follows a break only because the line was full belongs to the same line.
 */
export const LINE_ACTS = ['number', 'bullets', 'plain', 'sort', 'shuffle', 'reverse', 'capitals', 'add', 'remove', 'cover', 'show', 'mark', 'move', 'swap', 'columns', 'stickies'] as const;
export type LineAct = (typeof LINE_ACTS)[number];
/** What is done with all the sticky notes of a slide together. */
export const NOTE_ACTS = ['shuffle', 'tidy', 'sort', 'color', 'list', 'pick', 'remove', 'cover', 'show', 'count'] as const;
export type NoteAct = (typeof NOTE_ACTS)[number];

/** One line as the class sees it: which breaks of the text it takes, and its number or bullet. */
export interface Row { from: number; to: number; marker: string }

const MARKER = /^\s*((?:[Ss]tep|STEP|[Ββ]ήμα|ΒΗΜΑ)\s+\d{1,2}\s*[.:)–-]|\(?\d{1,2}[.)]|[•●▪‣·]|[-–—*](?=\s+\p{L})|\(?[a-zα-ω]\))\s+(?=\S)/u;
const seen = (s: string) => s.replace(/\$/g, '').replace(/\\[a-zA-Z]+|[{}]/g, '').length;

/** Was this line broken only because there was no more room? */
function goesOn(line: string, next: string, widest: number): boolean {
  if (widest < 32 || /[.;:!?·]$/.test(line.trim())) return false;
  const first = next.trim().split(/\s+/)[0];
  if (seen(line) + 1 + seen(first) <= widest - 2) return false;
  return /^[\p{Ll}\d(=+$]/u.test(next.trim()) || /[,–-]$/.test(line.trim());
}

export function rowsOf(text: string): Row[] {
  const lines = text.split('\n'), widest = Math.max(0, ...lines.map(seen)), marked = lines.some((l) => MARKER.test(l)), rows: Row[] = [];
  let started = false;
  lines.forEach((line, i) => {
    if (!line.trim()) return;
    const marker = MARKER.exec(line)?.[1] ?? '', last = rows[rows.length - 1];
    // In a list, what has no number of its own belongs to the point before it; before the first point stands a heading.
    const more = last && !marker && (marked && started ? true : goesOn(lines[last.to], line, widest));
    if (more) last.to = i;
    else rows.push({ from: i, to: i, marker });
    if (marker) started = true;
  });
  return rows;
}

/** «Ερμής, Αφροδίτη, Γη και Άρης»: a list written in one line. */
function namesIn(line: string): string[] | null {
  if (/[$([]/.test(line)) return null;
  const parts = line.replace(/[.·]\s*$/, '').split(/\s*,\s+(?:(?:και|and|or|ή)\s+)?|\s+(?:και|and)\s+/u).map((s) => s.trim()).filter(Boolean);
  return parts.length >= 3 && parts.every((p) => p.length <= 40) ? parts : null;
}

interface List { head: string[]; items: string[][]; marker: '' | 'number' | 'bullets' }
function listOf(text: string): List {
  const lines = text.split('\n'), rows = rowsOf(text), bare = rows.map((r) => lines.slice(r.from, r.to + 1).map((l, i) => (i ? l : l.replace(MARKER, ''))));
  const first = rows.findIndex((r) => r.marker), marker = first < 0 ? '' : /\d|\)/.test(rows[first].marker) ? 'number' : 'bullets';
  if (first >= 0) return { head: bare.slice(0, first).flat(), items: bare.slice(first), marker };
  const joined = bare.map((b) => b.join(' ').replace(/\s+/g, ' ').trim());
  const short = joined.length <= 2 ? namesIn(joined[joined.length - 1] ?? '') : null;
  if (short) {
    const titled = /^([^:]{2,60}:)\s*(.+)$/.exec(short[0]);
    if (joined.length === 1 && titled) return { head: [titled[1]], items: [titled[2], ...short.slice(1)].map((s) => [s]), marker };
    return { head: joined.length === 2 ? bare[0] : [], items: short.map((s) => [s]), marker };
  }
  return joined.length > 2 && /:$/.test(joined[0]) ? { head: bare[0], items: bare.slice(1), marker } : { head: [], items: bare, marker };
}
const written = ({ head, items, marker }: List, from = 1) => [...head, ...items.flatMap(([a, ...rest], i) => [`${marker === 'number' ? `${i + from}. ` : marker === 'bullets' ? '• ' : ''}${a}`, ...rest])].join('\n');

/** The sentences of a paragraph; «π.χ.», «κ.λπ.» and "e.g." end none. */
const sentences = (text: string): string[] => text.replace(/\s+/g, ' ').trim().split(/(?<=\p{L}{3}[.;!?]|[)²³\d][.;!?]|(?:\d |\/)\p{L}{1,3}[.;!?]) (?=\p{Lu})/u).filter(Boolean);

/** The points of a text, each in one piece and without its number. */
export const pointsOf = (text: string): string[] => listOf(text).items.map((i) => i.join(' ').replace(/\s+/g, ' ').trim());

/** How many points can be numbered or put in another order. */
export const pointsIn = (text: string) => listOf(text).items.length;

/** Capitals as they are written in Greek, without accents; formulas stay as they are. */
const capitals = (s: string) => s.split(/(\$[^$]*\$)/).map((p, i) => (i % 2 ? p : p.toLocaleUpperCase('el'))).join('');

/** The text after one act; null when there is nothing to do (one line to sort, a line that is not there). `line` counts from 1, −1 is the last. */
export function arrangeLines(text: string, act: LineAct, more: { line?: number; to?: number; text?: string; lang?: 'el' | 'en'; chance?: () => number } = {}): string | null {
  const list = listOf(text), chance = more.chance ?? Math.random;
  const out = ((): string | null => {
    switch (act) {
      case 'number':
      case 'bullets': {
        // A paragraph has its sentences for points.
        const items = list.items.length < 2 ? sentences(list.items.flat().join(' ')).map((s) => [s]) : list.items;
        return items.length < 2 ? null : written({ ...list, items, marker: act });
      }
      case 'plain': return list.marker ? written({ ...list, marker: '' }) : null;
      case 'capitals': return capitals(text);
      case 'reverse': return list.items.length < 2 ? null : written({ ...list, items: [...list.items].reverse() });
      case 'sort': {
        const by = new Intl.Collator(more.lang === 'en' ? 'en' : 'el', { numeric: true, sensitivity: 'base' });
        return list.items.length < 2 ? null : written({ ...list, items: [...list.items].sort((a, b) => by.compare(a.join(' '), b.join(' '))) });
      }
      case 'shuffle': {
        if (list.items.length < 2) return null;
        const items = [...list.items];
        for (let i = items.length - 1; i > 0; i--) { const j = Math.floor(chance() * (i + 1)); [items[i], items[j]] = [items[j], items[i]]; }
        // The same order again is no mixing.
        if (items.every((x, i) => x === list.items[i])) items.push(items.shift()!);
        return written({ ...list, items });
      }
      case 'add': {
        const said = more.text?.trim();
        if (!said) return null;
        const lines = text.replace(/\s+$/, '');
        return `${lines}\n${list.marker === 'number' ? `${Number(/\d+/.exec(rowsOf(text).filter((r) => /\d/.test(r.marker)).pop()!.marker)![0]) + 1}. ` : list.marker === 'bullets' ? '• ' : ''}${said}`;
      }
      case 'remove': {
        const row = rowSaid(text, more.line);
        if (!row || rowsOf(text).length < 2) return null;
        const left = text.split('\n').filter((_, i) => i < row.from || i > row.to).join('\n');
        // The numbers go on without a gap.
        const now = listOf(left);
        return list.marker === 'number' && now.marker === 'number' ? written(now) : left;
      }
      case 'move':
      case 'swap': {
        let from = itemSaid(text, more.line), to = itemSaid(text, more.to);
        const items = [...list.items], point = (n?: number) => (n === undefined || Math.abs(n) > items.length ? -1 : n < 0 ? items.length + n : n - 1);
        // To the top is under the heading; when the heading itself would be moved, it was not counted.
        if (from < 0 || (act === 'swap' && to < 0)) [from, to] = [point(more.line), point(more.to)];
        else if (to < 0 && more.to === 1) to = 0;
        if (from < 0 || to < 0 || from === to) return null;
        if (act === 'swap') [items[from], items[to]] = [items[to], items[from]];
        else items.splice(to, 0, ...items.splice(from, 1));
        return written({ ...list, items });
      }
      default: return null;
    }
  })();
  return out === null || out === text || !out.trim() ? null : out;
}

/** The line that is meant by «the second line»: in a numbered list the one with that number, not counting its heading. */
export function rowSaid(text: string, line?: number): Row | undefined {
  const all = rowsOf(text), first = all.findIndex((r) => /\d/.test(r.marker)), rows = first > 0 ? all.slice(first) : all;
  return line === undefined ? undefined : line < 0 ? rows[rows.length + line] : rows[line - 1];
}

/** Which of the points «the second line» is; −1 when it is none of them (a heading, or not there). */
function itemSaid(text: string, line?: number): number {
  const row = rowSaid(text, line), rows = rowsToCover(text);
  return row && rows.length === listOf(text).items.length ? rows.findIndex((r) => r.from === row.from) : -1;
}

/** Words in lines of so many letters; a formula is never cut in two. */
export const brokenAt = (line: string, chars: number): string[] =>
  (line.match(/(?:\$[^$\n]*\$|\S)+/g) ?? ['']).reduce<string[]>((a, word) => { const last = a[a.length - 1]; if (last !== undefined && seen(`${last} ${word}`) <= chars) a[a.length - 1] = `${last} ${word}`; else a.push(word); return a; }, []);

/** A long list in two halves, to stand side by side; the numbers go on in the second. The heading stays over the first. */
export function inColumns(text: string, chars?: number): { head: number; left: string; right: string } | null {
  const list = listOf(text), half = Math.ceil(list.items.length / 2);
  // Narrower columns than the lines: each point is broken again, and a formula stays in one piece.
  if (chars) list.items = list.items.map((item) => brokenAt(item.join(' '), chars));
  if (list.items.length < 4) return null;
  return { head: list.head.length, left: written({ ...list, items: list.items.slice(0, half) }), right: written({ ...list, head: [], items: list.items.slice(half) }, half + 1) };
}

/** What stands over the points, if anything. */
export const headingOf = (text: string): string => listOf(text).head.join('\n');

/** The lines a cover goes over, each with its own: all the points when none is said (their heading stays), else `count` of them from `line` on. */
export function rowsToCover(text: string, line?: number, count = 1): Row[] {
  if (line !== undefined) return Array.from({ length: Math.max(1, count) }, (_, i) => rowSaid(text, line + i)).filter((r, i): r is Row => Boolean(r) && (line > 0 || line + i < 0));
  const all = rowsOf(text), first = all.findIndex((r) => r.marker);
  if (first > 0) return all.slice(first);
  return all.length > 2 && /:\s*$/.test(text.split('\n')[all[0].to]) ? all.slice(1) : all;
}

/** The text that is meant when none is named: the one pointed at, else the newest with lines to work on. */
export function textToArrange(elements: BoardElement[], act: LineAct, pointed: Array<string | undefined> = []): TextElement | null {
  const fits = (el: BoardElement): el is TextElement => el.kind === 'text' && (act === 'capitals' || act === 'add' || (act === 'remove' || act === 'cover' || act === 'show' || act === 'mark' ? rowsOf(el.text).length : pointsIn(el.text)) >= 2);
  const at = pointed.map((id) => elements.find((e) => e.id === id)).find((e): e is TextElement => Boolean(e && fits(e)));
  if (at) return at;
  const all = elements.filter(fits), lists = act === 'add' ? all.filter((e) => rowsOf(e.text).length >= 2) : all;
  return (lists.length ? lists : all).sort((a, b) => (a.createdAt ?? 0) - (b.createdAt ?? 0)).pop() ?? null;
}

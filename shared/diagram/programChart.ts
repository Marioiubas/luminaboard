import { isProgram, tidyGlossa } from '../lab/program';
import { labelWidth } from './bounds';
import { BLUE, GREEN, ORANGE, PURPLE, SLATE, line, say, type Lang } from './exactKit';
import type { DiagramPrim } from './types';

/** The flowchart of a program in ΓΛΩΣΣΑ or «Αλγόριθμος … Τέλος»: read from its own commands, so each one is there, once, in its order. */
export interface ProgramChartSpec { type: 'programchart'; title?: string; code: string }

type Step =
  | { k: 'do'; text: string[] }
  | { k: 'io'; text: string[] }
  | { k: 'if'; cond: string; yes: Step[]; no: Step[] }
  | { k: 'while'; cond: string; body: Step[] }
  | { k: 'until'; cond: string; body: Step[] };

/** Small letters without accents, each in its own place. */
const plain = (s: string) => [...s].map((c) => c.normalize('NFD')[0]).join('').toLowerCase().replace(/ς/g, 'σ');
const signs = (s: string) => s.trim().replace(/<=/g, '≤').replace(/>=/g, '≥').replace(/<>/g, '≠').replace(/<-/g, '←');
/** What a line says without its remark; not inside what is written between quotes. */
const bare = (l: string) => l.split(/('[^']*'|"[^"]*"|«[^»]*»)/).reduce((out, p, i) => (out.done ? out : i % 2 || !p.includes('!') ? { s: out.s + p, done: false } : { s: out.s + p.slice(0, p.indexOf('!')), done: true }), { s: '', done: false }).s.trim();

/** «1, 2», «< 5», «1..5» of ΕΠΙΛΕΞΕ x, as a condition. */
function caseOf(of: string, value: string): string {
  const v = signs(value), range = /^(\S+?)\s*\.\.\s*(\S+)$/.exec(v);
  if (range) return `${range[1]} ≤ ${of} ≤ ${range[2]}`;
  if (/^[<>≤≥≠=]/.test(v)) return `${of} ${v}`;
  return v.split(/\s*,\s*/).map((one) => `${of} = ${one}`).join(' ή ');
}

/** The commands of the program itself, as steps. Null: there is something here we do not draw. */
export function stepsOf(source: string): { name: string; steps: Step[] } | null {
  if (!isProgram(source)) return null;
  const lines = tidyGlossa(source).split('\n').map(bare).filter(Boolean);
  let at = lines.findIndex((l) => /^(?:αλγοριθμοσ|προγραμμα)(?: |$)/.test(plain(l)));
  const name = lines[at].split(/\s+/).slice(1).join(' ').replace(/_/g, ' '), program = plain(lines[at]).startsWith('προγ');
  at++;
  if (program) while (at < lines.length && plain(lines[at]) !== 'αρχη') at++;
  if (program) at++;
  let bad = false;
  const push = (to: Step[], k: 'do' | 'io', text: string) => {
    const last = to[to.length - 1];
    // Short assignments one under the other in one box.
    if (k === 'do' && last?.k === 'do' && last.text.length < 3 && text.length <= 24 && last.text.every((l) => l.length <= 24)) last.text.push(text);
    else to.push(k === 'do' ? { k, text: [text] } : { k, text: [text] });
  };
  const simple = (to: Step[], l: string) => {
    const p = plain(l);
    if (/^(?:διαβασε|εμφανισε|γραψε|εκτυπωσε|τυπωσε)(?: |$)/.test(p)) push(to, 'io', signs(l));
    else if (/^(?:δεδομενα|αποτελεσματα)(?: |$|:)/.test(p)) push(to, 'io', l.replace(/\/\//g, '').replace(/\s+/g, ' ').trim());
    else push(to, 'do', signs(l));
  };
  /** Until one of these words starts a line; that line is left to be read. */
  const block = (ends: RegExp): Step[] => {
    const out: Step[] = [];
    while (at < lines.length && !ends.test(plain(lines[at]))) {
      const l = lines[at], p = plain(l);
      at++;
      if (/^αν /.test(p)) {
        const then = p.search(/ τοτε(?: |$)/), cond = signs(l.slice(3, then)), rest = l.slice(then + 5).trim();
        if (then < 0) { bad = true; return out; }
        if (rest) { const yes: Step[] = []; simple(yes, rest); out.push({ k: 'if', cond, yes, no: [] }); } else out.push(choice(cond));
      } else if (/^οσο /.test(p)) {
        const cut = p.search(/ επαναλαβε$/);
        const body = block(/^τελοσ_επαναληψησ/);
        at++;
        out.push({ k: 'while', cond: signs(l.slice(4, cut < 0 ? undefined : cut)), body });
      } else if (/^αρχη_επαναληψησ/.test(p)) {
        const body = block(/^μεχρισ_οτου/);
        out.push({ k: 'until', cond: signs((lines[at] ?? '').replace(/^\S+\s*/, '')), body });
        at++;
      } else if (/^για /.test(p)) {
        const m = /^για (.+?) απο (.+?) μεχρι (.+?)(?: με[_ ]βημα (.+?))?(?: επαναλαβε)?$/.exec(p);
        if (!m) { bad = true; return out; }
        // The same pieces with the letters they were written in.
        const a = 4, v = l.slice(a, a + m[1].length), from = p.indexOf(' απο ', a + m[1].length) + 5, to = p.indexOf(' μεχρι ', from) + 7, by = m[4] ? l.slice(p.search(/ με[_ ]βημα /) + 9, p.search(/ με[_ ]βημα /) + 9 + m[4].length).trim() : '1';
        const down = /^[-−–]/.test(by);
        push(out, 'do', `${v} ← ${l.slice(from, from + m[2].length)}`);
        const body = block(/^τελοσ_επαναληψησ/);
        at++;
        push(body, 'do', down ? `${v} ← ${v} - ${by.replace(/^[-−–]\s*/, '')}` : `${v} ← ${v} + ${by}`);
        out.push({ k: 'while', cond: `${v} ${down ? '≥' : '≤'} ${l.slice(to, to + m[3].length)}`, body });
      } else if (/^επιλεξε /.test(p)) {
        const of = l.slice(8).trim(), arms: Array<{ cond: string | null; body: Step[] }> = [];
        while (at < lines.length && /^περιπτωση /.test(plain(lines[at]))) {
          const value = lines[at].slice(10).trim();
          at++;
          arms.push({ cond: plain(value) === 'αλλιωσ' ? null : caseOf(of, value), body: block(/^(?:περιπτωση |τελοσ_επιλογων)/) });
        }
        at++;
        if (!arms.length || arms[0].cond === null) { bad = true; return out; }
        out.push(...arms.reduceRight<Step[]>((no, arm) => (arm.cond === null ? arm.body : [{ k: 'if', cond: arm.cond, yes: arm.body, no }]), []));
      } else simple(out, l);
    }
    return out;
  };
  const choice = (cond: string): Step => {
    const yes = block(/^(?:αλλιωσ(?:_αν)?(?: |$)|τελοσ_αν)/), p = plain(lines[at] ?? ''), l = lines[at] ?? '';
    at++;
    if (/^αλλιωσ_αν /.test(p)) return { k: 'if', cond, yes, no: [choice(signs(l.slice(10, p.search(/ τοτε$/) < 0 ? undefined : p.search(/ τοτε$/))))] };
    if (/^αλλιωσ/.test(p)) { const no = block(/^τελοσ_αν/); at++; return { k: 'if', cond, yes, no }; }
    return { k: 'if', cond, yes, no: [] };
  };
  const steps = block(/^τελοσ(?: |$)|^τελοσ_προγραμματοσ/);
  return bad || !steps.length || at >= lines.length ? null : { name, steps };
}

/* ---------- Drawing ---------- */

const SIZE = 21, LINE = 27, PAD = 11, GAP = 30, INK = '#0f172a', WIRE = { w: 2.4, c: SLATE } as const;
/** How far it reaches to each side of its own line, how tall it is, and whether it begins with a bare line. */
interface Piece { l: number; r: number; h: number; bare: boolean; draw: (d: DiagramPrim[], x: number, y: number) => void }

/** In lines of about this many letters, never inside a name. */
function wrapped(text: string, most = 26): string[] {
  const out: string[] = [];
  for (const word of text.split(' ')) {
    const last = out[out.length - 1];
    if (last !== undefined && (last + ' ' + word).length <= most) out[out.length - 1] = `${last} ${word}`;
    else out.push(word);
  }
  // No lone «2» on a line of its own.
  if (out.length > 1 && out[out.length - 1].length < 4) out.splice(-2, 2, out.slice(-2).join(' '));
  return out;
}
const words = (d: DiagramPrim[], x: number, y: number, rows: string[]) => rows.forEach((text, i) => d.push(say(x, y + (i - (rows.length - 1) / 2) * LINE, text, { size: SIZE, c: INK })));
const wide = (rows: string[]) => Math.max(...rows.map((text) => labelWidth(text, SIZE)));

function end(text: string): Piece {
  const w = Math.max(70, wide([text]) / 2 + 30), h = 46;
  return { l: w, r: w, h, bare: false, draw: (d, x, y) => { d.push({ t: 'ellipse', cx: x, cy: y + h / 2, rx: w, ry: h / 2, fill: '#dcfce7', c: GREEN, sw: 2.2, o: 1 }); words(d, x, y + h / 2, [text]); } };
}
function box(s: Extract<Step, { text: string[] }>): Piece {
  const rows = s.text.flatMap((t) => wrapped(t, 30)), h = rows.length * LINE + PAD * 2, slant = s.k === 'io' ? 16 : 0, w = Math.max(56, wide(rows) / 2 + 16) + slant;
  return {
    l: w, r: w, h, bare: false, draw: (d, x, y) => {
      if (slant) d.push({ t: 'poly', pts: [[x - w + slant, y], [x + w, y], [x + w - slant, y + h], [x - w, y + h]], closed: true, fill: '#fef3c7', c: '#b45309', w: 2.2, o: 1 });
      else d.push({ t: 'rect', x: x - w, y, w: w * 2, h, fill: '#dbeafe', c: BLUE, sw: 2.2, o: 1 });
      words(d, x, y + h / 2, rows);
    },
  };
}
interface Diamond { w: number; h: number; draw: (d: DiagramPrim[], x: number, y: number) => void }
function diamond(cond: string): Diamond {
  const rows = wrapped(cond, 24), h = 38 + (rows.length - 1) * 20, w = Math.max(74, (wide(rows) / 2 + 6) / (1 - (rows.length * LINE * 0.42) / h));
  return { w, h, draw: (d, x, y) => { d.push({ t: 'poly', pts: [[x, y - h], [x + w, y], [x, y + h], [x - w, y]], closed: true, fill: '#ffedd5', c: ORANGE, w: 2.2, o: 1 }); words(d, x, y, rows); } };
}
/** A wire through these points, with its arrow where it arrives. */
const wire = (d: DiagramPrim[], pts: Array<[number, number]>, arrow = false) => pts.slice(1).forEach(([x, y], i) => d.push(line(pts[i][0], pts[i][1], x, y, { ...WIRE, ...(arrow && i === pts.length - 2 ? { arrow: 'end' as const } : {}) })));
const note = (d: DiagramPrim[], x: number, y: number, text: string, align: 'left' | 'right') => d.push(say(x, y, text, { size: 19, c: '#b45309', bold: true, align }));

function column(pieces: Piece[]): Piece {
  if (!pieces.length) return { l: 0, r: 0, h: 0, bare: true, draw: () => undefined };
  return {
    l: Math.max(...pieces.map((p) => p.l)), r: Math.max(...pieces.map((p) => p.r)), h: pieces.reduce((s, p) => s + p.h, 0) + GAP * (pieces.length - 1), bare: pieces[0].bare,
    draw: (d, x, y) => pieces.forEach((p, i) => {
      if (i) { wire(d, [[x, y], [x, y + GAP]], !p.bare); y += GAP; }
      p.draw(d, x, y);
      y += p.h;
    }),
  };
}

const IN = 34, OUT = 20, SIDE = 26;
function pieceOf(s: Step, lang: Lang): Piece {
  const yes = lang === 'el' ? 'Ναι' : 'Yes', no = lang === 'el' ? 'Όχι' : 'No';
  if (s.k === 'do' || s.k === 'io') return box(s);
  const q = diamond(s.cond);
  if (s.k === 'if' && s.no.length) {
    const a = column(s.yes.map((x) => pieceOf(x, lang))), b = column(s.no.map((x) => pieceOf(x, lang))), left = Math.max(q.w + 44, a.r + 18), right = Math.max(q.w + 44, b.l + 18), start = q.h + IN, tall = Math.max(a.h, b.h), h = start + q.h + tall + OUT;
    return {
      l: left + a.l, r: right + b.r, h, bare: false, draw: (d, x, y) => {
        const mid = y + q.h, top = mid + start, low = y + h;
        q.draw(d, x, mid);
        for (const [side, p, to, text] of [[-1, a, left, yes], [1, b, right, no]] as const) {
          const cx = x + side * to;
          wire(d, [[x + side * q.w, mid], [cx, mid], [cx, top]], !p.bare);
          note(d, x + side * (q.w + 8), mid - 15, text, side < 0 ? 'right' : 'left');
          p.draw(d, cx, top);
          wire(d, [[cx, top + p.h], [cx, low], [x, low]]);
        }
      },
    };
  }
  if (s.k === 'if') {
    const body = column(s.yes.map((x) => pieceOf(x, lang))), far = Math.max(q.w, body.r) + SIDE, h = q.h * 2 + IN + body.h + OUT;
    return {
      l: Math.max(q.w, body.l), r: far, h, bare: false, draw: (d, x, y) => {
        const mid = y + q.h, top = mid + q.h + IN;
        q.draw(d, x, mid);
        wire(d, [[x, mid + q.h], [x, top]], !body.bare);
        note(d, x + 9, mid + q.h + 12, yes, 'left');
        body.draw(d, x, top);
        wire(d, [[x, top + body.h], [x, y + h]]);
        wire(d, [[x + q.w, mid], [x + far, mid], [x + far, y + h], [x, y + h]], false);
        note(d, x + q.w + 4, mid - 15, no, 'left');
      },
    };
  }
  const body = column(s.body.map((x) => pieceOf(x, lang)));
  if (s.k === 'while') {
    const back = Math.max(q.w, body.l) + SIDE, far = Math.max(q.w, body.r) + SIDE, h = IN + q.h * 2 + IN + body.h + OUT * 2;
    return {
      l: back, r: far, h, bare: true, draw: (d, x, y) => {
        const mid = y + IN + q.h, top = mid + q.h + IN, low = top + body.h + OUT, joint = y + 8;
        wire(d, [[x, y], [x, mid - q.h]], true);
        q.draw(d, x, mid);
        wire(d, [[x, mid + q.h], [x, top]], !body.bare);
        note(d, x + 9, mid + q.h + 12, yes, 'left');
        body.draw(d, x, top);
        wire(d, [[x, top + body.h], [x, low], [x - back, low], [x - back, joint], [x, joint]], true);
        wire(d, [[x + q.w, mid], [x + far, mid], [x + far, y + h], [x, y + h]]);
        note(d, x + q.w + 4, mid - 15, no, 'left');
      },
    };
  }
  const back = Math.max(q.w, body.l) + SIDE, h = IN + body.h + GAP + q.h * 2 + OUT;
  return {
    l: back, r: Math.max(q.w, body.r), h, bare: true, draw: (d, x, y) => {
      const top = y + IN, mid = top + body.h + GAP + q.h, joint = y + 8;
      wire(d, [[x, y], [x, top]], !body.bare);
      body.draw(d, x, top);
      wire(d, [[x, top + body.h], [x, mid - q.h]], true);
      q.draw(d, x, mid);
      wire(d, [[x - q.w, mid], [x - back, mid], [x - back, joint], [x, joint]], true);
      note(d, x - q.w - 4, mid - 15, no, 'right');
      wire(d, [[x, mid + q.h], [x, y + h]]);
      note(d, x + 9, mid + q.h + 12, yes, 'left');
    },
  };
}

/** Where a long one goes on in the next column: the small circle of the books. */
const joint = (n: number): Piece => ({ l: 20, r: 20, h: 40, bare: false, draw: (d, x, y) => d.push({ t: 'ellipse', cx: x, cy: y + 20, rx: 20, ry: 20, fill: '#f3e8ff', c: PURPLE, sw: 2.2, o: 1 }, say(x, y + 20, String(n), { size: SIZE, c: INK, bold: true })) });
/** Smaller than this on the board and its words cannot be read from the last desk. */
const SMALLEST = 0.56, ROOM = { w: 1480, h: 840 }, BETWEEN = 70;
function chart(code: string, lang: Lang): { columns: Piece[] } | null {
  const read = stepsOf(code);
  if (!read) return null;
  const all = [end(lang === 'el' ? 'Αρχή' : 'Start'), ...read.steps.map((s) => pieceOf(s, lang)), end(lang === 'el' ? 'Τέλος' : 'End')];
  const sized = (columns: Piece[]) => ({ columns, scale: Math.min(1, ROOM.h / Math.max(...columns.map((c) => c.h)), ROOM.w / (columns.reduce((w, c) => w + c.l + c.r, 0) + BETWEEN * (columns.length - 1))) });
  const cutAt = (...cuts: number[]) => sized([0, ...cuts].map((from, i) => column([...(i ? [joint(i)] : []), ...all.slice(from, cuts[i] ?? all.length), ...(i < cuts.length ? [joint(i + 1)] : [])])));
  let best = sized([column(all)]);
  // Another column only where it makes the words clearly larger.
  const inner = all.map((_, i) => i).slice(2, -1);
  for (const tries of [inner.map((a) => cutAt(a)), inner.flatMap((a) => inner.filter((b) => b > a).map((b) => cutAt(a, b)))]) {
    const next = tries.reduce<typeof best | null>((top, t) => (!top || t.scale > top.scale ? t : top), null);
    if (next && best.scale < 0.8 && next.scale > best.scale * 1.15) best = next;
  }
  return best.scale < SMALLEST ? null : best;
}

export function sanitizeProgramChart(o: Record<string, unknown>, title?: string): ProgramChartSpec | null {
  const code = typeof o.code === 'string' ? o.code.slice(0, 3000) : '';
  return code && chart(code, 'el') ? { type: 'programchart', ...(title ? { title } : {}), code } : null;
}
export const programChartTitle = (_: ProgramChartSpec, lang: Lang): string => (lang === 'el' ? 'Διάγραμμα ροής' : 'Flowchart');
export const describeProgramChart = (s: ProgramChartSpec): string => `flowchart of this program:\n${s.code.slice(0, 900)}`;
export function layoutProgramChart(s: ProgramChartSpec, lang: Lang): DiagramPrim[] {
  const d: DiagramPrim[] = [];
  let x = 0;
  for (const c of chart(s.code, lang)?.columns ?? []) { c.draw(d, x + c.l, 0); x += c.l + c.r + BETWEEN; }
  // The boxes over the wires, the words over the boxes.
  const layer = (p: DiagramPrim) => (p.t === 'line' ? 0 : p.t === 'label' ? 2 : 1);
  return d.sort((a, b) => layer(a) - layer(b));
}

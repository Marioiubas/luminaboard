/**
 * ΓΛΩΣΣΑ, the teaching language of «Πληροφορική» (ΑΕΠΠ) in Γ΄ Λυκείου: runs a program step by
 * step and keeps the values of the variables, as in the book's «πίνακας τιμών».
 *
 * Covers: ΠΡΟΓΡΑΜΜΑ, ΣΤΑΘΕΡΕΣ, ΜΕΤΑΒΛΗΤΕΣ (simple and ΠΙΝΑΚΑΣ), ΔΙΑΒΑΣΕ, ΓΡΑΨΕ, <-, ΑΝ, ΕΠΙΛΕΞΕ,
 * ΟΣΟ, ΑΡΧΗ_ΕΠΑΝΑΛΗΨΗΣ, ΓΙΑ, the book's built-in functions, ΣΥΝΑΡΤΗΣΗ and ΔΙΑΔΙΚΑΣΙΑ.
 * Keywords are read with or without accents and in any case. «Αλγόριθμος … Τέλος» works too.
 */
export type GValue = number | string | boolean;
export type GType = 'ΑΚΕΡΑΙΑ' | 'ΠΡΑΓΜΑΤΙΚΗ' | 'ΧΑΡΑΚΤΗΡΑΣ' | 'ΛΟΓΙΚΗ';

export class GlossaError extends Error {
  constructor(message: string, public line: number, public endless = false) {
    super(message);
    this.name = 'GlossaError';
  }
}

export interface TraceRow { line: number; vars: Record<string, string> }
/** One command carried out, for going through a run step by step. */
export interface GlossaEvent {
  line: number;
  /** 1 in the program itself, more inside what it calls. */
  depth: number;
  unit: string;
  /** What it changed. */
  set: Record<string, string>;
  /** What its condition came to. */
  test?: boolean;
  /** Lines written so far. */
  out: number;
  /** A function or procedure starts here, with fresh variables. */
  enter?: boolean;
}
export interface GlossaResult {
  output: string[];
  trace: TraceRow[];
  steps: number;
  events: GlossaEvent[];
  /** What was written, piece by piece: worked out, or words standing in the program. */
  written: Array<Array<{ v: string; literal: boolean }>>;
  /** Values that were read. */
  taken: number;
  /** The program asked for more values than it was given. */
  needsInput?: boolean;
  error?: { message: string; line: number; endless?: boolean };
}

/* ---------- Words ---------- */

const plain = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toUpperCase().normalize('NFC');

/** Capital letters that look the same: «Α_Μ» typed with a Latin A is still Α_Μ. */
const TWINS: Record<string, string> = { A: 'Α', B: 'Β', E: 'Ε', Z: 'Ζ', H: 'Η', I: 'Ι', K: 'Κ', M: 'Μ', N: 'Ν', O: 'Ο', P: 'Ρ', T: 'Τ', Y: 'Υ', X: 'Χ' };
export const foldWord = (s: string): string => {
  const p = plain(s);
  return /[A-Z]/.test(p) && !/[CDFGJLQRSUVW]/.test(p) ? p.replace(/[A-Z]/g, (c) => TWINS[c] ?? c) : p;
};

interface Tok { t: 'word' | 'num' | 'str' | 'op' | 'eol' | 'end'; v: string; line: number; raw: string }

function tokenize(src: string): Tok[] {
  const out: Tok[] = [];
  src.split(/\r?\n/).forEach((text, i) => {
    const line = i + 1;
    const push = (t: Tok['t'], v: string, raw = v) => out.push({ t, v, line, raw });
    let s = text;
    // & at the start of a line continues the one before.
    if (/^\s*&/.test(s)) {
      if (out[out.length - 1]?.t === 'eol') out.pop();
      s = s.replace(/^\s*&/, ' ');
    }
    let j = 0;
    while (j < s.length) {
      const rest = s.slice(j);
      let m: RegExpMatchArray | null;
      if ((m = rest.match(/^\s+/))) j += m[0].length;
      else if (rest[0] === '!') break;
      else if ((m = rest.match(/^(?:'([^']*)'|"([^"]*)"|«([^»]*)»|‘([^’]*)’|’([^’]*)’)/))) {
        push('str', m.slice(1).find((x) => x !== undefined) ?? '');
        j += m[0].length;
      } else if ((m = rest.match(/^\d+(?:\.(?!\.)\d+)?/))) {
        push('num', m[0]);
        j += m[0].length;
      } else if ((m = rest.match(/^[\p{L}_][\p{L}\p{N}_]*/u))) {
        push('word', foldWord(m[0]), m[0]);
        j += m[0].length;
      } else if ((m = rest.match(/^(?:<-|←|<=|>=|<>|≤|≥|≠|\.\.|[-+*/^=<>()[\],:])/))) {
        const op = ({ '←': '<-', '≤': '<=', '≥': '>=', '≠': '<>' } as Record<string, string>)[m[0]] ?? m[0];
        push('op', op);
        j += m[0].length;
      } else throw new GlossaError(`Δεν αναγνωρίζω το «${rest[0]}».`, line);
    }
    if (out.length && out[out.length - 1].t !== 'eol') push('eol', '');
  });
  out.push({ t: 'end', v: '', line: src.split('\n').length, raw: '' });
  return out;
}

/* ---------- Tree ---------- */

type Expr =
  | { k: 'val'; v: GValue; real?: boolean }
  | { k: 'var'; name: string; index: Expr[]; line: number }
  | { k: 'call'; name: string; args: Expr[]; line: number }
  | { k: 'un'; op: string; a: Expr; line: number }
  | { k: 'bin'; op: string; a: Expr; b: Expr; line: number };
type Target = Extract<Expr, { k: 'var' }>;

type Stmt = { line: number } & (
  | { k: 'set'; to: Target; e: Expr }
  | { k: 'read'; to: Target[] }
  | { k: 'write'; e: Expr[] }
  | { k: 'if'; arms: Array<{ c: Expr | null; body: Stmt[] }> }
  | { k: 'select'; e: Expr; arms: Array<{ tests: Array<{ op: string; a: Expr; b?: Expr }> | null; body: Stmt[] }> }
  | { k: 'while'; c: Expr; body: Stmt[] }
  | { k: 'until'; c: Expr; body: Stmt[]; end: number }
  | { k: 'for'; v: string; from: Expr; to: Expr; by: Expr | null; body: Stmt[] }
  | { k: 'call'; name: string; args: Expr[] }
);

interface Decl { type: GType; dims: Expr[] | null; line: number }
interface Unit { name: string; label: string; kind: 'program' | 'function' | 'procedure'; type?: GType; params: string[]; consts: Array<{ name: string; e: Expr }>; vars: Map<string, Decl> | null; body: Stmt[]; line: number }

const TYPES: Record<string, GType> = {
  ΑΚΕΡΑΙΕΣ: 'ΑΚΕΡΑΙΑ', ΑΚΕΡΑΙΑ: 'ΑΚΕΡΑΙΑ', ΠΡΑΓΜΑΤΙΚΕΣ: 'ΠΡΑΓΜΑΤΙΚΗ', ΠΡΑΓΜΑΤΙΚΗ: 'ΠΡΑΓΜΑΤΙΚΗ',
  ΧΑΡΑΚΤΗΡΕΣ: 'ΧΑΡΑΚΤΗΡΑΣ', ΧΑΡΑΚΤΗΡΑΣ: 'ΧΑΡΑΚΤΗΡΑΣ', ΛΟΓΙΚΕΣ: 'ΛΟΓΙΚΗ', ΛΟΓΙΚΗ: 'ΛΟΓΙΚΗ',
};
const BUILT_IN: Record<string, (x: number) => number> = {
  Α_Μ: Math.trunc, Α_Τ: Math.abs, Τ_Ρ: Math.sqrt, Ε: Math.exp, ΛΟΓ: Math.log,
  ΗΜ: (x) => Math.sin((x * Math.PI) / 180), ΣΥΝ: (x) => Math.cos((x * Math.PI) / 180), ΕΦ: (x) => Math.tan((x * Math.PI) / 180),
};
const BLOCK_ENDS = new Set([
  'ΤΕΛΟΣ_ΑΝ', 'ΑΛΛΙΩΣ', 'ΑΛΛΙΩΣ_ΑΝ', 'ΤΕΛΟΣ_ΕΠΑΝΑΛΗΨΗΣ', 'ΜΕΧΡΙΣ_ΟΤΟΥ', 'ΤΕΛΟΣ_ΠΡΟΓΡΑΜΜΑΤΟΣ', 'ΤΕΛΟΣ_ΣΥΝΑΡΤΗΣΗΣ',
  'ΤΕΛΟΣ_ΔΙΑΔΙΚΑΣΙΑΣ', 'ΠΕΡΙΠΤΩΣΗ', 'ΤΕΛΟΣ_ΕΠΙΛΟΓΩΝ', 'ΤΕΛΟΣ',
]);
/** Words of the language: a program can't give them to something of its own. The functions' names (Ε, ΛΟΓ, …) stay free here. */
const RESERVED = new Set(
  [
    ...Object.keys(TYPES), ...BLOCK_ENDS, 'ΠΡΟΓΡΑΜΜΑ', 'ΣΥΝΑΡΤΗΣΗ', 'ΔΙΑΔΙΚΑΣΙΑ', 'ΣΤΑΘΕΡΕΣ', 'ΜΕΤΑΒΛΗΤΕΣ', 'ΑΡΧΗ', 'ΔΙΑΒΑΣΕ', 'ΓΡΑΨΕ', 'ΑΝ', 'ΤΟΤΕ', 'ΕΠΙΛΕΞΕ', 'ΟΣΟ', 'ΕΠΑΝΑΛΑΒΕ',
    'ΑΡΧΗ_ΕΠΑΝΑΛΗΨΗΣ', 'ΓΙΑ', 'ΑΠΟ', 'ΜΕΧΡΙ', 'ΜΕ_ΒΗΜΑ', 'ΚΑΛΕΣΕ', 'ΚΑΙ', 'ΟΧΙ', 'DIV', 'MOD', 'ΑΛΗΘΗΣ', 'ΨΕΥΔΗΣ',
  ].filter((w) => w !== 'ΤΕΛΟΣ').map(foldWord)
);

class Parser {
  i = 0;
  constructor(private toks: Tok[]) {}
  get cur(): Tok { return this.toks[this.i]; }
  is(v: string): boolean { return (this.cur.t === 'word' || this.cur.t === 'op') && this.cur.v === v; }
  eat(v: string): boolean {
    if (!this.is(v)) return false;
    this.i++;
    return true;
  }
  fail(message: string): never { throw new GlossaError(message, this.cur.line); }
  need(v: string): void {
    if (!this.eat(v)) this.fail(`Εδώ περίμενα «${v}»${this.cur.t === 'eol' || this.cur.t === 'end' ? '' : `, όχι «${this.cur.raw}»`}.`);
  }
  eol(): void {
    if (this.cur.t === 'end') return;
    if (this.cur.t !== 'eol') this.fail(`Δεν περίμενα «${this.cur.raw}» εδώ.`);
    this.i++;
  }
  name(): string {
    if (this.cur.t !== 'word') this.fail('Εδώ περίμενα ένα όνομα.');
    return this.toks[this.i++].v;
  }
  /** The name a program gives to something of its own. */
  newName(): string {
    if (this.cur.t === 'word' && RESERVED.has(this.cur.v)) this.fail(`Το «${this.cur.raw}» είναι δεσμευμένη λέξη της ΓΛΩΣΣΑΣ. Διαλέξτε άλλο όνομα.`);
    return this.name();
  }

  program(): Unit[] {
    const units: Unit[] = [];
    while (this.cur.t === 'eol') this.i++;
    while (this.cur.t !== 'end') {
      units.push(this.unit());
      while ((this.cur.t as string) === 'eol') this.i++;
    }
    if (!units.some((u) => u.kind === 'program')) this.fail('Το πρόγραμμα αρχίζει με «ΠΡΟΓΡΑΜΜΑ όνομα».');
    return units;
  }

  unit(): Unit {
    const line = this.cur.line;
    const loose = this.eat('ΑΛΓΟΡΙΘΜΟΣ');
    const kind = loose || this.eat('ΠΡΟΓΡΑΜΜΑ') ? 'program' : this.eat('ΣΥΝΑΡΤΗΣΗ') ? 'function' : this.eat('ΔΙΑΔΙΚΑΣΙΑ') ? 'procedure' : this.fail('Το πρόγραμμα αρχίζει με «ΠΡΟΓΡΑΜΜΑ όνομα».');
    const label = this.cur.raw;
    const u: Unit = { name: this.newName(), label, kind, params: [], consts: [], vars: loose ? null : new Map(), body: [], line };
    if (this.eat('(')) {
      while (!this.eat(')')) {
        u.params.push(this.newName());
        if (!this.is(')')) this.need(',');
      }
    }
    if (kind === 'function') {
      this.need(':');
      u.type = this.type();
    }
    this.eol();
    if (this.eat('ΣΤΑΘΕΡΕΣ')) {
      this.eol();
      while (!this.is('ΜΕΤΑΒΛΗΤΕΣ') && !this.is('ΑΡΧΗ')) {
        const name = this.newName();
        this.need('=');
        u.consts.push({ name, e: this.expr() });
        this.eol();
      }
    }
    if (this.eat('ΜΕΤΑΒΛΗΤΕΣ')) {
      this.eol();
      while (!this.is('ΑΡΧΗ')) {
        const type = this.type();
        this.need(':');
        do {
          const at = this.cur.line;
          const name = this.newName();
          if (u.vars!.has(name)) throw new GlossaError(`Η μεταβλητή «${name}» έχει δηλωθεί δύο φορές (κεφαλαία, μικρά, ελληνικά και λατινικά που μοιάζουν είναι το ίδιο).`, at);
          u.vars!.set(name, { type, dims: this.eat('[') ? this.list(']') : null, line: at });
        } while (this.eat(','));
        this.eol();
      }
    }
    if (loose) this.eat('ΑΡΧΗ') && this.eol();
    else {
      this.need('ΑΡΧΗ');
      this.eol();
    }
    u.body = this.block();
    if (loose) {
      this.need('ΤΕΛΟΣ');
      if (this.cur.t === 'word') this.i++;
    } else {
      this.need(kind === 'program' ? 'ΤΕΛΟΣ_ΠΡΟΓΡΑΜΜΑΤΟΣ' : kind === 'function' ? 'ΤΕΛΟΣ_ΣΥΝΑΡΤΗΣΗΣ' : 'ΤΕΛΟΣ_ΔΙΑΔΙΚΑΣΙΑΣ');
      if (this.cur.t === 'word') this.i++;
    }
    this.eol();
    return u;
  }

  type(): GType {
    const t = this.cur.t === 'word' ? TYPES[this.cur.v] : undefined;
    if (!t) this.fail('Εδώ περίμενα τύπο: ΑΚΕΡΑΙΕΣ, ΠΡΑΓΜΑΤΙΚΕΣ, ΧΑΡΑΚΤΗΡΕΣ ή ΛΟΓΙΚΕΣ.');
    this.i++;
    return t as GType;
  }

  list(close: string): Expr[] {
    const out: Expr[] = [];
    if (this.eat(close)) return out;
    do out.push(this.expr());
    while (this.eat(','));
    this.need(close);
    return out;
  }

  /** «τέλος» is a word only of the free algorithms; elsewhere it is a good name for a variable. */
  ownEnd(): boolean {
    const next = this.toks[this.i + 1];
    return this.cur.v === 'ΤΕΛΟΣ' && next?.t === 'op' && (next.v === '<-' || next.v === '[');
  }

  block(): Stmt[] {
    const out: Stmt[] = [];
    for (;;) {
      while (this.cur.t === 'eol') this.i++;
      if (this.cur.t === 'end' || (this.cur.t === 'word' && BLOCK_ENDS.has(this.cur.v) && !this.ownEnd())) return out;
      out.push(this.stmt());
    }
  }

  target(): Target {
    const line = this.cur.line;
    const name = this.name();
    return { k: 'var', name, index: this.eat('[') ? this.list(']') : [], line };
  }

  stmt(): Stmt {
    const line = this.cur.line;
    if (this.eat('ΔΙΑΒΑΣΕ')) {
      const to = [this.target()];
      while (this.eat(',')) to.push(this.target());
      this.eol();
      return { k: 'read', to, line };
    }
    if (this.eat('ΓΡΑΨΕ') || this.eat('ΕΜΦΑΝΙΣΕ') || this.eat('ΕΚΤΥΠΩΣΕ')) {
      const e: Expr[] = [];
      if (this.cur.t !== 'eol' && this.cur.t !== 'end') {
        do e.push(this.expr());
        while (this.eat(','));
      }
      this.eol();
      return { k: 'write', e, line };
    }
    if (this.eat('ΑΝ')) {
      const arms: Array<{ c: Expr | null; body: Stmt[] }> = [];
      const c = this.expr();
      this.need('ΤΟΤΕ');
      if (this.cur.t !== 'eol') {
        // One line: ΑΝ … ΤΟΤΕ εντολή
        return { k: 'if', arms: [{ c, body: [this.stmt()] }], line };
      }
      arms.push({ c, body: this.block() });
      while (this.eat('ΑΛΛΙΩΣ_ΑΝ')) {
        const c2 = this.expr();
        this.need('ΤΟΤΕ');
        arms.push({ c: c2, body: this.block() });
      }
      if (this.eat('ΑΛΛΙΩΣ')) arms.push({ c: null, body: this.block() });
      this.need('ΤΕΛΟΣ_ΑΝ');
      this.eol();
      return { k: 'if', arms, line };
    }
    if (this.eat('ΕΠΙΛΕΞΕ')) {
      const e = this.expr();
      this.eol();
      const arms: Extract<Stmt, { k: 'select' }>['arms'] = [];
      while (this.eat('ΠΕΡΙΠΤΩΣΗ')) {
        if (this.eat('ΑΛΛΙΩΣ')) arms.push({ tests: null, body: this.block() });
        else {
          const tests: Array<{ op: string; a: Expr; b?: Expr }> = [];
          do {
            const op = ['<', '<=', '>', '>=', '=', '<>'].find((o) => this.eat(o));
            const a = this.sum();
            tests.push(op ? { op, a } : this.eat('..') ? { op: '..', a, b: this.sum() } : { op: '=', a });
          } while (this.eat(','));
          arms.push({ tests, body: this.block() });
        }
      }
      this.need('ΤΕΛΟΣ_ΕΠΙΛΟΓΩΝ');
      this.eol();
      return { k: 'select', e, arms, line };
    }
    if (this.eat('ΟΣΟ')) {
      const c = this.expr();
      this.need('ΕΠΑΝΑΛΑΒΕ');
      const body = this.block();
      this.need('ΤΕΛΟΣ_ΕΠΑΝΑΛΗΨΗΣ');
      this.eol();
      return { k: 'while', c, body, line };
    }
    if (this.eat('ΑΡΧΗ_ΕΠΑΝΑΛΗΨΗΣ')) {
      const body = this.block();
      const end = this.cur.line;
      this.need('ΜΕΧΡΙΣ_ΟΤΟΥ');
      const c = this.expr();
      this.eol();
      return { k: 'until', c, body, line, end };
    }
    if (this.eat('ΓΙΑ')) {
      const v = this.name();
      this.need('ΑΠΟ');
      const from = this.expr();
      this.need('ΜΕΧΡΙ');
      const to = this.expr();
      const by = this.eat('ΜΕ_ΒΗΜΑ') || (this.eat('ΜΕ') && (this.need('ΒΗΜΑ'), true)) ? this.expr() : null;
      const body = this.block();
      this.need('ΤΕΛΟΣ_ΕΠΑΝΑΛΗΨΗΣ');
      this.eol();
      return { k: 'for', v, from, to, by, body, line };
    }
    if (this.eat('ΚΑΛΕΣΕ')) {
      const name = this.name();
      const args = this.eat('(') ? this.list(')') : [];
      this.eol();
      return { k: 'call', name, args, line };
    }
    if (this.cur.t !== 'word') this.fail(`Δεν περίμενα «${this.cur.raw}» στην αρχή της εντολής.`);
    const to = this.target();
    if (!this.is('<-')) this.fail(`Δεν καταλαβαίνω την εντολή. Για εκχώρηση γράψτε «${to.name} <- …».`);
    this.i++;
    const e = this.expr();
    this.eol();
    return { k: 'set', to, e, line };
  }

  expr(): Expr {
    let a = this.and();
    while (this.is('Η')) {
      const line = this.cur.line;
      this.i++;
      a = { k: 'bin', op: 'Η', a, b: this.and(), line };
    }
    return a;
  }
  and(): Expr {
    let a = this.not();
    while (this.is('ΚΑΙ')) {
      const line = this.cur.line;
      this.i++;
      a = { k: 'bin', op: 'ΚΑΙ', a, b: this.not(), line };
    }
    return a;
  }
  not(): Expr {
    const line = this.cur.line;
    return this.eat('ΟΧΙ') ? { k: 'un', op: 'ΟΧΙ', a: this.not(), line } : this.compare();
  }
  compare(): Expr {
    const a = this.sum();
    const line = this.cur.line;
    const op = ['=', '<>', '<=', '>=', '<', '>'].find((o) => this.eat(o));
    return op ? { k: 'bin', op, a, b: this.sum(), line } : a;
  }
  sum(): Expr {
    let a = this.product();
    for (;;) {
      const line = this.cur.line;
      const op = ['+', '-'].find((o) => this.eat(o));
      if (!op) return a;
      a = { k: 'bin', op, a, b: this.product(), line };
    }
  }
  product(): Expr {
    let a = this.power();
    for (;;) {
      const line = this.cur.line;
      const op = ['*', '/', 'DIV', 'MOD'].find((o) => this.eat(o));
      if (!op) return a;
      a = { k: 'bin', op, a, b: this.power(), line };
    }
  }
  power(): Expr {
    const line = this.cur.line;
    if (this.eat('-')) return { k: 'un', op: '-', a: this.power(), line };
    if (this.eat('+')) return this.power();
    const a = this.atom();
    return this.eat('^') ? { k: 'bin', op: '^', a, b: this.power(), line } : a;
  }
  atom(): Expr {
    const t = this.cur;
    if (t.t === 'num') {
      this.i++;
      return { k: 'val', v: Number(t.v), real: t.v.includes('.') };
    }
    if (t.t === 'str') {
      this.i++;
      return { k: 'val', v: t.v };
    }
    if (this.eat('(')) {
      const e = this.expr();
      this.need(')');
      return e;
    }
    if (this.eat('ΑΛΗΘΗΣ')) return { k: 'val', v: true };
    if (this.eat('ΨΕΥΔΗΣ')) return { k: 'val', v: false };
    if (t.t !== 'word') this.fail(t.t === 'eol' || t.t === 'end' ? 'Η έκφραση δεν τελείωσε.' : `Δεν περίμενα «${t.raw}» εδώ.`);
    this.i++;
    if (this.eat('(')) return { k: 'call', name: t.v, args: this.list(')'), line: t.line };
    return { k: 'var', name: t.v, index: this.eat('[') ? this.list(']') : [], line: t.line };
  }
}

/* ---------- Running ---------- */

interface Arr { type: GType; dims: number[]; cells: Map<string, GValue> }
type Slot = { type: GType | null; value: GValue | undefined; arr?: Arr; fixed?: boolean };

const show = (v: GValue | undefined, type?: GType | null): string =>
  v === undefined ? '' : typeof v === 'boolean' ? (v ? 'ΑΛΗΘΗΣ' : 'ΨΕΥΔΗΣ') : typeof v === 'number' ? (type === 'ΠΡΑΓΜΑΤΙΚΗ' && Number.isInteger(v) ? v.toFixed(1) : String(Math.round(v * 1e10) / 1e10)) : v;
/** The same in an error message: text goes in quotes, so that 'ΑΛΗΘΗΣ' is not taken for ΑΛΗΘΗΣ. */
const quoted = (v: GValue): string => (typeof v === 'string' ? `'${v}'` : show(v));

class NeedsInput extends Error {}

const MAX_STEPS = 50000;
const MAX_TRACE = 400;
const MAX_OUTPUT = 500;
const MAX_EVENTS = 3000;

/** The program as a tree, or where it stops making sense. */
export function parseGlossa(source: string): Unit[] {
  return new Parser(tokenize(source)).program();
}
export type { Expr, Stmt, Unit };

/** The variables at one moment of a run: those of the unit that is running, after `done` commands. */
export function stateAt(events: GlossaEvent[], done: number): { unit: string; vars: Array<[string, string]>; changed: Set<string> } {
  const frames: Array<Map<string, string>> = [];
  let last: GlossaEvent | undefined;
  for (const e of events.slice(0, done)) {
    if (e.enter) frames[e.depth] = new Map();
    frames.length = Math.min(frames.length, e.depth + 1);
    const f = (frames[e.depth] ??= new Map());
    for (const [k, v] of Object.entries(e.set)) f.set(k, v);
    last = e;
  }
  return { unit: last?.unit ?? '', vars: last ? [...(frames[last.depth] ?? [])] : [], changed: new Set(Object.keys(last?.set ?? {})) };
}

export function runGlossa(source: string, input: string[] = []): GlossaResult {
  const res: GlossaResult = { output: [], trace: [], steps: 0, events: [], written: [], taken: 0 };
  const queue = [...input];
  let line = 1;
  let depth = 0;
  try {
    const units = new Parser(tokenize(source)).program();
    const main = units.find((u) => u.kind === 'program')!;
    const subs = new Map(units.filter((u) => u !== main).map((u) => [u.name, u]));

    const fail = (m: string, at = line): never => { throw new GlossaError(m, at); };
    const event = (at: number, unit: Unit, enter = false): GlossaEvent | null => {
      if (res.events.length >= MAX_EVENTS) return null;
      const e: GlossaEvent = { line: at, depth, unit: unit.label, set: {}, out: res.output.length, ...(enter ? { enter } : {}) };
      res.events.push(e);
      return e;
    };
    const tick = (at: number, unit: Unit) => {
      line = at;
      event(at, unit);
      if (++res.steps > MAX_STEPS) throw new GlossaError('Το πρόγραμμα δεν τελειώνει: μήπως έχει ατέρμονα βρόχο;', at, true);
    };

    const fit = (v: GValue, type: GType | null, name: string): GValue => {
      if (!type) return v;
      if (type === 'ΑΚΕΡΑΙΑ' && (typeof v !== 'number' || !Number.isInteger(v))) fail(`Η «${name}» είναι ΑΚΕΡΑΙΑ και δεν δέχεται την τιμή ${quoted(v)}.`);
      if (type === 'ΠΡΑΓΜΑΤΙΚΗ' && typeof v !== 'number') fail(`Η «${name}» είναι ΠΡΑΓΜΑΤΙΚΗ και δεν δέχεται την τιμή ${quoted(v)}.`);
      if (type === 'ΧΑΡΑΚΤΗΡΑΣ' && typeof v !== 'string') fail(`Η «${name}» είναι ΧΑΡΑΚΤΗΡΑΣ και δεν δέχεται την τιμή ${quoted(v)}.`);
      if (type === 'ΛΟΓΙΚΗ' && typeof v !== 'boolean') fail(`Η «${name}» είναι ΛΟΓΙΚΗ και δεν δέχεται την τιμή ${quoted(v)}.`);
      return v;
    };

    const runUnit = (u: Unit, args: Slot[]): Map<string, Slot> => {
      if (++depth > 200) fail('Πάρα πολλές κλήσεις η μία μέσα στην άλλη.');
      const env = new Map<string, Slot>();
      const num = (e: Expr): number => {
        const v = ev(e);
        if (typeof v !== 'number') return fail('Εδώ χρειάζεται αριθμός.');
        return v;
      };
      const bool = (e: Expr): boolean => {
        const v = ev(e);
        if (typeof v !== 'boolean') return fail('Εδώ χρειάζεται συνθήκη (ΑΛΗΘΗΣ ή ΨΕΥΔΗΣ).');
        return v;
      };
      const slot = (name: string, at: number, writing: boolean): Slot => {
        const s = env.get(name);
        if (s) return s;
        if (!u.vars && writing) {
          const made: Slot = { type: null, value: undefined };
          env.set(name, made);
          return made;
        }
        return fail(u.vars ? `Η μεταβλητή «${name}» δεν έχει δηλωθεί στις ΜΕΤΑΒΛΗΤΕΣ.` : `Η μεταβλητή «${name}» δεν έχει τιμή.`, at);
      };
      const cell = (t: Target, s: Slot, writing: boolean): string => {
        if (!s.arr && !u.vars && writing && s.value === undefined) s.arr = { type: null as unknown as GType, dims: t.index.map(() => Infinity), cells: new Map() };
        if (!s.arr) return fail(`Η «${t.name}» δεν είναι πίνακας.`, t.line);
        const at = t.index.map(num);
        if (at.length !== s.arr.dims.length) fail(`Ο πίνακας «${t.name}» έχει ${s.arr.dims.length === 1 ? 'μία διάσταση' : `${s.arr.dims.length} διαστάσεις`}.`, t.line);
        at.forEach((n, d) => {
          if (!Number.isInteger(n) || n < 1 || n > s.arr!.dims[d]) fail(`Η θέση ${show(n)} είναι έξω από τον πίνακα «${t.name}» (1 έως ${s.arr!.dims[d]}).`, t.line);
        });
        return at.join(',');
      };
      const get = (t: Target): GValue => {
        const s = slot(t.name, t.line, false);
        if (t.index.length) {
          const key = cell(t, s, false);
          return s.arr!.cells.get(key) ?? fail(`Η ${t.name}[${key}] δεν έχει τιμή ακόμα.`, t.line);
        }
        if (s.arr) return fail(`Ο «${t.name}» είναι πίνακας: γράψτε και τη θέση, π.χ. ${t.name}[1].`, t.line);
        return s.value ?? fail(`Η «${t.name}» δεν έχει τιμή ακόμα.`, t.line);
      };
      const set = (t: Target, v: GValue) => {
        const s = slot(t.name, t.line, true);
        if (s.fixed) fail(`Η «${t.name}» είναι σταθερά και δεν αλλάζει.`, t.line);
        if (t.index.length) {
          const key = cell(t, s, true);
          s.arr!.cells.set(key, fit(v, s.arr!.type, t.name));
          note({ [`${t.name}[${key}]`]: show(v, s.arr!.type) });
        } else {
          if (s.arr) fail(`Ο «${t.name}» είναι πίνακας: γράψτε και τη θέση, π.χ. ${t.name}[1].`, t.line);
          s.value = fit(v, s.type, t.name);
          note({ [t.name]: show(v, s.type) });
        }
      };
      const note = (vars: Record<string, string>) => {
        const now = res.events[res.events.length - 1];
        if (now && res.events.length < MAX_EVENTS) Object.assign(now.set, vars);
        if (u.kind === 'program' && res.trace.length < MAX_TRACE) res.trace.push({ line, vars });
      };
      const compare = (op: string, a: GValue, b: GValue): boolean => {
        if (typeof a !== typeof b) fail(`Δεν συγκρίνονται οι τιμές ${quoted(a)} και ${quoted(b)}: έχουν διαφορετικό τύπο.`);
        if (typeof a === 'boolean' && op !== '=' && op !== '<>') fail('Οι λογικές τιμές συγκρίνονται μόνο με = και <>.');
        const near = typeof a === 'number' && Math.abs(a - (b as number)) < 1e-12;
        switch (op) {
          case '=': return near || a === b;
          case '<>': return !near && a !== b;
          case '<': return !near && a < b;
          case '<=': return near || a <= b;
          case '>': return !near && a > b;
          default: return near || a >= b;
        }
      };
      const ev = (e: Expr): GValue => {
        switch (e.k) {
          case 'val': return e.v;
          case 'var': return get(e);
          case 'un': return e.op === '-' ? -num(e.a) : !bool(e.a);
          case 'call': {
            const f = BUILT_IN[e.name];
            if (f) {
              if (e.args.length !== 1) fail(`Η ${e.name} θέλει μία τιμή.`, e.line);
              const x = num(e.args[0]);
              if (e.name === 'Τ_Ρ' && x < 0) fail('Δεν υπάρχει ρίζα αρνητικού αριθμού.', e.line);
              if (e.name === 'ΛΟΓ' && x <= 0) fail('Ο λογάριθμος θέλει θετικό αριθμό.', e.line);
              return f(x);
            }
            const sub = subs.get(e.name);
            if (!sub || sub.kind !== 'function') return fail(`Δεν υπάρχει συνάρτηση «${e.name}».`, e.line);
            return callUnit(sub, e.args, e.line).get(sub.name)!.value ?? fail(`Η συνάρτηση «${e.name}» δεν έδωσε τιμή στο όνομά της.`, e.line);
          }
          case 'bin': {
            if (e.op === 'ΚΑΙ') return bool(e.a) && bool(e.b);
            if (e.op === 'Η') return bool(e.a) || bool(e.b);
            if (['=', '<>', '<', '<=', '>', '>='].includes(e.op)) return compare(e.op, ev(e.a), ev(e.b));
            const a = num(e.a);
            const b = num(e.b);
            if ((e.op === '/' || e.op === 'DIV' || e.op === 'MOD') && b === 0) fail('Διαίρεση με το μηδέν.', e.line);
            if ((e.op === 'DIV' || e.op === 'MOD') && !(Number.isInteger(a) && Number.isInteger(b))) fail(`Το ${e.op} θέλει ακέραιους αριθμούς.`, e.line);
            switch (e.op) {
              case '+': return a + b;
              case '-': return a - b;
              case '*': return a * b;
              case '/': return a / b;
              case 'DIV': return Math.trunc(a / b);
              case 'MOD': return a % b;
              default: return a ** b;
            }
          }
        }
      };
      const callUnit = (sub: Unit, given: Expr[], at: number): Map<string, Slot> => {
        if (given.length !== sub.params.length) fail(`Η «${sub.name}» θέλει ${sub.params.length} τιμές και πήρε ${given.length}.`, at);
        const slots = given.map((g): Slot => {
          if (g.k === 'var' && !g.index.length) {
            const s = slot(g.name, g.line, true);
            return s.arr ? s : { type: s.type, value: s.value };
          }
          return { type: null, value: ev(g) };
        });
        const inner = runUnit(sub, slots);
        line = at;
        event(at, u);
        // A procedure hands its parameters' new values back to the variables it was called with.
        if (sub.kind === 'procedure') {
          given.forEach((g, i) => {
            const v = inner.get(sub.params[i])!;
            if (g.k === 'var' && !v.arr && v.value !== undefined && !slot(g.name, g.line, true).fixed) set(g, v.value);
          });
        }
        return inner;
      };
      const read = (t: Target) => {
        if (!queue.length) throw new NeedsInput();
        const raw = queue.shift()!.trim();
        res.taken++;
        const s = slot(t.name, t.line, true);
        const type = t.index.length ? s.arr?.type : s.type;
        const n = Number(raw.replace(',', '.'));
        const isNumber = raw !== '' && Number.isFinite(n);
        if ((type === 'ΑΚΕΡΑΙΑ' || type === 'ΠΡΑΓΜΑΤΙΚΗ') && !isNumber) fail(`Το «${raw}» δεν είναι αριθμός για την «${t.name}».`);
        const answer = plain(raw);
        set(t, type === 'ΧΑΡΑΚΤΗΡΑΣ' ? raw : type === 'ΛΟΓΙΚΗ' ? answer === 'ΑΛΗΘΗΣ' : isNumber ? n : raw);
      };
      const asks = (e: Expr): boolean => {
        const now = res.events[res.events.length - 1];
        const v = bool(e);
        if (now) now.test = v;
        return v;
      };
      const run = (body: Stmt[]): void => {
        for (const s of body) {
          tick(s.line, u);
          switch (s.k) {
            case 'set': set(s.to, ev(s.e)); break;
            case 'read': s.to.forEach(read); break;
            case 'write': {
              if (res.output.length >= MAX_OUTPUT) fail('Το πρόγραμμα γράφει πάρα πολλές γραμμές.');
              const parts = s.e.map((e) => ({ v: show(ev(e), e.k === 'val' && e.real ? 'ΠΡΑΓΜΑΤΙΚΗ' : e.k === 'var' ? (env.get(e.name)?.arr?.type ?? env.get(e.name)?.type) : null), literal: e.k === 'val' && typeof e.v === 'string' }));
              res.output.push(parts.map((p) => p.v).join(' '));
              res.written.push(parts);
              const now = res.events[res.events.length - 1];
              if (now && res.events.length < MAX_EVENTS) now.out = res.output.length;
              break;
            }
            case 'if': {
              const arm = s.arms.find((x) => !x.c || asks(x.c));
              if (arm) run(arm.body);
              break;
            }
            case 'select': {
              const v = ev(s.e);
              const arm = s.arms.find((x) => !x.tests || x.tests.some((q) => (q.op === '..' ? compare('>=', v, ev(q.a)) && compare('<=', v, ev(q.b!)) : compare(q.op, v, ev(q.a)))));
              if (arm) run(arm.body);
              break;
            }
            case 'while':
              while (asks(s.c)) {
                run(s.body);
                tick(s.line, u);
              }
              break;
            case 'until':
              do {
                run(s.body);
                tick(s.end, u);
              } while (!asks(s.c));
              break;
            case 'for': {
              const t: Target = { k: 'var', name: s.v, index: [], line: s.line };
              const to = num(s.to);
              const by = s.by ? num(s.by) : 1;
              if (by === 0) fail('Το βήμα δεν μπορεί να είναι 0.');
              for (let v = num(s.from); by > 0 ? v <= to + 1e-9 : v >= to - 1e-9; v = num(t) + by) {
                line = s.line;
                set(t, v);
                run(s.body);
                tick(s.line, u);
              }
              break;
            }
            case 'call': {
              const sub = subs.get(s.name);
              if (!sub || sub.kind !== 'procedure') fail(`Δεν υπάρχει διαδικασία «${s.name}».`);
              callUnit(sub!, s.args, s.line);
              break;
            }
          }
        }
      };

      line = u.line;
      for (const c of u.consts) {
        const v = ev(c.e);
        env.set(c.name, { type: null, value: v, fixed: true });
      }
      for (const [name, d] of u.vars ?? []) {
        line = d.line;
        const dims = d.dims?.map(num);
        if (dims?.some((n) => !Number.isInteger(n) || n < 1 || n > 10000)) fail(`Το μέγεθος του πίνακα «${name}» δεν είναι σωστό.`);
        env.set(name, { type: d.type, value: undefined, arr: dims ? { type: d.type, dims, cells: new Map() } : undefined });
      }
      if (u.kind === 'function') env.set(u.name, { type: u.type!, value: undefined });
      u.params.forEach((p, i) => {
        const own = env.get(p);
        if (!own) return fail(`Η παράμετρος «${p}» δεν έχει δηλωθεί στις ΜΕΤΑΒΛΗΤΕΣ.`, u.line);
        if (Boolean(own.arr) !== Boolean(args[i].arr)) return fail(`Η παράμετρος «${p}» ${own.arr ? 'θέλει πίνακα' : 'δεν είναι πίνακας'}.`);
        if (own.arr) env.set(p, args[i]);
        else if (args[i].value !== undefined) own.value = fit(args[i].value!, own.type, p);
      });
      if (u.kind !== 'program') {
        const start = event(u.line, u, true);
        if (start) for (const p of u.params) { const s = env.get(p)!; start.set[p] = s.arr ? '[…]' : show(s.value, s.type); }
      }
      run(u.body);
      depth--;
      return env;
    };

    runUnit(main, []);
  } catch (err) {
    if (err instanceof NeedsInput) res.needsInput = true;
    else if (err instanceof GlossaError) res.error = { message: err.message, line: err.line, ...(err.endless ? { endless: true } : {}) };
    else if (err instanceof RangeError) res.error = { message: 'Πάρα πολλές κλήσεις η μία μέσα στην άλλη.', line };
    else throw err;
  }
  return res;
}

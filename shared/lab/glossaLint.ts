import type { Expr, Stmt, Unit } from './glossa';

/**
 * Mistakes that can be seen by reading a program, before running it: also the ones on a path that
 * today's values do not reach. Only what is certain; style is the teacher's.
 */
export interface GlossaWarning {
  line: number;
  kind: 'undeclared' | 'unused' | 'constant' | 'io' | 'stuck' | 'counter' | 'integer' | 'result';
  name: string;
}

const BUILT_IN = new Set(['Α_Μ', 'Α_Τ', 'Τ_Ρ', 'Ε', 'ΛΟΓ', 'ΗΜ', 'ΣΥΝ', 'ΕΦ']);

export function lintGlossa(units: Unit[]): GlossaWarning[] {
  const out: GlossaWarning[] = [];
  const seen = new Set<string>();
  const say = (line: number, kind: GlossaWarning['kind'], name: string) => {
    const key = `${kind}:${name}:${kind === 'undeclared' ? '' : line}`;
    if (!seen.has(key)) out.push({ line, kind, name });
    seen.add(key);
  };
  const functions = new Set(units.filter((u) => u.kind === 'function').map((u) => u.name));

  for (const u of units) {
    seen.clear();
    const consts = new Set(u.consts.map((x) => x.name));
    const used = new Set<string>();
    const written = new Set<string>();

    const names = (e: Expr, into: Set<string>): void => {
      if (e.k === 'var') { into.add(e.name); e.index.forEach((x) => names(x, into)); }
      else if (e.k === 'call') { into.add(`${e.name}()`); e.args.forEach((x) => names(x, into)); }
      else if (e.k === 'un') names(e.a, into);
      else if (e.k === 'bin') { names(e.a, into); names(e.b, into); }
    };
    const look = (e: Expr, line: number): void => {
      if (e.k === 'var') {
        used.add(e.name);
        // «Αλγόριθμος» declares nothing.
        if (u.vars && !u.vars.has(e.name) && !consts.has(e.name) && !(u.kind === 'function' && e.name === u.name)) say(e.line || line, 'undeclared', e.name);
        e.index.forEach((x) => look(x, line));
      } else if (e.k === 'call') {
        if (!BUILT_IN.has(e.name) && !functions.has(e.name)) say(e.line || line, 'undeclared', e.name);
        e.args.forEach((x) => look(x, line));
      } else if (e.k === 'un') look(e.a, line);
      else if (e.k === 'bin') { look(e.a, line); look(e.b, line); }
    };
    const put = (e: Extract<Expr, { k: 'var' }>, line: number) => {
      look(e, line);
      written.add(e.name);
      if (consts.has(e.name)) say(line, 'constant', e.name);
    };
    /** Everything a block can change. */
    const changes = (body: Stmt[], into = new Set<string>()): Set<string> => {
      for (const s of body) {
        if (s.k === 'set') into.add(s.to.name);
        else if (s.k === 'read') s.to.forEach((t) => into.add(t.name));
        else if (s.k === 'for') { into.add(s.v); changes(s.body, into); }
        else if (s.k === 'while' || s.k === 'until') changes(s.body, into);
        else if (s.k === 'if' || s.k === 'select') s.arms.forEach((a) => changes(a.body, into));
        else if (s.k === 'call') s.args.forEach((a) => names(a, into));
      }
      return into;
    };
    const loop = (c: Expr, body: Stmt[], line: number) => {
      const inside = new Set<string>();
      names(c, inside);
      const moved = changes(body);
      if (inside.size && ![...inside].some((n) => moved.has(n) || n.endsWith('()'))) say(line, 'stuck', [...inside][0]);
    };
    const walk = (body: Stmt[], counters: string[]): void => {
      for (const s of body) {
        switch (s.k) {
          case 'set': {
            look(s.e, s.line);
            put(s.to, s.line);
            if (counters.includes(s.to.name) && !s.to.index.length) say(s.line, 'counter', s.to.name);
            const type = u.vars?.get(s.to.name)?.type ?? (u.kind === 'function' && s.to.name === u.name ? u.type : undefined);
            if (type === 'ΑΚΕΡΑΙΑ' && s.e.k === 'bin' && s.e.op === '/') say(s.line, 'integer', s.to.name);
            break;
          }
          case 'read':
            if (u.kind === 'function') say(s.line, 'io', 'ΔΙΑΒΑΣΕ');
            s.to.forEach((t) => put(t, s.line));
            break;
          case 'write':
            if (u.kind === 'function') say(s.line, 'io', 'ΓΡΑΨΕ');
            s.e.forEach((e) => look(e, s.line));
            break;
          case 'if': s.arms.forEach((a) => { if (a.c) look(a.c, s.line); walk(a.body, counters); }); break;
          case 'select':
            look(s.e, s.line);
            s.arms.forEach((a) => { a.tests?.forEach((t) => { look(t.a, s.line); if (t.b) look(t.b, s.line); }); walk(a.body, counters); });
            break;
          case 'while': look(s.c, s.line); loop(s.c, s.body, s.line); walk(s.body, counters); break;
          case 'until': look(s.c, s.end); loop(s.c, s.body, s.end); walk(s.body, counters); break;
          case 'for':
            put({ k: 'var', name: s.v, index: [], line: s.line }, s.line);
            look(s.from, s.line);
            look(s.to, s.line);
            if (s.by) look(s.by, s.line);
            walk(s.body, [...counters, s.v]);
            break;
          case 'call': s.args.forEach((a) => look(a, s.line)); break;
        }
      }
    };
    walk(u.body, []);
    for (const [name, d] of u.vars ?? []) if (!used.has(name) && !u.params.includes(name)) say(d.line, 'unused', name);
    if (u.kind === 'function' && !written.has(u.name)) say(u.line, 'result', u.label);
  }
  return out.sort((a, b) => a.line - b.line).slice(0, 8);
}

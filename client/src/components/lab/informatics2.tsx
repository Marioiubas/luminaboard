import React, { useMemo } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { readNumbers, searchTree, toBase, treePath, truthTable, walkTree, type TreeNode, type Walk } from '@shared/lab/models2';
import { getLang, t as tr } from '../../i18n';
import { useAnswer, C, Choice, LabButton, LabFrame, Read, Slider, Stage, TextField, ft, num, sub, useLab, type LabProps } from './kit';

const W = 640;
const el = getLang() === 'el';
const AND = el ? 'ΚΑΙ' : 'AND', OR = el ? 'Ή' : 'OR', NOT = el ? 'ΟΧΙ' : 'NOT';
const YES = el ? 'ΑΛΗΘΗΣ' : 'TRUE', NO = el ? 'ΨΕΥΔΗΣ' : 'FALSE';

/* ---------- Logic ---------- */

const table = (text: string) => {
  try {
    return truthTable(text);
  } catch {
    return null;
  }
};

export const LogicLab: React.FC<LabProps> = (props) => {
  const { v, set, locked } = useLab(props, { a: el ? 'ΟΧΙ (Α ΚΑΙ Β)' : 'NOT (A AND B)', b: el ? 'ΟΧΙ Α Ή ΟΧΙ Β' : 'NOT A OR NOT B', row: 1 });
  const one = useMemo(() => table(v.a), [v.a]);
  const two = useMemo(() => (v.b.trim() ? table(v.b) : null), [v.b]);
  const comparable = one && two && one.names.join() === two.names.join();
  const same = comparable && one.rows.every((r, i) => r.out === two.rows[i].out);
  const names = one?.names ?? [];
  const row = Math.min((one?.rows.length ?? 1) - 1, v.row);
  const cols = [...names, v.a.trim().slice(0, 26), ...(comparable ? [v.b.trim().slice(0, 26)] : [])];
  const wide = (W - 20 - names.length * 64) / (cols.length - names.length);
  const X = (i: number) => 10 + (i < names.length ? i * 64 + 32 : names.length * 64 + (i - names.length + 0.5) * wide);
  const h = one ? Math.min(40, 330 / one.rows.length) : 40;
  const flip = (i: number) => set({ row: row ^ (1 << (names.length - 1 - i)) });
  const answer = useAnswer();
  const how = tr('I can’t read this. Use up to four letters with {and}, {or}, {not} and brackets.', { and: AND, or: OR, not: NOT });
  const cell = (on: boolean) => ({ fill: on ? C.green : C.rose });
  return (
    <LabFrame
      locked={locked}
      stage={
        <Stage w={W} h={400} label={tr('Truth table')}>
          {cols.map((c, i) => <text key={i} x={X(i)} y={28} {...ft(i < names.length ? 17 : 13)} fontWeight={700} fill={i < names.length ? C.ink : i === names.length ? C.indigo : C.amber} textAnchor="middle">{c}</text>)}
          <line x1={8} x2={W - 8} y1={42} y2={42} stroke={C.soft} strokeWidth={2} />
          {one?.rows.map((r, i) => {
            const differs = !answer('') && comparable && r.out !== two.rows[i].out;
            const values = [...r.in, r.out, ...(comparable ? [two.rows[i].out] : [])];
            return (
              <g key={i} onClick={() => !locked && set({ row: i })} className={locked ? undefined : 'cursor-pointer'}>
                <rect x={8} y={46 + i * h} width={W - 16} height={h - 3} rx={6} fill={differs ? '#fee2e2' : i === row ? '#e0e7ff' : 'transparent'} />
                {values.map((b, k) => <text key={k} x={X(k)} y={46 + (i + 0.5) * h - 1} {...ft(h > 26 ? 14 : 12)} fontWeight={k >= names.length ? 700 : 500} {...(k >= names.length && answer('') ? { fill: C.soft } : cell(b))} textAnchor="middle" dominantBaseline="central">{k < names.length ? (b ? (el ? 'Α' : 'T') : el ? 'Ψ' : 'F') : answer(b ? YES : NO)}</text>)}
              </g>
            );
          })}
          {!one && <text x={W / 2} y={190} {...ft(14)} fill={C.soft} textAnchor="middle">{tr('Write a condition on the side.')}</text>}
        </Stage>
      }
      controls={
        <>
          <TextField mono label={tr('Condition')} value={v.a} ok={Boolean(one)} error={how} onChange={(a) => set({ a })} />
          <TextField mono label={tr('Compare it with (or leave it empty)')} value={v.b} ok={!v.b.trim() || Boolean(two)} error={how} onChange={(b) => set({ b })} />
          {one && (
            <div className="flex flex-wrap gap-1.5">
              {names.map((n, i) => <LabButton key={n} onClick={() => flip(i)}>{n} = {one.rows[row].in[i] ? YES : NO}</LabButton>)}
            </div>
          )}
        </>
      }
      readouts={
        one && (
          <>
            <Read k={tr('For the chosen row')} tone="indigo">{one.rows[row].out ? YES : NO}</Read>
            <Read k={tr('Rows where it is true')}>{tr('{a} of {b}', { a: one.rows.filter((r) => r.out).length, b: one.rows.length })}</Read>
            {v.b.trim() && two && <Read k={tr('Equivalent?')} tone={same ? 'green' : 'rose'}>{same ? tr('yes') : tr('no')}</Read>}
          </>
        )
      }
      note={
        two && one && !comparable
          ? tr('To compare them, both must use the same letters.')
          : same
            ? tr('The two conditions give the same result in every row: one can replace the other in a program.')
            : tr('Order: first {not}, then {and}, last {or}. Brackets go before everything.', { not: NOT, and: AND, or: OR })
      }
    />
  );
};

/* ---------- Number systems ---------- */

export const BinaryLab: React.FC<LabProps> = (props) => {
  const { v, set, locked } = useLab(props, { n: 77, base: '2' });
  const base = [2, 8, 16].includes(Number(v.base)) ? Number(v.base) : 2;
  const r = toBase(v.n, base);
  const bits = Array.from({ length: 8 }, (_, i) => (v.n >> (7 - i)) & 1);
  const step = 74;
  const digit = (n: number) => '0123456789ABCDEF'[n];
  const lines = r.steps.length;
  return (
    <LabFrame
      locked={locked}
      stage={
        <Stage w={W} h={410} label={tr('Eight switches and the divisions that give the digits')}>
          {bits.map((b, i) => (
            <g key={i} role={locked ? undefined : 'button'} tabIndex={locked ? undefined : 0} aria-label={tr('Bit of value {n}', { n: 2 ** (7 - i) })} aria-pressed={Boolean(b)} transform={`translate(${26 + i * step} 40)`} onClick={() => !locked && set({ n: v.n ^ (1 << (7 - i)) })} onKeyDown={(e) => !locked && (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), set({ n: v.n ^ (1 << (7 - i)) }))} className={locked ? undefined : 'cursor-pointer focus:outline-none focus-visible:[filter:drop-shadow(0_0_3px_#4f46e5)]'}>
              <rect width={64} height={74} rx={10} fill={b ? C.indigo : '#f1f5f9'} stroke={b ? C.indigo : C.line} strokeWidth={2} />
              <text x={32} y={39} {...ft(34)} fontWeight={800} fill={b ? '#fff' : C.soft} textAnchor="middle" dominantBaseline="central">{b}</text>
              <text x={32} y={-10} {...ft(13)} fontWeight={600} fill={C.soft} textAnchor="middle">{2 ** (7 - i)}</text>
            </g>
          ))}
          <text x={W / 2} y={144} {...ft(16)} fontWeight={700} fill={C.ink} textAnchor="middle">{bits.map((b, i) => (b ? 2 ** (7 - i) : 0)).filter(Boolean).join(' + ') || '0'} = {v.n}</text>
          <g transform="translate(60 184)">
            {r.steps.map((s, i) => {
              const y = i * Math.min(27, 210 / lines);
              return (
                <g key={i} transform={`translate(0 ${y})`}>
                  <text {...ft(15)} fill={C.ink}>{s.from} : {base} = <tspan fontWeight={700}>{s.quotient}</tspan></text>
                  <text x={190} {...ft(15)} fill={C.ink}>{tr('remainder')} <tspan fontWeight={800} fill={C.rose}>{digit(s.rest)}</tspan>{s.rest > 9 ? ` (${s.rest})` : ''}</text>
                </g>
              );
            })}
            {lines > 1 && <path d={`M345 ${(lines - 1) * Math.min(27, 210 / lines)}V4M337 14L345 2L353 14`} fill="none" stroke={C.rose} strokeWidth={3} strokeLinecap="round" />}
            {lines > 1 && <text x={362} y={((lines - 1) * Math.min(27, 210 / lines)) / 2 + 5} {...ft(13)} fill={C.rose}>{tr('read upwards').split(' ').reduce<string[]>((l, w) => (l.length && (l[l.length - 1] + w).length < 13 ? [...l.slice(0, -1), `${l[l.length - 1]} ${w}`] : [...l, w]), []).map((l, i) => <tspan key={i} x={362} dy={i ? 22 : 0}>{l}</tspan>)}</text>}
          </g>
        </Stage>
      }
      controls={
        <>
          <Slider label={tr('Decimal number')} value={v.n} min={0} max={255} onChange={(n) => set({ n })} />
          <Choice label={tr('Write it in base')} value={String(base)} options={[{ id: '2', label: '2' }, { id: '8', label: '8' }, { id: '16', label: '16' }]} onChange={(b) => set({ base: b })} />
          <LabButton className="w-full" onClick={() => set({ n: Math.floor(Math.random() * 256) })}>{tr('A number at random')}</LabButton>
        </>
      }
      readouts={
        <>
          <Read k={tr('Binary')} tone="indigo">{toBase(v.n, 2).digits}{sub('2')}</Read>
          <Read k={tr('Octal')}>{toBase(v.n, 8).digits}{sub('8')}</Read>
          <Read k={tr('Hexadecimal')}>{toBase(v.n, 16).digits}{sub('16')}</Read>
          <Read k={tr('Character with this code')}>{v.n > 32 && v.n < 127 ? String.fromCharCode(v.n) : '—'}</Read>
        </>
      }
      note={tr('Tap the switches. Each place is worth twice the one to its right, so eight of them (one byte) reach 255.')}
    />
  );
};

/* ---------- Search tree ---------- */

export const TreeLab: React.FC<LabProps> = (props) => {
  const { v, set, locked } = useLab(props, { keys: '50 30 70 20 40 60 80 35', walk: 'none', step: 0, find: 35 });
  const keys = useMemo(() => readNumbers(v.keys, 16).map(Math.round), [v.keys]);
  const t = useMemo(() => searchTree(keys), [keys]);
  const finding = v.walk === 'find';
  const order = finding ? treePath(t.root, v.find) : v.walk === 'none' ? [] : walkTree(t.root, v.walk as Walk);
  const at = Math.min(v.step, order.length);
  const done = new Set(order.slice(0, at));
  const now = at ? order[at - 1] : undefined;
  const found = finding && at === order.length && now === v.find;
  const X = (n: TreeNode) => 34 + ((n.x + 0.5) / Math.max(1, t.size)) * (W - 68);
  const gap = Math.min(66, 290 / Math.max(1, t.height - 1 || 1));
  const Y = (n: TreeNode) => 34 + n.depth * gap;
  const nodes: TreeNode[] = [];
  const walk = (n?: TreeNode) => {
    if (!n) return;
    nodes.push(n);
    walk(n.left);
    walk(n.right);
  };
  walk(t.root);
  const R = Math.min(20, (W - 68) / Math.max(1, t.size) / 1.7);
  const change = (patch: Partial<typeof v>) => set({ ...patch, step: 0 });
  const fresh = () => {
    const pool = new Set<number>();
    while (pool.size < 9) pool.add(1 + Math.floor(Math.random() * 99));
    change({ keys: [...pool].join(' ') });
  };
  return (
    <LabFrame
      locked={locked}
      stage={
        <Stage w={W} h={400} label={tr('Binary search tree')}>
          {nodes.flatMap((n) => [n.left, n.right].filter((k): k is TreeNode => Boolean(k)).map((k) => <line key={`${n.key}-${k.key}`} x1={X(n)} y1={Y(n)} x2={X(k)} y2={Y(k)} stroke={done.has(n.key) && done.has(k.key) && finding ? C.indigo : C.line} strokeWidth={3} />))}
          {nodes.map((n) => {
            const on = n.key === now, been = done.has(n.key);
            return (
              <g key={n.key}>
                <circle cx={X(n)} cy={Y(n)} r={R} fill={on ? (found ? C.green : C.indigo) : been ? '#c7d2fe' : '#fff'} stroke={been ? C.indigo : C.soft} strokeWidth={2.5} />
                <text x={X(n)} y={Y(n) + 1} fontSize={Math.min(16, R * 0.95)} fontWeight={700} fill={on ? '#fff' : C.ink} textAnchor="middle" dominantBaseline="central">{n.key}</text>
              </g>
            );
          })}
          <text x={W / 2} y={388} {...ft(15)} fontWeight={700} fill={C.indigo} textAnchor="middle">{order.slice(0, at).join(finding ? ' → ' : ', ')}</text>
        </Stage>
      }
      controls={
        <>
          <TextField mono label={tr('Numbers, in the order they arrive')} value={v.keys} max={90} ok={keys.length > 0} error={tr('Write some numbers with spaces between them.')} onChange={(k) => change({ keys: k })} />
          <LabButton className="w-full" onClick={fresh}>{tr('Other numbers')}</LabButton>
          <Choice label={tr('What to do')} value={v.walk as Walk | 'find' | 'none'} options={[{ id: 'none', label: tr('Only the tree') }, { id: 'find', label: tr('Search') }, { id: 'in', label: tr('In-order') }, { id: 'pre', label: tr('Pre-order') }, { id: 'post', label: tr('Post-order') }]} onChange={(w) => change({ walk: w })} />
          {finding && <Slider label={tr('Number to find')} value={v.find} min={1} max={99} onChange={(find) => change({ find })} />}
          {v.walk !== 'none' && (
            <div className="flex gap-1.5">
              <LabButton aria-label={tr('Step back')} disabled={at === 0} onClick={() => set({ step: at - 1 })}><ChevronLeft className="h-4 w-4" /></LabButton>
              <LabButton primary className="flex-1" disabled={at >= order.length} onClick={() => set({ step: at + 1 })}>{tr('Next step')}<ChevronRight className="h-4 w-4" /></LabButton>
            </div>
          )}
        </>
      }
      readouts={
        <>
          <Read k={tr('Nodes')}>{num(t.size)}</Read>
          <Read k={tr('Levels')} tone="indigo">{num(t.height)}</Read>
          <Read k={tr('Least levels possible')}>{num(t.size ? Math.ceil(Math.log2(t.size + 1)) : 0)}</Read>
          {finding && <Read k={tr('Comparisons')}>{num(at)}</Read>}
        </>
      }
      note={
        finding && at === order.length && at > 0
          ? found ? tr('Found after {n} comparisons.', { n: at }) : tr('It is not in the tree: the search ended at an empty place after {n} comparisons.', { n: at })
          : v.walk === 'in'
            ? tr('In-order gives the numbers sorted: first the left, then the node, then the right.')
            : t.size > 3 && t.height === t.size
              ? tr('The numbers came almost sorted and the tree became a chain: searching it is as slow as a list.')
              : tr('Smaller numbers go left, larger ones right. The shape depends on the order they arrive in.')
      }
    />
  );
};

import type { DiagramPrim } from './types';
import { BLUE, SLATE, line, say, type Lang } from './exactKit';

/** A linked list or a binary search tree of values that were said: the app puts each one in its place. */
export interface NodesSpec {
  type: 'nodes';
  title?: string;
  kind: 'list' | 'searchtree';
  /** The list from its head on; for the tree, in the order they were put in. */
  data: string[];
  /** Each node of the list also points to the one before it. */
  double?: boolean;
  /** The values shown in another colour. */
  mark?: string[];
}
export const MOST_NODES = { list: 8, searchtree: 15 } as const;
const DEEPEST = 7;
const INK = '#0f172a';

const isNumber = (s: string) => /^-?\d+(?:\.\d+)?$/.test(s);
const order = (data: string[]) => (data.every(isNumber) ? (a: string, b: string) => Number(a) - Number(b) : (a: string, b: string) => a.localeCompare(b, 'el'));

export interface TreeNode { value: string; left?: TreeNode; right?: TreeNode; depth: number }
/** Smaller to the left, larger to the right, one value after the other. Equal ones are there already. */
export function treeOf(data: string[]): TreeNode | null {
  const by = order(data);
  let root: TreeNode | null = null;
  for (const value of data) {
    if (!root) { root = { value, depth: 0 }; continue; }
    for (let at: TreeNode = root; ;) {
      const c = by(value, at.value);
      if (!c) break;
      const side: 'left' | 'right' = c < 0 ? 'left' : 'right', next: TreeNode | undefined = at[side];
      if (!next) { at[side] = { value, depth: at.depth + 1 }; break; }
      at = next;
    }
  }
  return root;
}
export const inOrder = (n: TreeNode | null | undefined): TreeNode[] => (n ? [...inOrder(n.left), n, ...inOrder(n.right)] : []);

/** Without this value. Where it had two children, the next larger one takes its place. */
export function without(data: string[], value: string): string[] {
  const at = inOrder(treeOf(data)), i = at.findIndex((n) => n.value === value), node = at[i];
  if (!node?.left || !node.right) return data.filter((v) => v !== value);
  const next = at[i + 1].value;
  return data.filter((v) => v !== next).map((v) => (v === value ? next : v));
}

export function sanitizeNodes(o: Record<string, unknown>, title?: string): NodesSpec | null {
  if (o.kind !== 'list' && o.kind !== 'searchtree') return null;
  let data = (Array.isArray(o.data) ? o.data : []).filter((x): x is string | number => typeof x === 'string' || (typeof x === 'number' && Number.isFinite(x))).map((x) => String(x).trim().slice(0, 12)).filter(Boolean);
  if (o.kind === 'searchtree') data = data.filter((v, i) => data.findIndex((w) => !order(data)(v, w)) === i);
  if (!data.length || data.length > MOST_NODES[o.kind]) return null;
  if (o.kind === 'searchtree' && inOrder(treeOf(data)).some((n) => n.depth >= DEEPEST)) return null;
  const kept = data, mark = [...new Set((Array.isArray(o.mark) ? o.mark : []).filter((v): v is string => typeof v === 'string' && kept.includes(v)))];
  return { type: 'nodes', ...(title ? { title } : {}), kind: o.kind, data, ...(o.kind === 'list' && o.double === true ? { double: true } : {}), ...(mark.length ? { mark } : {}) };
}
export const nodesTitle = (s: NodesSpec, lang: Lang): string => (s.kind === 'searchtree' ? (lang === 'el' ? 'Δυαδικό δένδρο αναζήτησης' : 'Binary search tree')
  : s.double ? (lang === 'el' ? 'Διπλά συνδεδεμένη λίστα' : 'Doubly linked list') : lang === 'el' ? 'Απλά συνδεδεμένη λίστα' : 'Singly linked list');
export function describeNodes(s: NodesSpec): string {
  if (s.kind === 'list') return `head → ${s.data.join(s.double ? ' ⇄ ' : ' → ')}; the last pointer points nowhere`;
  const all = inOrder(treeOf(s.data)), leaves = all.filter((n) => !n.left && !n.right);
  return `root ${s.data[0]}; ${all.filter((n) => n.left || n.right).map((n) => `${n.value}: left ${n.left?.value ?? '–'}, right ${n.right?.value ?? '–'}`).join('; ')}; leaves ${leaves.map((n) => n.value).join(', ')}; in order ${all.map((n) => n.value).join(', ')}`;
}

export function layoutNodes(s: NodesSpec, lang: Lang): DiagramPrim[] {
  return s.kind === 'list' ? list(s, lang) : tree(s, lang);
}

const H = 62, DOT = 42, GAP = 58;
function list(s: NodesSpec, lang: Lang): DiagramPrim[] {
  const d: DiagramPrim[] = [], wide = Math.max(70, ...s.data.map((v) => v.length * 15 + 26)), before = s.double ? DOT : 0, one = before + wide + DOT;
  const box = (x: number, w: number, fill: string) => d.push({ t: 'rect', x, y: -H / 2, w, h: H, fill, c: BLUE, sw: 2.2, o: 1 });
  d.push(say(-GAP - 8, 0, lang === 'el' ? 'Κεφαλή' : 'Head', { size: 22, c: INK, align: 'right', bold: true }), line(-GAP, 0, -3, 0, { w: 3, c: SLATE, arrow: 'end' }));
  s.data.forEach((value, i) => {
    const x = i * (one + GAP), last = i === s.data.length - 1, up = s.double ? -12 : 0, out = x + one - DOT / 2;
    if (s.double) {
      box(x, DOT, '#f1f5f9');
      // Nothing before the first one.
      if (!i) d.push(line(x + 5, H / 2 - 5, x + DOT - 5, 5 - H / 2, { w: 2.5, c: SLATE }));
      else d.push({ t: 'dot', x: x + DOT / 2, y: 12, r: 4.5, c: SLATE }, line(x + DOT / 2, 12, x - GAP + 3, 12, { w: 3, c: SLATE, arrow: 'end' }));
    }
    box(x + before, wide, s.mark?.includes(value) ? '#fca5a5' : '#dbeafe');
    box(x + before + wide, DOT, '#f1f5f9');
    d.push(say(x + before + wide / 2, 0, value, { size: 25, c: INK, bold: true }));
    if (last) d.push(line(out - DOT / 2 + 5, H / 2 - 5, out + DOT / 2 - 5, 5 - H / 2, { w: 2.5, c: SLATE }));
    else d.push({ t: 'dot', x: out, y: up, r: 4.5, c: SLATE }, line(out, up, x + one + GAP - 3, up, { w: 3, c: SLATE, arrow: 'end' }));
  });
  return d;
}

function tree(s: NodesSpec, lang: Lang): DiagramPrim[] {
  const d: DiagramPrim[] = [], root = treeOf(s.data), all = inOrder(root), r = Math.max(30, ...all.map((n) => n.value.length * 7 + 9)), step = Math.max(r * 1.55, 52), down = Math.max(92, r * 2.5);
  const at = new Map(all.map((n, i) => [n, { x: i * step, y: n.depth * down }]));
  for (const n of all) for (const child of [n.left, n.right]) if (child) {
    const a = at.get(n)!, b = at.get(child)!, far = Math.hypot(b.x - a.x, b.y - a.y), u = (b.x - a.x) / far, v = (b.y - a.y) / far;
    d.push(line(a.x + u * r, a.y + v * r, b.x - u * r, b.y - v * r, { w: 2.6, c: SLATE }));
  }
  for (const n of all) {
    const { x, y } = at.get(n)!;
    d.push({ t: 'ellipse', cx: x, cy: y, rx: r, ry: r, fill: s.mark?.includes(n.value) ? '#fca5a5' : n === root ? '#fde68a' : '#dbeafe', c: n === root ? '#b45309' : BLUE, sw: 2.4, o: 1 }, say(x, y, n.value, { size: 24, c: INK, bold: true }));
  }
  const top = at.get(root!)!;
  d.push(say(top.x, top.y - r - 18, lang === 'el' ? 'ρίζα' : 'root', { size: 20, c: '#b45309' }));
  return d;
}

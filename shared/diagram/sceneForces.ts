import { foldForMatch } from '../commonFormulas';
import { PANEL_H, PANEL_W, SIZE, type ScenePanel, type ScenePart, type SceneKind, type SceneSpec } from './scene';

/**
 * The AI places the parts of a picture, and now and then an arrow comes out against the physics: weights
 * pointing up, friction pointing the way the body moves, someone «pulling» a sledge from behind. What a
 * force is called says which way it goes, so these are put right here. Everything else stays as it was.
 */
export function rightForces(spec: SceneSpec, request: string): SceneSpec {
  return { ...spec, panels: spec.panels.map((panel) => rightPanel(panel, fold([request, spec.title, panel.title].filter(Boolean).join(' . ')))) };
}

const fold = (s: string) => foldForMatch(s).replace(/ς/g, 'σ');

type Arrow = ScenePart & { x2: number; y2: number };
const BODIES: SceneKind[] = ['box', 'circle', 'cart', 'weight', 'ice', 'book', 'coin', 'magnet', 'computer', 'person', 'house', 'gear'];
const isArrow = (p: ScenePart): p is Arrow => p.kind === 'arrow' && p.x2 !== undefined && p.y2 !== undefined && p.bendX === undefined;
const sizeOf = (p: ScenePart): [number, number] => {
  const [w, h] = SIZE[p.kind] ?? [14, 14];
  return [p.w ?? (p.h ? (p.h * w) / h : w), p.h ?? (p.w ? (p.w * h) / w : h)];
};
/** How far a point is from the edge of a part; 0 on it or inside. */
const gap = (p: ScenePart, x: number, y: number) => {
  const [w, h] = sizeOf(p);
  return Math.hypot(Math.max(0, Math.abs(x - p.x) - w / 2), Math.max(0, Math.abs(y - p.y) - h / 2));
};
const nearest = (parts: ScenePart[], x: number, y: number, within = 8) => parts.map((p) => ({ p, d: gap(p, x, y) })).filter((o) => o.d <= within).sort((a, b) => a.d - b.d)[0]?.p;

/** The symbol of an arrow without its dress: `$\vec{W}_{1}$` → «W_1». */
const symbol = (p: ScenePart) => (p.text ?? '').replace(/\\(?:vec|overrightarrow|mathrm|text|mathbf)/g, '').replace(/[\s${}\\]/g, '');
const named = (p: ScenePart, sign: RegExp, word: RegExp) => sign.test(symbol(p)) || word.test(fold((p.text ?? '').replace(/\$[^$]*\$/g, ' ')));

const WEIGHT = /weight|gravit|βαρ(?:οσ|ουσ|υτ|η(?!\p{L}))/u;
const NO_WEIGHT = /magnet|μαγν|(?<!\p{L})work|εργο|piston|εμβολ/u;
const LIFT = /buoy|upthrust|archimed|float|balloon|ανωσ|αρχιμηδ|επιπλε|αεροστατ/;
const FRICTION = /friction|τριβη|τριβεσ/;
/** Friction that carries the body along: a step, a driving wheel, a box on a lorry. */
const CARRIES = /walk|wheel|(?<!\p{L})car(?!\p{L})|lorry|truck|belt|περπατ|βαδι|τροχ|αυτοκινητ|φορτηγ|ιμαντ/u;
const PULL = /(?<!\p{L})(?:pull|drag|tow(?!\p{L}|ard)|tug)|τραβ|(?<!\p{L})(?:ελκ(?:ει|ουν|ω)|συρ(?:ει|ουν)|σερν)/u;
const PUSH = /(?<!\p{L})(?:push|shov)|σπρωχν|σπρωξ|(?<!\p{L})ωθ(?:ει|ουν|ησ)/u;

const flip = (a: Arrow) => ([a.x, a.y, a.x2, a.y2] = [a.x2, a.y2, a.x, a.y]);

/** A vertical force of a body, pointing `way` (1 down, -1 up) and starting at the edge it leaves from. */
function upright(a: Arrow, bodies: ScenePart[], way: 1 | -1) {
  if ((a.y2 - a.y) * way > 0 || Math.abs(a.y2 - a.y) < Math.abs(a.x2 - a.x)) return;
  const length = Math.abs(a.y2 - a.y);
  const body = nearest(bodies, a.x, a.y);
  if (!body) return void flip(a);
  const edge = body.y + (way * sizeOf(body)[1]) / 2;
  const end = Math.max(1, Math.min(PANEL_H - 1, edge + way * length));
  const room = Math.abs(end - edge) >= 8;
  Object.assign(a, { x: body.x, x2: body.x, y: room ? edge : end - way * Math.min(length, 14), y2: end });
}

function rightPanel(panel: ScenePanel, request: string): ScenePanel {
  const parts = panel.parts.map((p) => ({ ...p }));
  const said = `${request} . ${fold(panel.caption ?? '')}`;
  const all = `${said} . ${parts.map((p) => fold((p.text ?? '').replace(/\$[^$]*\$/g, ' '))).join(' . ')}`;
  const arrows = parts.filter(isArrow);
  const bodies = parts.filter((p) => BODIES.includes(p.kind));

  if (WEIGHT.test(all) && !NO_WEIGHT.test(all)) for (const a of arrows) if (named(a, /^(?:[WwBβ](?:_?.{1,5})?|m_?\w?g|F_?g|g)$/, /^(?:weight|gravity|βαροσ|βαρυτητα)/)) upright(a, bodies, 1);
  if (LIFT.test(all)) for (const a of arrows) if (named(a, /^(?:A|Α|F_?(?:b|B|A|Α|ά|α|άν|αν|άνωσης|buoy))$/, /^(?:buoyan|upthrust|ανωση|lift)/)) upright(a, bodies, -1);

  // In Greek $T$ is friction, also when no word says so, once another force does the pulling.
  const greekT = (a: Arrow) => /^[TΤ]$/.test(symbol(a)) && /\p{Script=Greek}{3}/u.test(all) && arrows.some((b) => b !== a && /^F/.test(symbol(b)));
  const friction = FRICTION.test(all) || arrows.some(greekT);
  const rubs = (a: Arrow) => friction && (greekT(a) || named(a, /^(?:f(?:_?.{1,4})?|F_?(?:f|fr|τρ|T|τ)|[TΤ](?:_?.{1,4})?)$/, /friction|τριβη/));
  const moves = (a: Arrow) => named(a, /^(?:v|u|υ|V)(?:_?.{1,3})?$/, /^(?:motion|movement|velocity|speed|κινηση|ταχυτητα|φορα)/);
  const force = (a: Arrow) => !rubs(a) && named(a, /^(?:F|P|T|Τ)(?:_?.{1,4})?$/, /^(?:force|push|pull|tension|δυναμη|ταση|ωθηση|ελξη)/);
  putInPlace(parts, arrows, said, { rubs, moves, force });

  if (friction && !CARRIES.test(all)) {
    const other = arrows.filter((a) => !rubs(a));
    for (const a of arrows.filter(rubs)) {
      const [dx, dy] = [a.x2 - a.x, a.y2 - a.y];
      const length = Math.hypot(dx, dy);
      const along = (b: Arrow) => ((b.x2 - b.x) * dx + (b.y2 - b.y) * dy) / (length * Math.hypot(b.x2 - b.x, b.y2 - b.y));
      const guide = other.find((b) => moves(b) && Math.abs(along(b)) > 0.8) ?? other.find((b) => force(b) && Math.abs(along(b)) > 0.8);
      if (!guide || along(guide) < 0) continue;
      const body = nearest(bodies.filter((p) => p.kind !== 'person'), a.x, a.y, 14) ?? nearest(bodies.filter((p) => p.kind !== 'person'), a.x2, a.y2, 14);
      if (!body) { flip(a); continue; }
      if (Math.abs(dy) > length * 0.2) {
        // On a slope: the same arrow on the other side of the body.
        const back = 2 * (((a.x - body.x) * dx + (a.y - body.y) * dy) / length ** 2);
        const from = [a.x - back * dx, a.y - back * dy];
        Object.assign(a, { x: from[0], y: from[1], x2: from[0] - dx, y2: from[1] - dy });
        continue;
      }
      // On the floor: from the foot of the body, short enough to stay clear of whoever stands behind it.
      const way = -Math.sign(dx);
      const [w, h] = sizeOf(body);
      const edge = body.x + (way * w) / 2;
      const free = Math.min(...parts.filter((p) => p.kind === 'person' && (p.x - edge) * way > 0).map((p) => Math.abs(p.x - edge) - 9), way > 0 ? PANEL_W - edge - 2 : edge - 2);
      const y = Math.min(PANEL_H - 2, body.y + h / 2 - 1);
      Object.assign(a, { x: edge, y, x2: edge + way * Math.max(6, Math.min(length, free)), y2: y });
    }
  }
  return { ...panel, parts };
}

/** Who pulls stands in front of the body, who pushes behind it; the force goes from the one that is behind to the one in front. */
function putInPlace(parts: ScenePart[], arrows: Arrow[], said: string, is: Record<'rubs' | 'moves' | 'force', (a: Arrow) => boolean>) {
  const pulls = PULL.test(said);
  if (pulls === PUSH.test(said)) return;
  const people = parts.filter((p) => p.kind === 'person');
  const bodies = parts.filter((p) => BODIES.includes(p.kind) && p.kind !== 'person');
  if (people.length !== 1 || bodies.length !== 1) return;
  const [person, body] = [people[0], bodies[0]];
  const side = Math.sign(body.x - person.x);
  if (Math.abs(body.x - person.x) < (sizeOf(body)[0] + sizeOf(person)[0]) / 2) return;
  const flat = (a: Arrow) => Math.abs(a.x2 - a.x) > Math.abs(a.y2 - a.y);
  const between = (a: Arrow) => (gap(person, a.x, a.y) < 8 && gap(body, a.x2, a.y2) < 6) || (gap(person, a.x2, a.y2) < 8 && gap(body, a.x, a.y) < 6);
  const acts = arrows.filter((a) => flat(a) && !is.rubs(a) && !is.moves(a) && (is.force(a) || between(a)));
  const guide = arrows.find((a) => flat(a) && is.moves(a)) ?? acts[0];
  if (!guide) return;
  const way = Math.sign(guide.x2 - guide.x);
  // How high each end of a force is, at the body and at the person, before anything moves.
  const heights = acts.map((a) => (gap(body, a.x, a.y) < gap(body, a.x2, a.y2) ? [a.y, a.y2] : [a.y2, a.y]));
  const swap = way !== (pulls ? -side : side);

  if (swap) {
    // They change places, each with what belongs to it.
    const [px, bx] = [person.x, body.x];
    const [pw, bw] = [sizeOf(person)[0], sizeOf(body)[0]];
    const [left, right] = side > 0 ? [px - pw / 2, bx + bw / 2] : [bx - bw / 2, px + pw / 2];
    const [toP, toB] = side > 0 ? [right - pw / 2 - px, left + bw / 2 - bx] : [left + pw / 2 - px, right - bw / 2 - bx];
    for (const p of parts) {
      if (p === person || p === body || acts.includes(p as Arrow)) continue;
      const span = p.x2 !== undefined ? Math.abs(p.x2 - p.x) : 0;
      const mid = [(p.x + (p.x2 ?? p.x)) / 2, (p.y + (p.y2 ?? p.y)) / 2] as const;
      const owner = p.x2 === undefined && p.kind !== 'text' ? undefined : span > 45 ? undefined : gap(person, ...mid) < Math.min(16, gap(body, ...mid)) ? person : gap(body, ...mid) < 16 ? body : undefined;
      if (!owner) continue;
      const by = owner === person ? toP : toB;
      const least = -Math.min(p.x, p.x2 ?? p.x) + 1, most = PANEL_W - 1 - Math.max(p.x, p.x2 ?? p.x);
      const step = Math.max(least, Math.min(most, by));
      p.x += step;
      if (p.x2 !== undefined) p.x2 += step;
    }
    person.x = px + toP;
    body.x = bx + toB;
  }
  // The force itself: from the one that is behind to the one in front.
  const [from, to] = pulls ? [body, person] : [person, body];
  const dir = Math.sign(to.x - from.x);
  acts.forEach((a, i) => {
    if (!swap && !between(a) && Math.sign(a.x2 - a.x) === dir && gap(body, a.x, a.y) < 6) return;
    // It takes hold of the body itself, not of the air above it.
    const [near, atPerson] = heights[i];
    const atBody = Math.max(body.y - sizeOf(body)[1] * 0.4, Math.min(body.y + sizeOf(body)[1] * 0.4, near));
    const start = from.x + dir * (sizeOf(from)[0] / 2 + (from === person ? 2 : 0));
    const end = to.x - dir * (sizeOf(to)[0] / 2 + (to === person ? 2 : 0));
    if ((end - start) * dir < 6) return;
    Object.assign(a, { x: start, x2: end, y: pulls ? atBody : atPerson, y2: pulls ? atPerson : atBody });
  });
}

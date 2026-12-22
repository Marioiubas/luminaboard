/**
 * Runs the Lumina stress set (tests/benchmarks/stressIntents.ts) against a running server, the way
 * a teacher's screen does: a real classroom, the real AI, one spoken command after another.
 *
 *   node --import tsx scripts/stress-lumina.ts --url http://localhost:3001 [--rooms 6] [--group class]
 *        [--only "words"] [--out results.json]
 *
 * Every case that the instant rules don't answer is one AI call on that server, so run it against
 * your own server only. The classrooms it makes are deleted at the end.
 */
import fs from 'node:fs';
import WebSocket from 'ws';
import { STRESS, judgeStress, stressElements, type StressCase } from '../tests/benchmarks/stressIntents';

const arg = (name: string, fallback = '') => {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 ? process.argv[i + 1] || fallback : fallback;
};
const BASE = arg('url', 'http://localhost:3001').replace(/\/$/, '');
const ROOMS = Number(arg('rooms', '6'));
const OUT = arg('out');
/** The page's address, for servers that only take requests from their own site. */
const ORIGIN = arg('origin', BASE);
let cookie = '';
const headers = (more: Record<string, string> = {}) => ({ 'Content-Type': 'application/json', origin: ORIGIN, ...(cookie ? { cookie } : {}), ...more });

/** Servers that ask for sign-in get a throwaway account, removed at the end with all it made. */
async function signUp(): Promise<string | null> {
  const me = (await (await fetch(`${BASE}/api/auth/me`)).json()) as { requireAuth?: boolean };
  if (!me.requireAuth) return null;
  const tag = Math.random().toString(36).slice(2, 10);
  const email = `stress-${tag}@example.com`;
  const res = await fetch(`${BASE}/api/auth/register`, {
    method: 'POST',
    headers: headers(),
    body: JSON.stringify({ email, name: 'Stress test', password: `Pw-${tag}-${Date.now()}` }),
  });
  if (!res.ok) throw new Error(`sign up: HTTP ${res.status} ${await res.text()}`);
  cookie = (res.headers.getSetCookie?.() || []).map((c) => c.split(';')[0]).join('; ');
  return email;
}

/** The server takes 30 commands a minute from one classroom. */
const GAP_MS = 2150;

type Step = { kind: string } & Record<string, unknown>;
interface Row {
  say: string;
  group: string;
  ok: boolean;
  why?: string;
  source?: string;
  ms: number;
  steps: Step[];
  looked?: string[];
}

async function openRoom(i: number, lang: 'el' | 'en', scene: boolean) {
  const made = await fetch(`${BASE}/api/rooms`, {
    method: 'POST',
    headers: headers({ 'X-Lumina-Lang': lang }),
    body: JSON.stringify({ title: `Stress test ${i + 1}`, subject: lang === 'el' ? 'Φυσική' : 'Physics', language: lang }),
  });
  if (!made.ok) throw new Error(`create room: HTTP ${made.status}`);
  const { room, teacherToken } = (await made.json()) as { room: { code: string; currentPageId: string }; teacherToken: string };
  const waiting = new Map<string, (r: { steps: Step[]; source?: string; looked?: string[] }) => void>();
  const join = (role: 'teacher' | 'student', name: string) =>
    new Promise<WebSocket>((resolve, reject) => {
      const ws = new WebSocket(BASE.replace(/^http/, 'ws') + '/ws', { headers: { origin: ORIGIN, ...(cookie ? { cookie } : {}) } });
      ws.on('open', () =>
        ws.send(JSON.stringify({ type: 'room:join', roomCode: room.code, role, name, lang, clientId: `stress-${i}-${name}`, ...(role === 'teacher' ? { teacherToken } : {}) }))
      );
      ws.on('error', reject);
      ws.on('message', (raw) => {
        const m = JSON.parse(raw.toString());
        if (m.type === 'room:state') resolve(ws);
        if (m.type === 'live:command_result' && m.result && waiting.has(m.result.id)) {
          const done = waiting.get(m.result.id)!;
          waiting.delete(m.result.id);
          done({ steps: m.result.steps || [m.result.action], source: m.result.source, looked: m.result.looked });
        }
      });
    });
  const teacher = await join('teacher', 'Teacher');
  const students = await Promise.all((lang === 'el' ? ['Μαρία Ιωάννου', 'Νίκος Παππάς', 'Ελένη Δήμου', 'Γιώργος Νικολάου'] : ['Maria Jones', 'Nick Brown', 'Helen Smith', 'George Hill']).map((n) => join('student', n)));
  const titles = lang === 'el' ? ['Ενέργεια', 'Ορμή', 'Κρούσεις'] : ['Energy', 'Momentum', 'Collisions'];
  teacher.send(JSON.stringify({ type: 'room:set_language', language: lang }));
  teacher.send(JSON.stringify({ type: 'board:page_rename', pageId: room.currentPageId, title: titles[0] }));
  for (const t of titles.slice(1)) {
    teacher.send(JSON.stringify({ type: 'board:page_add', title: t }));
    await new Promise((r) => setTimeout(r, 150));
  }
  teacher.send(JSON.stringify({ type: 'board:page_switch', pageId: room.currentPageId }));
  for (const el of stressElements(lang)) teacher.send(JSON.stringify({ type: 'board:element_add', pageId: room.currentPageId, element: el }));
  if (scene) {
    teacher.send(JSON.stringify({ type: 'timer:set', label: '', durationSeconds: 600, autoStart: true }));
    teacher.send(JSON.stringify({ type: 'poll:create', question: 'Διατηρείται η ενέργεια;', options: ['Ναι', 'Όχι'] }));
    students[0].send(JSON.stringify({ type: 'qa:ask', text: 'Γιατί το h μετριέται από το έδαφος;', anonymous: false }));
  }
  await new Promise((r) => setTimeout(r, 700));
  return {
    say: (text: string, context?: unknown) =>
      new Promise<{ steps: Step[]; source?: string; looked?: string[] }>((resolve) => {
        const id = Math.random().toString(36).slice(2);
        const timer = setTimeout(() => {
          waiting.delete(id);
          resolve({ steps: [{ kind: 'timeout' }] });
        }, 25_000);
        waiting.set(id, (r) => {
          clearTimeout(timer);
          resolve(r);
        });
        teacher.send(JSON.stringify({ type: 'live:command', id, text, context }));
      }),
    close: async () => {
      for (const ws of [...students, teacher]) ws.close();
      const res = await fetch(`${BASE}/api/rooms/${room.code}`, { method: 'DELETE', headers: headers({ 'x-teacher-token': teacherToken }) }).catch(() => null);
      if (!res?.ok) console.log(`Could not delete classroom ${room.code} (HTTP ${res?.status ?? '-'}).`);
    },
  };
}

async function main() {
  const cases = STRESS.filter((c) => (!arg('group') || c.group === arg('group')) && (!arg('only') || c.say.includes(arg('only'))));
  const lanes: Array<{ lang: 'el' | 'en'; scene?: boolean; cases: StressCase[] }> = [];
  const scene = cases.filter((c) => c.group === 'context');
  if (scene.length) lanes.push({ lang: 'el', scene: true, cases: scene });
  for (const lang of ['el', 'en'] as const) {
    const mine = cases.filter((c) => c.group !== 'context' && (c.group === 'english') === (lang === 'en'));
    if (!mine.length) continue;
    const n = lang === 'en' ? 1 : Math.max(1, Math.min(ROOMS - 1, Math.ceil(mine.length / 6)));
    for (let i = 0; i < n; i++) lanes.push({ lang, cases: mine.filter((_, k) => k % n === i) });
  }
  const rows: Row[] = [];
  const account = await signUp();
  const ran = await Promise.allSettled(
    lanes.map(async (lane, i) => {
      const room = await openRoom(i, lane.lang, Boolean(lane.scene));
      try {
        for (const c of lane.cases) {
          const t0 = Date.now();
          const res = await room.say(c.say, c.ctx);
          const ms = Date.now() - t0;
          const v = judgeStress(c, res.steps);
          rows.push({ say: c.say, group: c.group, ok: v.ok, why: v.why, source: res.source, ms, steps: res.steps, looked: res.looked });
          await new Promise((r) => setTimeout(r, Math.max(0, GAP_MS - ms)));
        }
      } finally {
        await room.close();
      }
    })
  );
  for (const r of ran) if (r.status === 'rejected') console.log('A lane stopped early:', r.reason);
  if (account) {
    const gone = await fetch(`${BASE}/api/privacy/account`, { method: 'DELETE', headers: headers(), body: JSON.stringify({ confirmEmail: account }) });
    console.log(gone.ok ? 'The throwaway account and its classrooms are deleted.' : `Could not delete ${account}: HTTP ${gone.status}`);
  }
  const bad = rows.filter((r) => !r.ok);
  for (const r of bad) console.log(`FAIL [${r.group}/${r.source}] ${r.say}\n     ${r.why}  ${JSON.stringify(r.steps).slice(0, 420)}`);
  const ai = rows.filter((r) => r.source === 'ai').map((r) => r.ms).sort((a, b) => a - b);
  const at = (p: number) => ai[Math.min(ai.length - 1, Math.floor(ai.length * p))] ?? 0;
  console.log(`\n${rows.length - bad.length}/${rows.length} right. Planned by AI: ${ai.length}, half within ${at(0.5)} ms, 95% within ${at(0.95)} ms, slowest ${at(1)} ms.`);
  if (OUT) fs.writeFileSync(OUT, JSON.stringify(rows, null, 1));
  process.exit(0);
}
void main();

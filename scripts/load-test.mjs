#!/usr/bin/env node
/**
 * Phase 25 load test: one teacher and N students in each of R classrooms.
 *
 * The teacher adds board elements at a steady rate; every student measures how long each one took
 * to arrive (teacher send → student receive, same machine clock). Prints p50 / p95 / max latency,
 * delivery rate and connection failures.
 *
 * Usage:
 *   node scripts/load-test.mjs [--url http://localhost:3001] [--students 30] [--rooms 1]
 *                              [--ops 60] [--rate 5]
 *   npm run load-test -- --students 60 --rooms 3
 *
 * Run it against your own server only. It creates classrooms named "Load test …".
 */
import WebSocket from 'ws';

const args = Object.fromEntries(
  process.argv.slice(2).reduce((acc, cur, i, all) => {
    if (cur.startsWith('--')) acc.push([cur.slice(2), all[i + 1] && !all[i + 1].startsWith('--') ? all[i + 1] : 'true']);
    return acc;
  }, [])
);
const BASE = (args.url || process.env.LOAD_URL || 'http://localhost:3001').replace(/\/$/, '');
const STUDENTS = Number(args.students || 30);
const ROOMS = Number(args.rooms || 1);
const OPS = Number(args.ops || 60);
const RATE = Number(args.rate || 5); // operations per second per classroom
const WS_URL = BASE.replace(/^http/, 'ws') + '/ws';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const pct = (sorted, p) => (sorted.length ? sorted[Math.min(sorted.length - 1, Math.floor((p / 100) * sorted.length))] : NaN);

async function createRoom(i) {
  const res = await fetch(`${BASE}/api/rooms`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ title: `Load test ${i + 1}`, subject: 'Load test' }),
  });
  if (!res.ok) throw new Error(`create room: HTTP ${res.status} ${await res.text()}`);
  const data = await res.json();
  return { code: data.room.code, token: data.teacherToken, pageId: data.room.currentPageId };
}

function connect(join, onMessage) {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(WS_URL);
    const timer = setTimeout(() => {
      ws.terminate();
      reject(new Error('join timeout'));
    }, 15000);
    ws.on('close', (code) => {
      clearTimeout(timer);
      reject(new Error(code === 4429 ? 'no free place for this address (WS_MAX_PER_IP)' : `closed: ${code}`));
    });
    ws.on('open', () => ws.send(JSON.stringify({ type: 'room:join', ...join })));
    ws.on('message', (raw) => {
      let msg;
      try {
        msg = JSON.parse(raw.toString());
      } catch {
        return;
      }
      if (msg.type === 'room:state') {
        clearTimeout(timer);
        resolve(ws);
      }
      onMessage?.(msg);
    });
    ws.on('error', (err) => {
      clearTimeout(timer);
      reject(err);
    });
  });
}

async function runRoom(i, latencies, counters) {
  const room = await createRoom(i);
  const teacher = await connect({ roomCode: room.code, role: 'teacher', teacherToken: room.token, clientId: `load-teacher-${i}`, name: 'Teacher' });
  const sentAt = new Map();
  const students = [];
  const joins = [];
  for (let s = 0; s < STUDENTS; s++) {
    joins.push(
      connect({ roomCode: room.code, role: 'student', clientId: `load-${i}-${s}`, name: `Student ${s + 1}` }, (msg) => {
        if (msg.type === 'board:element_add' && msg.element?.id?.startsWith('load-')) {
          const t0 = sentAt.get(msg.element.id);
          if (t0) {
            latencies.push(performance.now() - t0);
            counters.received += 1;
          }
        }
      })
        .then((ws) => students.push(ws))
        .catch((err) => {
          counters.failedJoins += 1;
          counters.reasons[err.message] = (counters.reasons[err.message] || 0) + 1;
        })
    );
    if (s % 20 === 19) await sleep(50); // a class arrives over a moment, not in one tick
  }
  await Promise.all(joins);
  await sleep(300);

  const gap = 1000 / RATE;
  for (let n = 0; n < OPS; n++) {
    const id = `load-${i}-${n}`;
    sentAt.set(id, performance.now());
    teacher.send(
      JSON.stringify({
        type: 'board:element_add',
        pageId: room.pageId,
        element: { id, kind: 'text', x: 40 + (n % 10) * 60, y: 40 + Math.floor(n / 10) * 40, text: `#${n}`, color: '#111827', fontSize: 18 },
      })
    );
    counters.sent += 1;
    counters.expected += students.length;
    await sleep(gap);
  }
  await sleep(2000);
  for (const ws of students) ws.close();
  teacher.close();
  // Leave no load-test classroom behind.
  await fetch(`${BASE}/api/rooms/${room.code}`, { method: 'DELETE', headers: { 'x-teacher-token': room.token } }).catch(() => {});
  return students.length;
}

const latencies = [];
const counters = { sent: 0, expected: 0, received: 0, failedJoins: 0, reasons: {} };
const started = Date.now();
const memBefore = await fetch(`${BASE}/api/health`).then((r) => r.json()).catch(() => null);
const joined = await Promise.all(Array.from({ length: ROOMS }, (_, i) => runRoom(i, latencies, counters)));
const sorted = [...latencies].sort((a, b) => a - b);
const result = {
  url: BASE,
  classrooms: ROOMS,
  studentsPerClassroom: STUDENTS,
  studentsConnected: joined.reduce((a, b) => a + b, 0),
  failedJoins: counters.failedJoins,
  ...(counters.failedJoins ? { failureReasons: counters.reasons } : {}),
  operations: counters.sent,
  deliveries: `${counters.received}/${counters.expected}`,
  deliveryRate: counters.expected ? +(counters.received / counters.expected).toFixed(4) : 0,
  latencyMs: {
    p50: +pct(sorted, 50).toFixed(1),
    p95: +pct(sorted, 95).toFixed(1),
    p99: +pct(sorted, 99).toFixed(1),
    max: +(sorted[sorted.length - 1] ?? NaN).toFixed(1),
  },
  seconds: +((Date.now() - started) / 1000).toFixed(1),
  serverOk: Boolean(memBefore?.ok),
};
console.log(JSON.stringify(result, null, 2));
process.exit(result.deliveryRate >= 0.99 && !counters.failedJoins ? 0 : 1);

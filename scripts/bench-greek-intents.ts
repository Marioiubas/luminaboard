/**
 * Phase 18: runs every Greek benchmark case through Lumina's planner against the configured AI
 * (ANTHROPIC_API_KEY or GEMINI_API_KEY) and reports accuracy and timing.
 *
 *   node --import tsx scripts/bench-greek-intents.ts
 *
 * Each case is one real AI call (instant cases make none).
 */
import { interpretVoiceCommand } from '../server/ai/voiceCommandEngine';
import { GREEK_INTENTS, benchRoom, judgeIntent } from '../tests/benchmarks/greekIntents';

async function main() {
  const rows: Array<{ say: string; ok: boolean; ms: number; got: string; source: string }> = [];
  for (const c of GREEK_INTENTS) {
    const started = Date.now();
    try {
      const res = await interpretVoiceCommand({ text: c.say, room: benchRoom() });
      rows.push({ say: c.say, ok: judgeIntent(c, res.steps as never), ms: Date.now() - started, got: res.steps.map((s) => s.kind).join(','), source: res.source });
    } catch (err) {
      rows.push({ say: c.say, ok: false, ms: Date.now() - started, got: `error: ${err instanceof Error ? err.message : err}`, source: '-' });
    }
    const r = rows[rows.length - 1];
    console.log(`${r.ok ? 'PASS' : 'FAIL'} ${String(r.ms).padStart(5)} ms  [${r.source}] ${r.say} → ${r.got}`);
  }
  const ai = rows.filter((r) => r.source === 'ai').map((r) => r.ms).sort((a, b) => a - b);
  const pct = (p: number) => (ai.length ? ai[Math.min(ai.length - 1, Math.floor(ai.length * p))] : 0);
  const passed = rows.filter((r) => r.ok).length;
  console.log(`\n${passed}/${rows.length} correct (${Math.round((100 * passed) / rows.length)}%). AI-planned: ${ai.length}, p50 ${pct(0.5)} ms, p95 ${pct(0.95)} ms.`);
  process.exit(passed === rows.length ? 0 : 1);
}
void main();

import test from 'node:test';
import assert from 'node:assert/strict';
import { interpretVoiceCommand } from '../server/ai/voiceCommandEngine';
import { setJsonAIForTests } from '../server/ai/providerRunner';
import { VOICE_TOOL_BY_KIND } from '../shared/voiceTools';
import { GREEK_INTENTS, benchRoom, judgeIntent } from './benchmarks/greekIntents';

test('Greek benchmark: every expected tool exists', () => {
  for (const c of GREEK_INTENTS) for (const k of c.kinds) assert.ok(VOICE_TOOL_BY_KIND.has(k), `${c.say}: unknown tool ${k}`);
});

test('Greek benchmark: instant cases are understood with no AI call', async () => {
  let aiCalls = 0;
  setJsonAIForTests(async () => {
    aiCalls++;
    throw new Error('no AI in this test');
  });
  const wrong: string[] = [];
  try {
    for (const c of GREEK_INTENTS.filter((x) => x.instant)) {
      const res = await interpretVoiceCommand({ text: c.say, room: benchRoom() });
      if (!judgeIntent(c, res.steps as never)) wrong.push(`${c.say} → ${res.steps.map((s) => s.kind).join(',')}`);
    }
  } finally {
    setJsonAIForTests(null);
  }
  assert.deepEqual(wrong, []);
  assert.equal(aiCalls, 0, 'instant cases never wait for the AI');
});

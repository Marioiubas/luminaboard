import test from 'node:test';
import assert from 'node:assert/strict';
import type { RoomState } from '../shared/types';
import { sanitizeVoiceStep } from '../shared/voiceTools';
import { spokenArithmetic } from '../server/ai/spokenMath';
import { convertUnits, findUnit } from '../server/ai/units';
import { calculate, convertUnitsStep, lessonSummary, prettyPowers } from '../server/ai/voiceToolEngines';
import { buildVoiceContext } from '../server/ai/voiceContext';
import { interpretVoiceCommand, matchVoiceRule } from '../server/ai/voiceCommandEngine';
import { setJsonAIForTests } from '../server/ai/providerRunner';
import { cachedSystem } from '../server/ai/anthropicClient';
import { voicePreviewKey } from '../server/wsHandler';
import { VOICE_COMMANDS_PROMPT } from '../server/prompts/liveLesson';

function room(language: 'el' | 'en' = 'el', transcript: string[] = []): RoomState {
  const now = Date.now();
  return {
    code: 'P15', title: 'Φυσική', subject: 'Φυσική', createdAt: now, teacherConnected: true,
    pages: [
      { id: 'p1', title: 'Κινηματική', background: 'white', elements: [] },
      { id: 'p2', title: 'Ενέργεια', background: 'grid', elements: [] },
    ],
    currentPageId: 'p2', snapshots: [], artifacts: [], activeArtifactId: null, screenShareActive: false, latestScreenFrame: null,
    students: [], activePoll: null, questions: [],
    pinnedWidgets: [], confusionPins: [], chalkHolderClientId: null, artifactSyncMode: 'follow_teacher', artifactSyncStates: {},
    listenerActive: true, language, sessionMode: 'live', courseId: null, locked: false, waitingStudents: [],
    transcript: transcript.map((text, i) => ({ id: `t${i}`, timestamp: now - (transcript.length - i) * 1000, speaker: 'teacher', text, pageId: 'p2', tags: [] })),
    coDrawEnabled: false, examLockActive: false, sessionStartedAt: now - 31 * 60000, sources: [],
    miniBoardPrompt: null, miniBoards: {}, audioParticipants: [], classTimer: null,
  } as unknown as RoomState;
}

test('spoken sums become expressions (Greek and English)', () => {
  assert.deepEqual(spokenArithmetic('πόσο κάνει 9,81 επί 2,5 στο τετράγωνο'), { expr: '9.81*2.5^2', onBoard: false });
  assert.equal(spokenArithmetic('γράψε στον πίνακα πόσο κάνει 3,2 επί 10 στην τρίτη διά 4')?.onBoard, true);
  assert.equal(spokenArithmetic('what is 12 times 7')?.expr, '12*7');
  assert.equal(spokenArithmetic('πόσο κάνει η ρίζα του 16')?.expr.includes('sqrt'), true);
  for (const text of ['πόσο κάνει η παράγωγος του x', 'γράψε στον πίνακα τον νόμο του Νεύτωνα', 'next slide', 'πόσοι μαθητές ψήφισαν']) {
    assert.equal(spokenArithmetic(text), null, text);
  }
});

test('an instant sum skips the AI and needs no key', async () => {
  setJsonAIForTests(async () => { throw new Error('the AI must not be called'); });
  try {
    const res = await interpretVoiceCommand({ text: 'πόσο κάνει 9,81 επί 2,5 στο τετράγωνο', room: room() });
    assert.equal(res.source, 'rules');
    assert.deepEqual(res.steps, [{ kind: 'answer', reply: '9,81 · 2,5² = 61,3125' }]);
    const board = await interpretVoiceCommand({ text: 'γράψε στον πίνακα πόσο κάνει 6 διά 4', room: room() });
    assert.equal(board.steps[0].kind, 'write_formula');
  } finally {
    setJsonAIForTests(null);
  }
});

test('units convert exactly, across both languages', () => {
  const v = (a: number, f: string, t: string) => {
    const out = convertUnits(a, f, t);
    assert.ok(!('error' in out), `${f} → ${t}`);
    return Math.round(out.value * 1e9) / 1e9;
  };
  assert.equal(v(72, 'km/h', 'm/s'), 20);
  assert.equal(v(72, 'χιλιόμετρα ανά ώρα', 'μέτρα ανά δευτερόλεπτο'), 20);
  assert.equal(v(25, '°C', 'K'), 298.15);
  assert.equal(v(100, '°C', 'F'), 212);
  assert.equal(v(1, 'atm', 'Pa'), 101325);
  assert.equal(v(180, '°', 'rad'), Math.round(Math.PI * 1e9) / 1e9);
  assert.equal(findUnit('c')?.symbol, 'C', '“c” stays coulomb, not Celsius');
  assert.match((convertUnits(1, 'kg', 'm') as { error: string }).error, /measure different things/);
  assert.match((convertUnits(1, 'florp', 'm') as { error: string }).error, /don’t know the unit/);
});

test('convert_units answers or writes the conversion', () => {
  assert.deepEqual(sanitizeVoiceStep({ kind: 'convert_units', value: 72, fromUnit: 'km/h', toUnit: 'm/s' }).kind, 'convert_units');
  assert.deepEqual(convertUnitsStep({ kind: 'convert_units', value: 72, fromUnit: 'km/h', toUnit: 'm/s' }, room()), { kind: 'answer', reply: '72 km/h = 20 m/s' });
  const board = convertUnitsStep({ kind: 'convert_units', value: 2.5, fromUnit: 'km', toUnit: 'm', onBoard: true }, room());
  assert.equal(board.kind, 'write_formula');
  assert.match(board.latex || '', /2\{,\}5\\,\\mathrm\{km\} = 2500\\,\\mathrm\{m\}/);
  assert.equal(convertUnitsStep({ kind: 'convert_units', fromUnit: 'km' }, room()).kind, 'none');
});

test('calculate shows powers neatly and drops a label that only repeats the sum', () => {
  assert.equal(prettyPowers('2,5^2 + x^3'), '2,5² + x³');
  assert.equal(prettyPowers('sqrt(144) + sqrt(2*8)'), '√144 + √(2*8)');
  assert.deepEqual(calculate({ kind: 'calculate', expr: '2^10', label: '2^10' }, room('en')), { kind: 'answer', reply: '2¹⁰ = 1024' });
  assert.match(calculate({ kind: 'calculate', expr: '0.5*2*3^2', label: 'Κινητική ενέργεια' }, room()).reply || '', /^Κινητική ενέργεια: /);
});

test('new instant rules: zoom and clear signals', () => {
  assert.equal(matchVoiceRule('ζουμάρισε')?.kind, 'zoom_view');
  assert.equal(matchVoiceRule('σμίκρυνε')?.kind, 'zoom_view');
  assert.equal(matchVoiceRule('δείξε όλη τη διαφάνεια')?.kind, 'zoom_view');
  assert.equal(matchVoiceRule('καθάρισε τα σήματα των μαθητών')?.kind, 'clear_signals');
  assert.equal(matchVoiceRule('zoom in')?.kind, 'zoom_view');
  assert.equal(matchVoiceRule('reset the signals')?.kind, 'clear_signals');
  assert.equal(matchVoiceRule('ζουμάρισε στην εξίσωση'), null, 'a target needs the AI');
});

test('the write rule leaves sums, hints and practice to the right tools', () => {
  assert.equal(matchVoiceRule('γράψε στον πίνακα πόσο κάνει 3 επί 4'), null);
  assert.equal(matchVoiceRule('γράψε στον πίνακα μια υπόδειξη'), null);
  assert.equal(matchVoiceRule('write on the board what is 3 times 4'), null);
  assert.equal(matchVoiceRule('γράψε στον πίνακα F = m a')?.kind, 'write_on_board');
});

test('lesson time is in the summary, so time questions need no look-up', () => {
  const ctx = buildVoiceContext(room(), { slideTimes: new Map([['p2', 7 * 60000]]) });
  assert.match(ctx.text, /Lesson time: 31 min; on the open slide 7 min\./);
  assert.ok(VOICE_COMMANDS_PROMPT.includes('- convert_units') && VOICE_COMMANDS_PROMPT.includes('- lesson_summary'));
});

test('lesson_summary makes a new slide with bullet points', async () => {
  let asked = '';
  setJsonAIForTests(async (p) => {
    if (p.systemPrompt.includes('sum up a lesson')) {
      asked = p.userPrompt;
      return { raw: { title: 'Σύνοψη: Ενέργεια', points: ['Κινητική ενέργεια $K=\\frac12 mv^2$', 'Η ενέργεια διατηρείται'] }, providerUsed: 'test' };
    }
    return { raw: { steps: [{ kind: 'lesson_summary', count: 4 }] }, providerUsed: 'test' };
  });
  try {
    const steps = await lessonSummary({ kind: 'lesson_summary' }, room('el', ['Σήμερα μιλάμε για την κινητική ενέργεια.']));
    assert.deepEqual(steps, [
      { kind: 'new_slide', title: 'Σύνοψη: Ενέργεια' },
      { kind: 'write_on_board', text: '• Κινητική ενέργεια $K=\\frac12 mv^2$\n• Η ενέργεια διατηρείται' },
    ]);
    assert.match(asked, /κινητική ενέργεια/);
    const empty = await lessonSummary({ kind: 'lesson_summary' }, room());
    assert.equal(empty[0].kind, 'none');
    // Through the planner, the two steps arrive flat, in order.
    const res = await interpretVoiceCommand({ text: 'κάνε μια σύνοψη του μαθήματος μέχρι τώρα', room: room('el', ['Η ενέργεια διατηρείται.']) });
    assert.deepEqual(res.steps.map((s) => s.kind), ['new_slide', 'write_on_board']);
  } finally {
    setJsonAIForTests(null);
  }
});

test('preview keys ignore accents, case and punctuation', () => {
  assert.equal(voicePreviewKey('Πόσο κάνει 3 επί 4;'), voicePreviewKey('ποσο κανει 3 επι 4'));
  assert.equal(voicePreviewKey('Next slide.'), voicePreviewKey('next slide'));
  assert.notEqual(voicePreviewKey('next slide'), voicePreviewKey('previous slide'));
});

test('long system prompts are marked for caching, short ones are not', () => {
  assert.equal(cachedSystem('short', true), 'short');
  const long = 'x'.repeat(3000);
  assert.deepEqual(cachedSystem(long, true), [{ type: 'text', text: long, cache_control: { type: 'ephemeral', ttl: '1h' } }]);
  assert.deepEqual(cachedSystem(long, false), [{ type: 'text', text: long, cache_control: { type: 'ephemeral' } }]);
});

test('a look-up written as a step, or in another shape, still runs the look-up', async () => {
  const { readVoiceLookups } = await import('../shared/voiceLookups');
  assert.deepEqual(readVoiceLookups({ say: 'Ελέγχω', steps: [{ kind: 'poll_results' }] }), [{ kind: 'poll_results' }]);
  assert.deepEqual(readVoiceLookups({ steps: [{ kind: 'look', what: 'lesson_clock' }] }), [{ kind: 'lesson_clock' }]);
  assert.deepEqual(readVoiceLookups({ look: 'questions' }), [{ kind: 'questions' }]);
  assert.deepEqual(readVoiceLookups({ lookup: { kind: 'constants', query: 'c' } }), [{ kind: 'constants', query: 'c' }]);
  assert.deepEqual(readVoiceLookups({ steps: [{ kind: 'next_slide' }] }), [], 'a real step is not a look-up');
  let calls = 0;
  setJsonAIForTests(async (p) => {
    calls++;
    if (p.userPrompt.includes('Look-up results')) return { raw: { steps: [{ kind: 'answer', reply: 'Δύο ψήφισαν «Η Α».' }] }, providerUsed: 'test' };
    return { raw: { say: 'Ελέγχω τι ψήφισαν.', steps: [{ kind: 'poll_results' }] }, providerUsed: 'test' };
  });
  try {
    const res = await interpretVoiceCommand({ text: 'τι ψήφισαν στην ψηφοφορία;', room: room() });
    assert.equal(calls, 2);
    assert.deepEqual(res.looked, ['poll_results']);
    assert.equal(res.steps[0].kind, 'answer');
  } finally {
    setJsonAIForTests(null);
  }
});

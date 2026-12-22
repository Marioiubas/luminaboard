// Loaded into a test server (--import): answers the Anthropic API from here. The first answer for a
// simulation is wrong on purpose, the one after the complaint is right.
import fs from 'node:fs';
const good = JSON.parse(fs.readFileSync(process.env.FAKE_SIMULATION, 'utf8'));
const real = globalThis.fetch;
globalThis.fetch = async (url, init) => {
  if (!String(url?.url ?? url).startsWith('https://api.anthropic.com/')) return real(url, init);
  const asked = JSON.parse(init.body).messages[0].content.map((c) => c.text || '').join('\n');
  let raw = {};
  if (/Teacher's request: .*λάδι/.test(asked)) {
    const mended = /The app refused it:/.test(asked);
    raw = { simulation: mended ? good : { ...good, state: good.state.map((s) => (s.id === 'v' ? { ...s, rate: 'g - b*v' } : s)) } };
    console.log(`fake AI: ${mended ? 'mended' : 'wrong units'}`);
  }
  return new Response(JSON.stringify({ content: [{ type: 'text', text: JSON.stringify(raw) }], stop_reason: 'end_turn' }), { status: 200, headers: { 'Content-Type': 'application/json' } });
};

// Loaded into a test server (--import): answers the Anthropic API from here. The first answer for a
// simulation is wrong on purpose, the one after the complaint is right. The students' tutor says it
// used the first passage from the teacher's files whenever it is given one. An essay gets three remarks
// that hold, one on words that are not in it and one that speaks of marks.
import fs from 'node:fs';
const good = process.env.FAKE_SIMULATION ? JSON.parse(fs.readFileSync(process.env.FAKE_SIMULATION, 'utf8')) : null;
const real = globalThis.fetch;
globalThis.fetch = async (url, init) => {
  if (!String(url?.url ?? url).startsWith('https://api.anthropic.com/')) return real(url, init);
  const asked = JSON.parse(init.body).messages[0].content.map((c) => c.text || '').join('\n');
  let raw = {};
  if (/Student question:/.test(asked)) {
    const given = /Passages from the teacher's files:/.test(asked);
    raw = { reply: given ? 'Με βάση τις σημειώσεις.' : 'Χωρίς σημειώσεις.', guidingQuestion: 'Τι μένει σταθερό;', used: given ? [1, 9] : [] };
  }
  if (/Teacher's request: .*λάδι/.test(asked)) {
    const mended = /The app refused it:/.test(asked);
    raw = { simulation: mended ? good : { ...good, state: good.state.map((s) => (s.id === 'v' ? { ...s, rate: 'g - b*v' } : s)) } };
    console.log(`fake AI: ${mended ? 'mended' : 'wrong units'}`);
  }
  if (/STUDENT'S ANSWER/.test(asked)) {
    const said = asked.split('=====\n')[1].split(/\s+/);
    const remark = (from, kind, note, quote) => ({ criterion: 'quantity', kind, quote: quote ?? said.slice(from, from + 4).join(' '), note });
    raw = { remarks: [remark(0, 'good', 'Ξεκινάτε με σαφή θέση.'), remark(5, 'fix', 'Ποιο παράδειγμα θα το έδειχνε;'), remark(10, 'fix', 'Τι εννοείτε εδώ;'), remark(0, 'fix', 'Δεν το έγραψε.', 'λόγια που δεν υπάρχουν'), remark(3, 'fix', 'Εδώ χάνετε μονάδες.')] };
    console.log(`fake AI: essay${/Άννα|Μαρία/.test(JSON.stringify(JSON.parse(init.body))) ? ' WITH A NAME' : ''}`);
  }
  return new Response(JSON.stringify({ content: [{ type: 'text', text: JSON.stringify(raw) }], stop_reason: 'end_turn' }), { status: 200, headers: { 'Content-Type': 'application/json' } });
};

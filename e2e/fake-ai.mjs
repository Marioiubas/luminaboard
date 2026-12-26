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
  // A solution read by an AI that finds everything right.
  const work = /ΟΛΑ-ΣΩΣΤΑ\n([\s\S]*?)\n\nLesson Reference Notes/.exec(asked);
  if (work) raw = { summary: 'Όλα σωστά!', firstDivergenceStep: 0, overallStatus: 'correct', nextHint: 'Μπράβο.', detectedGapTopic: '', steps: work[1].split('\n').filter(Boolean).map((t, i) => ({ stepNumber: i + 1, studentWork: t, status: 'correct', feedback: '', hint: '' })) };
  if (/STUDENT'S ANSWER/.test(asked)) {
    const said = asked.split('=====\n')[1].split(/\s+/);
    const remark = (from, kind, note, quote) => ({ criterion: 'quantity', kind, quote: quote ?? said.slice(from, from + 4).join(' '), note });
    raw = { remarks: [remark(0, 'good', 'Ξεκινάτε με σαφή θέση.'), remark(5, 'fix', 'Ποιο παράδειγμα θα το έδειχνε;'), remark(10, 'fix', 'Τι εννοείτε εδώ;'), remark(0, 'fix', 'Δεν το έγραψε.', 'λόγια που δεν υπάρχουν'), remark(3, 'fix', 'Εδώ χάνετε μονάδες.')] };
    console.log(`fake AI: essay${/Άννα|Μαρία/.test(JSON.stringify(JSON.parse(init.body))) ? ' WITH A NAME' : ''}`);
  }
  // A photographed solution with a mistake in its last line, and a scanned page.
  if (/Copy out this page of handwritten work/.test(asked)) {
    raw = { lines: [{ text: 'x^2-5x+6=0' }, { text: 'Δ=25-24=1' }, { text: 'x=(5±1)/2' }, { text: 'x=3 ή x=1', unsure: true }] };
    console.log(`fake AI: work${JSON.parse(init.body).messages[0].content.some((c) => c.type === 'image') ? ' with its photo' : ' WITHOUT A PHOTO'}`);
  }
  if (/Copy out this page of a document/.test(asked)) raw = { lines: [{ text: 'Φωτοσύνθεση' }, { text: 'Στους χλωροπλάστες των φυτικών κυττάρων το φως δίνει την ενέργεια για να φτιαχτεί γλυκόζη από διοξείδιο του άνθρακα και νερό.', unsure: true }] };
  // Whether a formula fits the words: with «ΑΝΤΙΣΤΡΟΦΑ» in the exercise it does not, and the second reader agrees.
  if (/^THE LINES:/.test(asked)) {
    const turned = /ΑΝΤΙΣΤΡΟΦΑ/.test(asked);
    raw = /THE DOUBT:/.test(asked) ? { meaning: '', test: '', holds: 'no' }
      : { mine: '', letters: '', theirs: '', fits: turned ? 'no' : /ΑΒΕΒΑΙΟ/.test(asked) ? 'unsure' : 'yes', line: turned ? 2 : 0, words: turned ? 'μέσα σε 4 ώρες' : '', ask: turned ? 'Τι διαιρούμε με τι για να βρούμε ταχύτητα;' : '' };
    console.log('fake AI: words read');
  }
  return new Response(JSON.stringify({ content: [{ type: 'text', text: JSON.stringify(raw) }], stop_reason: 'end_turn' }), { status: 200, headers: { 'Content-Type': 'application/json' } });
};

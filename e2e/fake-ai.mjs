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
    raw = /THE DOUBT:/.test(asked) ? { decides: '', holds: 'no' }
      : { answer: '', fits: turned ? 'no' : /ΑΒΕΒΑΙΟ/.test(asked) ? 'unsure' : 'yes', line: turned ? 2 : 0, words: turned ? 'μέσα σε 4 ώρες' : '', ask: turned ? 'Τι διαιρούμε με τι για να βρούμε ταχύτητα;' : '' };
    console.log('fake AI: words read');
  }
  // A question on a step of the function study: «ΦΑΝΕΡΩΣΕ» makes her give the answer away.
  if (/^LANGUAGE: /.test(asked) && /THEY ASK:/.test(asked)) {
    raw = { reply: /ΦΑΝΕΡΩΣΕ/.test(asked) ? 'Η παράγωγος είναι $2x - 6$.' : 'Ποιος κανόνας παραγωγίζει μια δύναμη; Γράψτε τον πρώτα.' };
    console.log(`fake AI: method${/OUR LINES/.test(asked) ? ' with our lines' : ''}`);
  }
  // A pasted exercise: which of ours it is and its numbers, or what a function exercise asks for.
  if (/^OUR EXERCISES:/.test(asked)) {
    const it = asked.split('THE EXERCISE:')[1];
    raw = /ΤΡΙΒΗ/.test(it) ? { id: 'none', values: [] } : { id: 'motion-stop', values: [{ k: 'v0', v: '20' }, { k: 'a', v: /ΚΕΝΟ/.test(it) ? '4' : '5' }] };
    console.log('fake AI: exercise read');
  }
  if (/^THE EXERCISE:/.test(asked)) raw = { task: 'study', f: 'x^3-12x', g: '', from: '', to: '', how: 'at', at: '', slope: '', px: '', py: '' };
  // Lumina's own pages of notes, her pictures from parts, and what she notes down of the lesson.
  const system = JSON.stringify(JSON.parse(init.body).system || '');
  if (/the notes on one topic/.test(system)) {
    raw = { title: 'Παράγωγοι και ολοκληρώματα', reply: '', blocks: [
      ...['Παράγωγος', 'Ολοκλήρωμα'].flatMap((h, i) => [
        { type: 'heading', content: h },
        { type: 'text', content: i ? 'Το ολοκλήρωμα μιας θετικής συνάρτησης από το α ως το β είναι το εμβαδόν κάτω από τη γραφική της παράσταση.' : 'Η παράγωγοσ στο $x_0$ είναι η κλίση της εφαπτομένης στο σημείο αυτό, δηλαδή ο ρυθμός μεταβολής της συνάρτησης.' },
        { type: 'math', content: i ? '\\int_a^b f(x)\\,dx = F(b) - F(a)' : "f'(x_0) = \\lim_{h \\to 0} \\frac{f(x_0+h)-f(x_0)}{h}" },
        // As tall as a school formula gets: a fraction inside a fraction.
        ...(i ? [] : [{ type: 'math', content: "\\frac{10\\cdot\\frac{\\sqrt{2}}{2}}{\\frac{1}{2}} = 10\\sqrt{\\frac{4}{2}}" }]),
        { type: 'bullet', content: i ? 'Παράδειγμα: το ολοκλήρωμα της 2x από το 0 ως το 3 είναι 9.' : 'Παράδειγμα: για τη x² στο 3 η παράγωγος είναι 6.' },
        { type: 'bullet', content: i ? 'Προσοχή: κάτω από τον άξονα το ολοκλήρωμα βγαίνει αρνητικό.' : 'Προσοχή: στο |x| δεν υπάρχει παράγωγος στο 0.' },
      ]),
    ] };
    // A full page on this topic is as long as the real AI makes it: too long for a column beside a card.
    if (/Length: full/.test(asked) && /[Ββ]ολές/.test(asked)) raw.blocks.push(...raw.blocks.map((b) => ({ ...b, content: b.type === 'math' ? b.content.replace(/x/g, 't') : `Και ακόμη: ${b.content}` })));
    // An exercise in several parts: a heading, words and formulas.
    if (/Λυμένο πρόβλημα στις βολές/.test(asked)) raw = { title: 'Λυμένο πρόβλημα', reply: '', blocks: [
      { type: 'text', content: 'Σώμα βάλλεται με ταχύτητα 20 m/s και γωνία 45°. Πόσο μακριά φτάνει;' },
      { type: 'math', content: 's = \\frac{v_0^2 \\sin 2\\theta}{g}' },
      { type: 'text', content: 'Με g = 10 m/s² βγαίνει 40 m.' },
    ] };
    // A harder exercise about the experiment: the first answer has a wrong sum, the second is right.
    if (/Exercise on the experiment:/.test(asked)) raw = { title: 'x', reply: '', blocks: [{ type: 'heading', content: 'Άσκηση' },
      { type: 'text', content: 'Σώμα 4 kg σύρεται σε οριζόντιο επίπεδο με δύναμη 30 N, ενώ η τριβή είναι 10 N. Ξεκινά από την ηρεμία. Πόση ταχύτητα έχει μετά από 2 s;' },
      { type: 'heading', content: 'Λύση' },
      { type: 'text', content: 'Πρώτα η επιτάχυνση, από τον δεύτερο νόμο του Νεύτωνα.' },
      { type: 'math', content: `a = \\frac{F - T}{m} = \\frac{30 - 10}{4} = ${/does not add up/.test(asked) ? 5 : 6}\\ \\text{m/s}^2` },
      { type: 'math', content: '\\upsilon = a t = 5 \\cdot 2 = 10\\ \\text{m/s}' },
      { type: 'text', content: 'Απάντηση: 10 m/s, με σφάλμα 10^{-5} m/s' },
    ] };
    console.log('fake AI: notes');
  }
  if (/ready-made parts/.test(system)) {
    raw = { title: 'Ο κύκλος του νερού', reply: '', panels: [{ title: 'Εξάτμιση', caption: 'Ο ήλιος ζεσταίνει τη θάλασσα', parts: [{ kind: 'sun', x: 20, y: 15 }, { kind: 'beaker', x: 55, y: 50, level: 60 }] }, { title: 'Βροχή', caption: 'Τα σύννεφα δίνουν πίσω το νερό', parts: [{ kind: 'cloud', x: 50, y: 20 }] }] };
    console.log('fake AI: picture');
  }
  if (/τροχαλία με τριβή και δύο μάζες που γυρίζει/.test(asked) && !/Notes on:/.test(asked)) raw = { steps: [{ kind: 'draw_diagram', text: 'κεκλιμένο επίπεδο 30 μοιρών' }] };
  if (/γράψε δίπλα στο (?:γράφημα|σχήμα) τι λέει αυτό το θεώρημα/.test(asked)) raw = { steps: [{ kind: 'write_formula', latex: 'a^2 + b^2 = c^2', label: 'Πυθαγόρειο θεώρημα' }, { kind: 'write_on_board', text: 'Σε ορθογώνιο τρίγωνο, το άθροισμα των τετραγώνων των κάθετων πλευρών ισούται με το τετράγωνο της υποτείνουσας.', position: 'bottom' }] };
  if (/γράψε δύο ερωτήσεις για το πείραμα/.test(asked)) raw = { steps: [1, 2].map((n) => ({ kind: 'write_on_board', text: `Ερώτηση ${n}: Πώς αλλάζει το βεληνεκές όταν διπλασιάζεται η αρχική ταχύτητα και το ύψος μένει ίδιο;` })) };
  if (/γράψε ένα λυμένο πρόβλημα για το πείραμα/.test(asked)) raw = { steps: [{ kind: 'write_notes', text: 'Λυμένο πρόβλημα στις βολές' }] };
  if (/γράψε μια πιο δύσκολη λυμένη άσκηση με τριβή/.test(asked) && !/Exercise on the experiment:/.test(asked)) raw = { steps: [{ kind: 'run_experiment', act: 'write_solved_exercise' }] };
  // The solution planned before its exercise, in five parts.
  if (/γράψε μια δύσκολη λυμένη άσκηση με δύο σώματα/.test(asked)) raw = { steps: [
    { kind: 'write_formula', latex: 't = \\sqrt{\\frac{2h}{g}} = \\sqrt{\\frac{2\\cdot 20}{10}} = 2\\ \\text{s}', label: 'Χρόνος πτώσης' },
    { kind: 'write_on_board', text: 'Άσκηση: Δύο σώματα βάλλονται οριζόντια από ύψος 20 m με ταχύτητες 10 m/s και 15 m/s. Πόσο απέχουν τα σημεία όπου φτάνουν στο έδαφος;' },
    { kind: 'write_formula', latex: 'x_1 = \\upsilon_1 t = 10\\cdot 2 = 20\\ \\text{m}', label: 'Πρώτο σώμα' }, { kind: 'write_formula', latex: 'x_2 = \\upsilon_2 t = 15\\cdot 2 = 30\\ \\text{m}', label: 'Δεύτερο σώμα' },
    { kind: 'write_formula', latex: '\\Delta x = x_2 - x_1 = 30 - 20 = 10\\ \\text{m}', label: 'Απόσταση' }] };
  if (/γράψε μια δύσκολη άσκηση για το πείραμα/.test(asked)) raw = { steps: [{ kind: 'write_on_board', text: 'Άσκηση: Σώμα βάλλεται οριζόντια με ταχύτητα 15 m/s από ύψος 20 m. Να βρείτε πού και πότε φτάνει στο έδαφος, και με πόση κινητική ενέργεια (m v^2/2) αν έχει μάζα 2 kg.' }, { kind: 'write_formula', latex: '\\dots' }] };
  if (/γράψε δύο παραδείγματα κάτω από τις Συνέπειες/.test(asked)) raw = { steps: [{ kind: 'write_on_board', text: 'Παράδειγμα 1: Κατάργηση της μοναρχίας και των προνομίων του κλήρου' }, { kind: 'write_on_board', text: 'Παράδειγμα 2: Κατάργηση του φεουδαρχικού συστήματος και των προνομίων των ευγενών' }] };
  // New words for the one text of the slide, in one long line, and a letter with an arrow over it.
  if (/Teacher said: "Lumina, γράψε το πιο απλά"/.test(asked)) raw = { steps: [{ kind: 'edit_element', target: /(#\d+) [^\n]*Η ορμή/.exec(asked)?.[1] ?? '', text: 'Η ορμή ενός σώματος είναι το γινόμενο της μάζας του επί την ταχύτητά του. Μετριέται σε kg·m/s και έχει την κατεύθυνση της ταχύτητας υ\u20D7 του σώματος.' }] };
  // Words to go beside a program, and no place given for them.
  if (/Teacher said: "Lumina, γράψε δίπλα πότε τη χρησιμοποιούμε/.test(asked)) raw = { steps: [{ kind: 'write_on_board', position: 'right', text: 'Χρησιμοποιούμε τη δυαδική αναζήτηση σε ταξινομημένο πίνακα, όταν θέλουμε να βρούμε γρήγορα αν υπάρχει ένα στοιχείο και σε ποια θέση. Σε κάθε βήμα ελέγχουμε το μεσαίο στοιχείο και μειώνουμε στο μισό το τμήμα που ψάχνουμε.' }] };
  // The handwriting takes a moment to read; the answer needs it.
  if (/Read the handwriting on this slide/.test(asked)) {
    await new Promise((r) => setTimeout(r, 900));
    raw = { items: [{ where: 'top-left', text: '27+35=' }] };
  }
  if (/Teacher said: "Lumina, πόσο κάνει αυτό που έγραψα"/.test(asked)) raw = { steps: [{ kind: 'answer', reply: /27\+35=/.test(asked) ? 'Κάνει 62.' : 'Δεν έχει διαβαστεί ακόμη.' }] };
  // A program in ψευδογλώσσα, its first try without «Τέλος_αν».
  if (/Request: [^\n]*ελέγχει αν ο μαθητής περνάει/.test(asked)) {
    const lines = ['Αλγόριθμος Βαθμός', "Εμφάνισε 'Δώσε βαθμό'", 'Διάβασε β', 'Αν β >= 10 τότε', "Εμφάνισε 'Περνάει'", 'Αλλιώς', "Εμφάνισε 'Δεν περνάει'", 'Τέλος_αν', 'Τέλος Βαθμός'];
    raw = { lines: /does not run/.test(asked) ? lines : lines.filter((l) => l !== 'Τέλος_αν'), reply: '' };
  }
  // A program with names that say nothing and a real value in a whole number, and then only other names for it.
  // A program that takes its time.
  if (/Request: [^\n]*θερμοκρασίες τριάντα πόλεων/.test(asked)) {
    await new Promise((r) => setTimeout(r, 2500));
    raw = { lines: ['ΠΡΟΓΡΑΜΜΑ Θερμοκρασίες', 'ΜΕΤΑΒΛΗΤΕΣ', 'ΑΚΕΡΑΙΕΣ: i', 'ΠΡΑΓΜΑΤΙΚΕΣ: θερμοκρασία, άθροισμα', 'ΑΡΧΗ', 'άθροισμα <- 0', 'ΓΙΑ i ΑΠΟ 1 ΜΕΧΡΙ 30', 'ΔΙΑΒΑΣΕ θερμοκρασία', 'άθροισμα <- άθροισμα + θερμοκρασία', 'ΤΕΛΟΣ_ΕΠΑΝΑΛΗΨΗΣ', 'ΓΡΑΨΕ άθροισμα', 'ΤΕΛΟΣ_ΠΡΟΓΡΑΜΜΑΤΟΣ'], reply: '' };
  }
  if (/Request: [^\n]*ταμείο ενός σινεμά/.test(asked)) raw = { lines: ['ΠΡΟΓΡΑΜΜΑ Ταμείο', 'ΜΕΤΑΒΛΗΤΕΣ', 'ΑΚΕΡΑΙΕΣ: i, x, Σ', 'ΠΡΑΓΜΑΤΙΚΕΣ: τιμή', 'ΑΡΧΗ', 'Σ ← 0', 'Για i από 1 μέχρι 5', 'ΔΙΑΒΑΣΕ x', 'Αν x < 12 τότε', 'τιμή ← 4.5', 'Αλλιώς', 'τιμή ← 8', 'Τέλος_αν', 'Σ ← Σ + τιμή', 'Τέλος_επανάληψης', "ΓΡΑΨΕ 'Εισπράξεις: ', Σ", 'ΤΕΛΟΣ_ΠΡΟΓΡΑΜΜΑΤΟΣ'], reply: '' };
  // As long as a program gets, with a declaration wider than the board.
  if (/Request: [^\n]*πωλήσεις 10 καταστημάτων/.test(asked)) raw = { lines: ["ΠΡΟΓΡΑΜΜΑ Πωλήσεις_καταστημάτων", "ΜΕΤΑΒΛΗΤΕΣ", "ΑΚΕΡΑΙΕΣ: i, j, κατάστημα_μέγιστο, μήνας_ελάχιστο", "ΠΡΑΓΜΑΤΙΚΕΣ: πωλήσεις[10, 12], σύνολο_καταστήματος[10], σύνολο_μήνα[12], μέγιστο_σύνολο, ελάχιστο_σύνολο", "ΑΡΧΗ", "ΓΙΑ j ΑΠΟ 1 ΜΕΧΡΙ 12", "σύνολο_μήνα[j] ← 0", "ΤΕΛΟΣ_ΕΠΑΝΑΛΗΨΗΣ", "ΓΙΑ i ΑΠΟ 1 ΜΕΧΡΙ 10", "σύνολο_καταστήματος[i] ← 0", "ΓΙΑ j ΑΠΟ 1 ΜΕΧΡΙ 12", "ΔΙΑΒΑΣΕ πωλήσεις[i, j]", "σύνολο_καταστήματος[i] ← σύνολο_καταστήματος[i] + πωλήσεις[i, j]", "σύνολο_μήνα[j] ← σύνολο_μήνα[j] + πωλήσεις[i, j]", "ΤΕΛΟΣ_ΕΠΑΝΑΛΗΨΗΣ", "ΤΕΛΟΣ_ΕΠΑΝΑΛΗΨΗΣ", "κατάστημα_μέγιστο ← 1", "μέγιστο_σύνολο ← σύνολο_καταστήματος[1]", "ΓΙΑ i ΑΠΟ 2 ΜΕΧΡΙ 10", "ΑΝ σύνολο_καταστήματος[i] > μέγιστο_σύνολο ΤΟΤΕ", "μέγιστο_σύνολο ← σύνολο_καταστήματος[i]", "κατάστημα_μέγιστο ← i", "ΤΕΛΟΣ_ΑΝ", "ΤΕΛΟΣ_ΕΠΑΝΑΛΗΨΗΣ", "μήνας_ελάχιστο ← 1", "ελάχιστο_σύνολο ← σύνολο_μήνα[1]", "ΓΙΑ j ΑΠΟ 2 ΜΕΧΡΙ 12", "ΑΝ σύνολο_μήνα[j] < ελάχιστο_σύνολο ΤΟΤΕ", "ελάχιστο_σύνολο ← σύνολο_μήνα[j]", "μήνας_ελάχιστο ← j", "ΤΕΛΟΣ_ΑΝ", "ΤΕΛΟΣ_ΕΠΑΝΑΛΗΨΗΣ", "ΓΡΑΨΕ 'Κατάστημα με τις μεγαλύτερες συνολικές πωλήσεις: ', κατάστημα_μέγιστο", "ΓΡΑΨΕ 'Μήνας με τις λιγότερες συνολικές πωλήσεις: ', μήνας_ελάχιστο", "ΤΕΛΟΣ_ΠΡΟΓΡΑΜΜΑΤΟΣ"], reply: '' };
  if (/Names to change:/.test(asked)) raw = { names: /ταμείο ενός σινεμά/.test(asked) ? [{ old: 'x', new: 'ηλικία' }, { old: 'Σ', new: 'εισπράξεις' }] : [] };
  // Notes with a function in them, the first time with a command that ΓΛΩΣΣΑ does not have.
  if (/Notes on: [^\n]*επανάληψ/.test(asked)) raw = { title: 'Δομές επανάληψης', reply: '', blocks: [{ type: 'heading', content: 'Η εντολή «Όσο»' }, { type: 'math', content: '\\text{Όσο συνθήκη επανάλαβε}\\\\\\text{εντολές}\\\\\\text{Τέλος\\_επανάληψης}' }, { type: 'heading', content: 'Τρεις σχέσεις' }, { type: 'math', content: 'a = 1 \\\\ b = 2 \\\\ c = 3' }, { type: 'text', content: 'Ισχύουν και οι τρεις μαζί.' }, { type: 'heading', content: 'Παράδειγμα' }, { type: 'text', content: 'Πρόγραμμα ΓΙΝΟΜΕΝΑ\nΑΚΕΡΑΙΕΣ: i, j\nΓια i από 1 έως 3\nΓια j από 1 μέχρι 2\nΓράψε i · j\nΤέλος_επανάληψης\nΤέλος_επανάληψης\nΤέλος ΓΙΝΟΜΕΝΑ' }] };
  if (/Notes on: [^\n]*υποπρογρ/.test(asked)) raw = { title: 'Τα υποπρογράμματα', reply: '', blocks: [{ type: 'heading', content: 'Συνάρτηση' }, { type: 'text', content: /was wrong/.test(asked) ? 'Η συνάρτηση υπολογίζει μία τιμή και την επιστρέφει με το όνομά της.' : 'Η συνάρτηση δίνει την τιμή της με την εντολή ΕΠΙΣΤΡΕΨΕ.' },
    { type: 'example', content: 'ΣΥΝΑΡΤΗΣΗ Εμβαδόν(α, β): ΠΡΑΓΜΑΤΙΚΗ\nΜΕΤΑΒΛΗΤΕΣ\nΠΡΑΓΜΑΤΙΚΕΣ: α, β\nΑΡΧΗ\nΕμβαδόν ← α * β\nΤΕΛΟΣ_ΣΥΝΑΡΤΗΣΗΣ' }, { type: 'bullet', content: 'Καλείται μέσα σε έκφραση: x ← Εμβαδόν(3, 4)' }] };
  // A list that gets one more point while an explanation stands under it.
  const LIST = ['Αιτίες του πολέμου:', '• Ο ιμπεριαλιστικός ανταγωνισμός των μεγάλων δυνάμεων για αγορές και αποικίες', '• Ο μιλιταρισμός και ο αγώνας εξοπλισμών, κυρίως μεταξύ Γερμανίας και Βρετανίας', '• Οι συμμαχίες και το σύστημα των αλληλοεξαρτώμενων υποχρεώσεων των κρατών', '• Ο εθνικισμός και οι διεκδικήσεις των λαών των Βαλκανίων'];
  if (/Teacher said: "Lumina, γράψε τις αιτίες του πολέμου σε λίστα"/.test(asked)) raw = { steps: [{ kind: 'write_on_board', text: LIST.join('\n') }] };
  if (/Teacher said: "Lumina, γράψε από κάτω γιατί έγινε ο αγώνας εξοπλισμών"/.test(asked)) raw = { steps: [{ kind: 'write_on_board', text: 'Οι μεγάλες δυνάμεις αύξαναν συνεχώς τις στρατιωτικές τους δαπάνες, τον αριθμό των στρατιωτών και τα πολεμικά τους πλοία. Χαρακτηριστικός ήταν ο ναυτικός ανταγωνισμός Γερμανίας και Βρετανίας, που δημιούργησε κλίμα καχυποψίας και φόβου.' }] };
  if (/Teacher said: "Lumina, πρόσθεσε άλλη μία αιτία"/.test(asked)) raw = { steps: [{ kind: 'edit_element', target: /(#\d+) [^\n]*Αιτίες του πολέμου/.exec(asked)?.[1] ?? '', text: [...LIST, '• Η δολοφονία του αρχιδούκα Φραγκίσκου Φερδινάνδου στο Σαράγεβο στις 28 Ιουνίου 1914, που έγινε η αφορμή για την κήρυξη του πολέμου'].join('\n') }] };
  // As a model writes a set: its braces are not yet the braces of LaTeX.
  if (/γράψε το σύνολο Α με στοιχεία 1, 2 και 3/.test(asked)) raw = { steps: [{ kind: 'write_formula', latex: 'A = {1, 2, 3}', label: 'Σύνολο Α' }] };
  if (/γράψε τρία υπέρ και τρία κατά των φωτοβολταϊκών/.test(asked)) raw = { steps: [{ kind: 'write_on_board', text: 'Υπέρ των φωτοβολταϊκών:\n1. Ανανεώσιμη πηγή, το φως του ήλιου δεν τελειώνει ποτέ\n2. Χαμηλό κόστος λειτουργίας\n3. Δεν ρυπαίνουν τον αέρα\nΚατά των φωτοβολταϊκών:\n1. Μεγάλο αρχικό κόστος\n2. Αποδίδουν λιγότερο με συννεφιά και καθόλου τη νύχτα\n3. Η ανακύκλωσή τους είναι δύσκολη' }] };
  // The same line by line, as it came on the live site.
  if (/write three pros and three cons of electric cars/.test(asked)) raw = { steps: ['Pros of electric cars', '1. Zero tailpipe emissions, so cleaner air in cities', '2. Lower running costs: electricity is usually cheaper than petrol', '3. Quieter driving and less engine maintenance', 'Cons of electric cars', '1. Higher purchase price than comparable petrol cars', '2. Limited range and longer charging times than refuelling', '3. Battery production uses resources and needs recycling at end of life'].map((text) => ({ kind: 'write_on_board', text })) };
  if (/επίπεδο 40 μοιρών με σώμα 5 κιλών/.test(asked)) raw = { steps: [{ kind: 'write_on_board', text: 'Δυνάμεις στο σώμα: το βάρος B (κατακόρυφα προς τα κάτω), η κάθετη αντίδραση N (κάθετα στο επίπεδο), η τριβή T (παράλληλα στο επίπεδο, αντίθετα στην κίνηση)' }, { kind: 'draw_diagram', text: 'κεκλιμένο επίπεδο 40 μοιρών με σώμα 5 κιλών και τριβή 0,3' },
    { kind: 'write_formula', latex: 'B_x = B\\cdot \\operatorname{ημ}40^\\circ,\\quad B_y = B\\cdot \\operatorname{συν}40^\\circ', label: 'Συνιστώσες του βάρους' }, { kind: 'write_formula', latex: 'N = B_y = m\\,g\\cdot \\operatorname{συν}40^\\circ', label: 'Κάθετη αντίδραση' }, { kind: 'write_formula', latex: 'T = \\mu N = 0{,}3\\cdot N', label: 'Τριβή ολίσθησης' }] };
  if (/τρεις τύπους τριγωνομετρίας/.test(asked)) {
    const pair = (latex, label, text) => [{ kind: 'write_formula', latex, label }, { kind: 'write_on_board', text }];
    raw = { steps: [{ kind: 'new_slide', title: 'Τύποι' }, { kind: 'write_on_board', text: 'Βασικοί τύποι τριγωνομετρίας', size: 'large' },
      ...pair('\\sin^2\\theta + \\cos^2\\theta = 1', 'Βασική ταυτότητα', 'Για κάθε γωνία θ το άθροισμα των τετραγώνων του ημιτόνου και του συνημιτόνου είναι 1, από το πυθαγόρειο θεώρημα στον τριγωνομετρικό κύκλο.'),
      ...pair('\\tan\\theta = \\frac{\\sin\\theta}{\\cos\\theta}', 'Εφαπτομένη', 'Η εφαπτομένη είναι ο λόγος του ημιτόνου προς το συνημίτονο, όταν το συνημίτονο δεν είναι μηδέν.'),
      ...pair('\\sin 2\\theta = 2\\sin\\theta\\cos\\theta', 'Διπλάσια γωνία', 'Από το ημίτονο του αθροίσματος, με τις δύο γωνίες ίσες.')] };
    console.log('fake AI: formulas');
  }
  if (/New words from the teacher:/.test(asked)) {
    const said = asked.split('New words from the teacher: "')[1].split('"\n')[0];
    raw = { ops: [{ op: 'add_section', heading: 'Από το μάθημα' }, { op: 'add_point', section: 1, text: said }] };
    console.log('fake AI: lesson note');
  }
  return new Response(JSON.stringify({ content: [{ type: 'text', text: JSON.stringify(raw) }], stop_reason: 'end_turn' }), { status: 200, headers: { 'Content-Type': 'application/json' } });
};

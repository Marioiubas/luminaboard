import { STUDY_START } from '../math/ask';
import { SIM_EXAMPLES } from '../sim/examples';
import { say } from '../sim/spec';
import type { SyncedState } from '../types';

/** Ready set-ups of every experiment, most of them with a question to ask before the result is shown. */
export interface Setup { el: string; en: string; v: SyncedState; ask?: { el: string; en: string } }

const s = (el: string, en: string, v: SyncedState, askEl?: string, askEn?: string): Setup => ({ el, en, v, ...(askEl && askEn ? { ask: { el: askEl, en: askEn } } : {}) });

const solution = (text: string) => ({ text, checked: text, hint: 0 });

export const SETUPS: Record<string, Setup[]> = {
  studio: Object.values(SIM_EXAMPLES).map((spec) => ({ el: say(spec.title, 'el'), en: say(spec.title, 'en'), v: { spec: JSON.stringify(spec) } })),
  ppf: [
    s('Ευθεία: σταθερό κόστος ευκαιρίας', 'Straight line: the same opportunity cost', { p_n: 1 }, 'Πόσο Ψ θυσιάζουμε για κάθε μονάδα Χ; Αλλάζει όσο προχωράμε;', 'How much Y does each unit of X cost? Does it change along the way?'),
    s('Ανέφικτος συνδυασμός', 'Not possible', { p_X: 80, p_Y: 70 }, 'Μπορεί η οικονομία να παράγει αυτόν τον συνδυασμό;', 'Can the economy produce this combination?'),
  ],
  demand: [
    s('Ανεβαίνει η τιμή', 'The price goes up', { p_P1: 10, p_P2: 15, p_s: 0 }, 'Μετατοπίζεται η καμπύλη ή κινούμαστε πάνω της;', 'Does the curve shift or do we move along it?'),
    s('Αυξάνεται το εισόδημα', 'Income goes up', { p_P1: 10, p_P2: 10, p_s: 30 }, 'Κανονικό αγαθό: προς τα πού πάει η καμπύλη;', 'A normal good: which way does the curve go?'),
  ],
  elasticity: [
    s('Ακριβό αγαθό', 'High on the curve', { p_a: 60, p_b: 5, p_P1: 8, p_P2: 10 }, 'Η τιμή ανεβαίνει. Αυξάνεται ή μειώνεται η συνολική δαπάνη;', 'The price goes up. Does total spending rise or fall?'),
    s('Φτηνό αγαθό', 'Low on the curve', { p_a: 100, p_b: 5, p_P1: 2, p_P2: 4 }, 'Ίδια ερώτηση, χαμηλά στην καμπύλη: τι αλλάζει;', 'The same question, low on the curve: what is different?'),
  ],
  production: [
    s('Στο μέγιστο προϊόν', 'At the most output', { p_L: 10, p_g: 6, p_d: 0.4 }, 'Πόσο είναι εδώ το οριακό προϊόν;', 'What is the marginal product here?'),
    s('Στενός χώρος', 'A cramped workshop', { p_L: 5, p_g: 6, p_d: 0.6 }, 'Από ποιον εργάτη και μετά μειώνεται το οριακό προϊόν;', 'After which worker does the marginal product fall?'),
  ],
  costs: [
    s('Χαμηλή τιμή', 'A low price', { p_P: 12 }, 'Συμφέρει την επιχείρηση να παράγει;', 'Is it worth producing at all?'),
    s('Ακριβότερο ενοίκιο', 'A higher rent', { p_FC: 200 }, 'Ποιες καμπύλες αλλάζουν και ποιες μένουν ίδιες;', 'Which curves change and which stay the same?'),
  ],
  gdp: [
    s('Αλλάζουν μόνο οι τιμές', 'Only prices change', { p_Qa1: 100, p_Qa2: 100, p_Qb1: 50, p_Qb2: 50, p_Pa1: 10, p_Pa2: 15, p_Pb1: 20, p_Pb2: 30 }, 'Μεγάλωσε στ’ αλήθεια η παραγωγή;', 'Did output really grow?'),
    s('Αλλάζουν μόνο οι ποσότητες', 'Only quantities change', { p_Qa1: 100, p_Qa2: 120, p_Qb1: 50, p_Qb2: 60, p_Pa1: 10, p_Pa2: 10, p_Pb1: 20, p_Pb2: 20 }, 'Πόσο θα διαφέρουν το ονομαστικό και το πραγματικό ΑΕΠ;', 'How far apart will nominal and real GDP be?'),
  ],
  labour: [
    s('Παύουν να ψάχνουν δουλειά', 'They stop looking for work', { p_E: 4000, p_U: 300 }, '200 χιλιάδες άνεργοι έπαψαν να ψάχνουν. Τι παθαίνει το ποσοστό ανεργίας;', '200 thousand stopped looking. What happens to the unemployment rate?'),
    s('Ίδιος μισθός, άλλες τιμές', 'Same wage, new prices', { p_I1: 100, p_I2: 125, p_W: 1000 }, 'Πόσα αγοράζει τώρα ο ίδιος μισθός;', 'How much does the same wage buy now?'),
  ],
  market: [
    s('Αυξάνεται η ζήτηση κατά 20%', 'Demand up by 20%', { p_sD: 20 }, 'Τι θα γίνει με την τιμή και την ποσότητα ισορροπίας;', 'What happens to the equilibrium price and quantity?'),
    s('Ανώτατη τιμή', 'A price ceiling', { p_P: 6 }, 'Έλλειμμα ή πλεόνασμα; Πόσες μονάδες;', 'A shortage or a surplus? How many units?'),
    s('Μειώνεται η προσφορά', 'Supply falls', { p_sS: -25 }, 'Προς τα πού κινείται το σημείο ισορροπίας;', 'Which way does the equilibrium point move?'),
  ],
  'greek-words': [
    s('Βασιλεύς: από πού βγαίνει το -έως;', 'βασιλεύς: where does -έως come from?', { word: 'n:βασιλεύς', way: 'fill' }, 'Σε ποιες πτώσεις το α της κατάληξης είναι μακρό;', 'In which cases is the α of the ending long?'),
    s('Πᾶς, πᾶσα, πᾶν', 'πᾶς, πᾶσα, πᾶν', { word: 'a:πᾶς' }, 'Πού τονίζεται η γενική πληθυντικού σε κάθε γένος;', 'Where is the accent of the genitive plural in each gender?'),
    s('Ανώμαλα παραθετικά', 'Irregular degrees', { word: 'a:ἀγαθός', degree: 'comp' }, 'Ποιοι τύποι του συγκριτικού έχουν και δεύτερη, συνηρημένη μορφή;', 'Which forms of the comparative have a second, contracted shape?'),
  ],
  'greek-verbs': [
    s('Συνηρημένο σε -έω', 'A contracted verb in -έω', { verb: 'ποιέω -ῶ', mood: 'opt' }, 'Ποιες δύο μορφές έχει ο ενικός της ευκτικής;', 'Which two shapes does the singular of the optative have?'),
    s('Μετοχή παθητικού αορίστου', 'The aorist passive participle', { verb: 'λύω', mood: 'ptc', tense: 'aor', voice: 'pass' }, 'Κατά ποια κλίση πάει το θηλυκό;', 'Which declension does the feminine follow?'),
    s('Συμπληρώστε το δίδωμι', 'Fill in δίδωμι', { verb: 'δίδωμι', way: 'fill' }, 'Πού βραχύνεται το θέμα του ενεστώτα;', 'Where does the present stem become short?'),
  ],
  'greek-read': [
    s('Μέλλοντας ή υποτακτική;', 'Future or subjunctive?', { form: 'λύσω' }, 'Τι σε μια πρόταση θα έδειχνε ποιο από τα δύο είναι;', 'What in a sentence would show which of the two it is?'),
    s('Μόνο ο τόνος αλλάζει', 'Only the accent differs', { form: 'βουλευσαι' }, 'Πόσοι διαφορετικοί τύποι έχουν αυτά τα γράμματα;', 'How many different forms have these letters?'),
  ],
  'latin-words': [
    s('Μια λέξη της γ΄ κλίσης', 'A third-declension noun', { word: 'n:rex', way: 'fill' }, 'Ποιες πτώσεις έχουν τον ίδιο τύπο;', 'Which cases share a form?'),
    s('Παραθετικά με άλλο θέμα', 'Irregular degrees', { word: 'a:bonus', degree: 'comp' }, 'Σε τι διαφέρει η κλίση του συγκριτικού από του θετικού;', 'How does the comparative decline differently from the positive?'),
    s('Αναφορική αντωνυμία', 'The relative pronoun', { word: 'p:qui' }, 'Από πού παίρνει το γένος και από πού την πτώση της μέσα στην πρόταση;', 'Where does it take its gender from, and where its case?'),
  ],
  'latin-verbs': [
    s('Παθητική υποτακτική', 'Passive subjunctive', { verb: 'amo', mood: 'subj', voice: 'pass' }, 'Πώς φτιάχνονται ο παρατατικός και ο υπερσυντέλικος;', 'How are the imperfect and the pluperfect built?'),
    s('Αποθετικό ρήμα', 'A deponent verb', { verb: 'sequor' }, 'Ποιοι τύποι του είναι ενεργητικοί στη μορφή;', 'Which of its forms are active in shape?'),
    s('Συμπληρώστε το sum', 'Fill in sum', { verb: 'sum', way: 'fill' }, 'Ποιος χρόνος σάς δυσκόλεψε;', 'Which tense was the hardest?'),
  ],
  'latin-read': [
    s('Τέσσερις πτώσεις, ένας τύπος', 'Four cases, one form', { form: 'puellae' }, 'Γράψτε μία πρόταση για κάθε πτώση.', 'Write one sentence for each case.'),
    s('Απαρέμφατο ή προστακτική;', 'Infinitive or imperative?', { form: 'laudare' }, 'Τι σε μια πρόταση θα έδειχνε ποιο από τα τρία είναι;', 'What in a sentence would show which of the three it is?'),
  ],
  'latin-turns': [
    s('Ενεργητική σε παθητική', 'Active to passive', { kind: 'passive', no: 3 }, 'Πότε το ποιητικό αίτιο παίρνει a ή ab και πότε όχι;', 'When does the agent take a or ab, and when not?'),
    s('Απόλυτη αφαιρετική', 'Ablative absolute', { kind: 'ablAbs', no: 2 }, 'Γιατί δεν γίνεται μετοχή συνημμένη;', 'Why can it not agree with a word of the main clause?'),
    s('Υποθετικός λόγος', 'A conditional', { kind: 'conditional', no: 4 }, 'Τι δηλώνει καθένα από τα τρία είδη;', 'What does each of the three kinds say?'),
  ],
  motion: [
    s('Φρενάρισμα', 'Braking', { x0: 0, v0: 20, a: -4, T: 5 }, 'Σε πόσα μέτρα σταματά; Και αν είχε διπλάσια ταχύτητα;', 'How many metres until it stops? And at twice the speed?'),
    s('Σταθερή ταχύτητα', 'Constant speed', { x0: -20, v0: 6, a: 0, T: 8 }, 'Πώς θα είναι τα δύο διαγράμματα;', 'What will the two graphs look like?'),
    s('Φεύγει και γυρίζει', 'There and back', { x0: 0, v0: 10, a: -2.5, T: 10 }, 'Πότε θα περάσει ξανά από την αρχή;', 'When does it pass the start again?'),
  ],
  projectile: [
    s('Οριζόντια βολή', 'Horizontal throw', { v0: 15, angle: 0, h: 20 }, 'Αν διπλασιάσουμε την ταχύτητα, αλλάζει ο χρόνος πτώσης;', 'If we double the speed, does the time of fall change?'),
    s('Πλάγια στις 45°', 'At 45°', { v0: 20, angle: 45, h: 0 }, 'Με ποια γωνία πάει πιο μακριά;', 'Which angle takes it furthest?'),
    s('Στη Σελήνη', 'On the Moon', { v0: 10, angle: 45, h: 0, planet: 'moon' }, 'Πόσες φορές πιο μακριά από ό,τι στη Γη;', 'How many times further than on Earth?'),
  ],
  freefall: [
    s('Από τα 45 μέτρα', 'From 45 metres', { h: 45, v0: 0, planet: 'earth' }, 'Πόσα μέτρα πέφτει στο πρώτο, στο δεύτερο και στο τρίτο δευτερόλεπτο;', 'How many metres does it fall in the first, the second and the third second?'),
    s('Δύο σώματα, δεκαπλάσια μάζα', 'Two bodies, ten times the mass', { h: 80, v0: 0, m: 1, twin: true, planet: 'earth' }, 'Ποιο θα φτάσει πρώτο στο έδαφος;', 'Which one reaches the ground first?'),
    s('Προς τα πάνω από το έδαφος', 'Straight up from the ground', { h: 0, v0: 20, planet: 'earth' }, 'Πόση είναι η ταχύτητα στο ψηλότερο σημείο; Και η επιτάχυνση;', 'What is the speed at the highest point? And the acceleration?'),
    s('Στη Σελήνη', 'On the Moon', { h: 20, v0: 0, planet: 'moon' }, 'Πόσες φορές περισσότερο χρόνο κάνει από ό,τι στη Γη;', 'How many times longer does it take than on Earth?'),
  ],
  incline: [
    s('Μόλις πριν γλιστρήσει', 'Just before it slides', { angle: 26, mus: 0.5, muk: 0.4 }, 'Σε ποια γωνία θα ξεκινήσει;', 'At which angle will it start?'),
    s('Χωρίς τριβή', 'No friction', { angle: 30, mus: 0, muk: 0 }, 'Εξαρτάται η επιτάχυνση από τη μάζα;', 'Does the acceleration depend on the mass?'),
  ],
  circuit: [
    s('Ίδιες αντιστάσεις παράλληλα', 'Equal resistors in parallel', { r1: 6, r2: 6, parallel: true }, 'Το ρεύμα θα γίνει μεγαλύτερο ή μικρότερο από ό,τι σε σειρά;', 'Will the current be larger or smaller than in series?'),
    s('Μεγάλη εσωτερική αντίσταση', 'Large internal resistance', { r: 4, r1: 4, r2: 4 }, 'Πόση τάση μένει στους πόλους;', 'How much voltage is left at the poles?'),
  ],
  'circuit-builder': [
    s('Δύο λάμπες σε σειρά', 'Two lamps in series', { parts: 'b 1,3 1,2 12 1;w 1,2 1,1 0;s 1,1 2,1 0 0;w 2,1 3,1 0;l 3,1 4,1 4;w 4,1 5,1 0;w 5,1 5,2 0;l 5,2 5,3 4;w 5,3 4,3 0;w 4,3 3,3 0;w 3,3 2,3 0;w 2,3 1,3 0' }, 'Αν καεί η μία λάμπα (αφαιρέστε την), τι γίνεται με την άλλη;', 'If one lamp burns out (remove it), what happens to the other?'),
    s('Δύο λάμπες παράλληλα', 'Two lamps in parallel', { parts: 'b 1,3 1,2 12 1;w 1,2 1,1 0;s 1,1 2,1 0 0;w 2,1 3,1 0;w 3,1 3,2 0;l 3,2 3,3 6;w 3,1 4,1 0;w 4,1 5,1 0;w 5,1 5,2 0;l 5,2 5,3 6;w 5,3 4,3 0;w 4,3 3,3 0;w 3,3 2,3 0;w 2,3 1,3 0' }, 'Θα φωτίζουν περισσότερο ή λιγότερο από ό,τι σε σειρά;', 'Will they be brighter or dimmer than in series?'),
    s('Δύο πηγές (Kirchhoff)', 'Two sources (Kirchhoff)', { parts: 'b 1,3 1,2 12 1;w 1,2 1,1 0;r 1,1 2,1 4;w 2,1 3,1 0;r 3,1 3,2 6;a 3,2 3,3 0;w 3,1 4,1 0;r 4,1 5,1 2;w 5,1 5,2 0;b 5,3 5,2 6 1;w 5,3 4,3 0;w 4,3 3,3 0;w 3,3 2,3 0;w 2,3 1,3 0' }, 'Προς τα πού κινείται το ρεύμα στη δεύτερη πηγή;', 'Which way does the current go through the second source?'),
    s('Άδειος πίνακας', 'Empty board', { parts: '' }),
  ],
  circular: [
    s('Διπλάσια ταχύτητα', 'Twice the speed', { r: 4, v: 16, m: 1, curve: 'v' }, 'Πόσες φορές μεγαλύτερη γίνεται η κεντρομόλος δύναμη σε σχέση με τα 8 m/s;', 'How many times larger is the centripetal force than at 8 m/s?'),
    s('Διπλάσια ακτίνα', 'Twice the radius', { r: 8, v: 8, m: 1, curve: 'r' }, 'Με την ίδια ταχύτητα, θα χρειάζεται μεγαλύτερη ή μικρότερη δύναμη από ό,τι στα 4 m;', 'At the same speed, does it need more or less force than at 4 m?'),
    s('Κόβεται το νήμα', 'The string breaks', { r: 4, v: 8, m: 1 }, 'Προς τα πού θα φύγει το σώμα μόλις κοπεί το νήμα;', 'Which way does the body go once the string is cut?'),
  ],
  orbit: [
    s('Διεθνής Διαστημικός Σταθμός', 'International Space Station', { h: 400, v: 7.7 }, 'Σε πόσα λεπτά κάνει έναν γύρο της Γης;', 'How many minutes for one turn round the Earth?'),
    s('Γεωστατικός δορυφόρος', 'Geostationary satellite', { h: 35800, v: 3.07 }, 'Γιατί φαίνεται ακίνητος στον ουρανό;', 'Why does it seem to stand still in the sky?'),
    s('Πολύ αργά', 'Too slow', { h: 1000, v: 5 }, 'Θα κάνει κύκλο ή θα πέσει;', 'Will it go round, or fall?'),
  ],
  gas: [
    s('Διπλασιασμός θερμοκρασίας', 'Twice the temperature', { T: 600, V: 25 }, 'Τι παθαίνει η πίεση σε σταθερό όγκο;', 'What happens to the pressure at constant volume?'),
    s('Ελαφριά μόρια', 'Light molecules', { gas: 'he' }, 'Κινούνται πιο γρήγορα ή πιο αργά από του αζώτου;', 'Do they move faster or slower than nitrogen?'),
  ],
  charges: [
    s('Δύο ίσα θετικά', 'Two equal positive', { set: '22,20,2;42,20,2', px: 32, py: 20 }, 'Πόση είναι η ένταση ακριβώς στη μέση;', 'How strong is the field exactly halfway?'),
    s('Άνισα φορτία', 'Unequal charges', { set: '20,20,4;42,20,-1', px: 55, py: 20 }, 'Πού μηδενίζεται η ένταση;', 'Where is the field zero?'),
    s('Τετράγωνο', 'Square', { set: '22,10,2;42,10,-2;42,30,2;22,30,-2', px: 32, py: 20 }, 'Τι ένταση έχει το κέντρο;', 'How strong is the field in the centre?'),
  ],
  magnetic: [
    s('Διπλάσια ταχύτητα', 'Twice the speed', { v: 200 }, 'Αλλάζει η ακτίνα; Αλλάζει η περίοδος;', 'Does the radius change? Does the period?'),
    s('Αρνητικό φορτίο', 'Negative charge', { plus: false }, 'Προς τα πού θα στρίψει;', 'Which way will it turn?'),
  ],
  induction: [
    s('Διπλάσια συχνότητα', 'Twice the frequency', { f: 1 }, 'Τι παθαίνει το πλάτος της τάσης;', 'What happens to the greatest voltage?'),
    s('Δίκτυο της ΔΕΗ σε αργή κίνηση', 'Like the mains, slowed down', { N: 400, B: 1.5, A: 500, f: 2, R: 50, playing: false }),
  ],
  carnot: [
    s('Σταθμός παραγωγής', 'Power station', { Th: 800, Tc: 300, ratio: 3 }, 'Ποια είναι η μέγιστη απόδοση;', 'What is the best possible efficiency?'),
    s('Κοντινές θερμοκρασίες', 'Close temperatures', { Th: 380, Tc: 320, ratio: 3 }, 'Γιατί το έργο είναι τόσο μικρό;', 'Why is the work so small?'),
  ],
  collision: [
    s('Ίσες μάζες, ελαστική', 'Equal masses, elastic', { m1: 1, m2: 1, u1: 4, u2: 0, e: 1 }, 'Με ποια ταχύτητα θα φύγει το καθένα;', 'How fast will each one leave?'),
    s('Πλαστική κρούση', 'They stick together', { m1: 2, m2: 1, u1: 3, u2: 0, e: 0 }, 'Πόση κινητική ενέργεια χάνεται;', 'How much kinetic energy is lost?'),
    s('Φορτηγό και μπαλάκι', 'Lorry and small ball', { m1: 10, m2: 1, u1: 3, u2: 0, e: 1 }, 'Πόσο γρήγορα μπορεί να φύγει το μπαλάκι;', 'How fast can the small ball leave?'),
  ],
  oscillation: [
    s('Τετραπλάσια μάζα', 'Four times the mass', { D: 40, m: 4 }, 'Πόσες φορές μεγαλώνει η περίοδος;', 'How many times longer is the period?'),
    s('Με απόσβεση', 'With damping', { b: 0.4, A: 0.2 }, 'Αλλάζει το πλάτος, η περίοδος ή και τα δύο;', 'Does the amplitude change, the period, or both?'),
  ],
  pendulum: [
    s('Τετραπλάσιο μήκος', 'Four times the length', { L: 4, a: 8, planet: 'earth' }, 'Πόσες φορές μεγαλώνει η περίοδος σε σχέση με το 1 m;', 'How many times longer is the period than with 1 m?'),
    s('Άλλη μάζα', 'Another mass', { L: 1, a: 8, m: 4, planet: 'earth' }, 'Θα αλλάξει η περίοδος;', 'Will the period change?'),
    s('Μεγάλη γωνία', 'A large angle', { L: 1, a: 70, planet: 'earth' }, 'Ισχύει ακόμη ο τύπος T = 2π√(L/g);', 'Does T = 2π√(L/g) still hold?'),
    s('Στη Σελήνη', 'On the Moon', { L: 1, a: 8, planet: 'moon' }, 'Θα αιωρείται πιο γρήγορα ή πιο αργά;', 'Will it swing faster or slower?'),
  ],
  doppler: [
    s('Ασθενοφόρο', 'Ambulance', { f: 700, vs: 30, vo: 0 }, 'Τι αλλάζει στον ήχο όταν μας προσπερνά;', 'What changes in the sound as it passes us?'),
    s('Σχεδόν με την ταχύτητα του ήχου', 'Nearly at the speed of sound', { f: 300, vs: 300, vo: 0 }, 'Τι παθαίνουν τα κύματα μπροστά;', 'What happens to the waves ahead?'),
  ],
  rolling: [
    s('Απότομη κλίση', 'Steep slope', { angle: 30, L: 8 }, 'Ποιο θα φτάσει πρώτο;', 'Which one arrives first?'),
    s('Ο δακτύλιος', 'The ring', { angle: 10, L: 5, body: 'ring' }, 'Πόσο μέρος της ενέργειάς του είναι στροφική;', 'What part of its energy is in turning?'),
  ],
  photoelectric: [
    s('Κόκκινο δυνατό φως', 'Bright red light', { l: 700, I: 10, metal: 'na' }, 'Θα βγουν ηλεκτρόνια αν το κάνουμε ακόμα πιο δυνατό;', 'Will electrons come out if we make it brighter still?'),
    s('Αμυδρό υπεριώδες', 'Dim ultraviolet', { l: 250, I: 1, metal: 'na' }, 'Πόση ενέργεια έχουν τα ηλεκτρόνια;', 'How much energy do the electrons have?'),
    s('Τάση αποκοπής', 'Stopping voltage', { l: 300, I: 5, metal: 'na', U: -1, graph: 'i' }, 'Σε ποια τάση μηδενίζεται το ρεύμα;', 'At which voltage does the current stop?'),
  ],
  waves: [
    s('Στάσιμο κύμα', 'Standing wave', { mode: 'two', L: 2 }, 'Ποια σημεία δεν κινούνται ποτέ;', 'Which points never move?'),
    s('Μεγάλη συχνότητα', 'High frequency', { mode: 'one', f: 1, L: 1 }, 'Πόσο γρήγορα ταξιδεύει;', 'How fast does it travel?'),
  ],
  refraction: [
    s('Από γυαλί σε αέρα', 'From glass to air', { from: 'glass', to: 'air', angle: 30 }, 'Σε ποια γωνία δεν βγαίνει πια φως;', 'At which angle does no light come out any more?'),
    s('Διαμάντι', 'Diamond', { from: 'diamond', to: 'air', angle: 20 }, 'Γιατί λάμπει τόσο;', 'Why does it sparkle so much?'),
  ],
  custom: [
    s('Φθίνουσα ταλάντωση', 'Damped oscillation', { mode: 'graph', f: 'a*exp(-b*x)*cos(w*x)', g: 'a*exp(-b*x)', p: 'a,3,0,5;b,0.3,0,2;w,4,0,10', from: 0, to: 10, x: 2 }, 'Ποιο γράμμα αλλάζει το πόσο γρήγορα σβήνει;', 'Which letter changes how fast it dies away?'),
    s('Κύκλος ή έλλειψη', 'Circle or ellipse', { mode: 'move', f: 'a*cos(w*t)', g: 'b*sin(w*t)', p: 'a,3,0,5;w,1,0,5;b,2,0,5', from: 0, to: 6.3 }, 'Πότε γίνεται κύκλος;', 'When is it a circle?'),
    s('Σχήματα Lissajous', 'Lissajous figures', { mode: 'move', f: 'sin(a*t)', g: 'sin(b*t)', p: 'a,3,1,8;b,2,1,8', from: 0, to: 6.3 }),
    s('Αύξηση πληθυσμού', 'Growing population', { mode: 'graph', f: 'k/(1 + a*exp(-r*x))', g: '', p: 'k,100,10,200;a,20,0,50;r,0.8,0,2', from: 0, to: 12, x: 4 }, 'Τι σημαίνει το k για τον πληθυσμό;', 'What does k mean for the population?'),
  ],
  'solution-check': [
    s('Λάθος στην ταυτότητα', 'A slip in the identity', solution('(x+3)^2 = x^2+15\nx^2+9 = x^2+15\n9 = 15\nαδύνατη'), 'Σε ποια γραμμή είναι το λάθος;', 'On which line is the mistake?'),
    s('Χαμένη λύση', 'A lost solution', solution('x^2 = 4x\nx = 4'), 'Ποια λύση χάθηκε και γιατί;', 'Which solution was lost, and why?'),
    s('Ρίζα που απορρίπτεται', 'A root to reject', solution('√(x+3) = x-3\nx+3 = (x-3)^2\nx^2-7x+6 = 0\nx = 1 ή x = 6'), 'Γιατί χρειάζεται επαλήθευση στο τέλος;', 'Why is a check needed at the end?'),
    s('Ανίσωση με αρνητικό', 'Inequality with a negative', solution('5-2x > 11\n-2x > 6\nx > -3'), 'Τι ξεχάστηκε στην τελευταία γραμμή;', 'What was forgotten on the last line?'),
    s('Παράγωγος γινομένου', 'Derivative of a product', solution("f(x) = x^2 e^x\nf'(x) = 2x e^x\nf'(x) = 0\nx = 0"), 'Ποιος κανόνας παραγώγισης χρειάζεται;', 'Which rule of differentiation is needed?'),
  ],
  'maths-studio': [
    s('x ln x: πλήρης μελέτη', 'x ln x: full study', { ...STUDY_START, f: 'x ln x' }, 'Πού έχει ελάχιστο και πόσο είναι;', 'Where is its minimum and how much is it?'),
    s('Ασύμπτωτες ρητής', 'Asymptotes of a fraction', { ...STUDY_START, f: '(x^2-3)/(x-2)' }, 'Ποιες ευθείες πλησιάζει η καμπύλη;', 'Which lines does the curve approach?'),
    s('Σημεία καμπής', 'Points of inflection', { ...STUDY_START, f: 'e^(-x^2)' }, 'Πού αλλάζει η κυρτότητα;', 'Where does the convexity change?'),
    s('Ανίσωση με πίνακα προσήμων', 'Inequality with a sign table', { ...STUDY_START, mode: 'signs', f: 'x^3-4x^2+x+6 > 0' }, 'Σε ποια διαστήματα αληθεύει;', 'On which intervals is it true?'),
    s('Εφαπτομένη από σημείο', 'Tangent through a point', { ...STUDY_START, mode: 'tangent', f: 'ln x', how: 'point', px: '0', py: '0' }, 'Σε ποιο σημείο ακουμπά την καμπύλη;', 'Where does it touch the curve?'),
    s('Εμβαδόν ανάμεσα σε δύο καμπύλες', 'Area between two curves', { ...STUDY_START, mode: 'area', f: 'x+2', g: 'x^2' }, 'Πού τέμνονται και πόσο είναι το εμβαδόν;', 'Where do they meet and how much is the area?'),
    s('Όριο με κανόνα De L’Hospital', 'Limit with De L’Hospital', { ...STUDY_START, mode: 'limit', f: '(e^x-1-x)/x^2', at: '0' }, 'Ποια απροσδιοριστία έχουμε;', 'Which indeterminate form is it?'),
  ],
  quadratic: [
    s('Χωρίς ρίζες', 'No roots', { a: 1, b: 2, c: 4 }, 'Τι πρόσημο έχει παντού;', 'What sign does it have everywhere?'),
    s('Διπλή ρίζα', 'Double root', { a: 1, b: -4, c: 4 }, 'Πού ακουμπά τον άξονα x;', 'Where does it touch the x axis?'),
    s('Ανοίγει προς τα κάτω', 'Opens downwards', { a: -1, b: 2, c: 3 }, 'Πού είναι θετικό;', 'Where is it positive?'),
  ],
  transform: [
    s('Μετατόπιση', 'Moved', { base: 'sq', a: 1, b: 1, c: 3, d: -2 }, 'Προς τα πού μετακινήθηκε;', 'Which way did it move?'),
    s('Ημίτονο', 'Sine', { base: 'sin', a: 2, b: 2, c: 0, d: 0 }, 'Ποιο είναι το πλάτος και ποια η περίοδος;', 'What are its amplitude and its period?'),
  ],
  'unit-circle': [
    s('Στις 150°', 'At 150°', { deg: 150 }, 'Ποιοι τριγωνομετρικοί αριθμοί είναι αρνητικοί;', 'Which trigonometric numbers are negative?'),
    s('Εφαπτομένη κοντά στις 90°', 'Tangent near 90°', { deg: 85, tan: true }, 'Τι παθαίνει η εφαπτομένη στις 90°;', 'What happens to the tangent at 90°?'),
  ],
  'linear-system': [
    s('Παράλληλες', 'Parallel', { a1: 1, b1: 2, c1: 4, a2: 2, b2: 4, c2: -6 }, 'Πόσες λύσεις έχει;', 'How many solutions does it have?'),
    s('Η ίδια ευθεία', 'The same line', { a1: 1, b1: -1, c1: 2, a2: 3, b2: -3, c2: 6 }, 'Πόσες λύσεις έχει;', 'How many solutions does it have?'),
    s('Μία λύση', 'One solution', { a1: 2, b1: 1, c1: 7, a2: 1, b2: -1, c2: -1 }, 'Λύστε το στο τετράδιο και μετά δείτε το.', 'Solve it on paper, then look.'),
  ],
  vectors: [
    s('Κάθετα', 'Perpendicular', { ax: 4, ay: 2, bx: -2, by: 4, show: 'dot' }, 'Πόσο είναι το εσωτερικό τους γινόμενο;', 'What is their inner product?'),
    s('Παράλληλα', 'Parallel', { ax: 2, ay: 1, bx: -4, by: -2, show: 'sum' }, 'Με ποιο κ γίνεται α·κ = β;', 'Which κ gives κ·α = β?'),
  ],
  progressions: [
    s('Ο θρύλος της σκακιέρας', 'The chessboard legend', { kind: 'geometric', a: 1, l: 2, n: 20, sums: true }, 'Πόσοι κόκκοι μαζεύονται σε 20 τετράγωνα;', 'How many grains on 20 squares?'),
    s('Άθροισμα απείρων όρων', 'Infinitely many terms', { kind: 'geometric', a: 8, l: 0.5, n: 10, sums: true }, 'Σε ποιον αριθμό πλησιάζει το άθροισμα;', 'Which number does the sum come close to?'),
    s('Περιττοί αριθμοί', 'Odd numbers', { kind: 'arithmetic', a: 1, d: 2, n: 10, sums: true }, 'Τι παρατηρείτε στα αθροίσματα;', 'What do you notice about the sums?'),
  ],
  conics: [
    s('Τροχιά πλανήτη', 'Path of a planet', { kind: 'ellipse', a: 6, b: 5 }, 'Πού βρίσκεται ο Ήλιος;', 'Where is the Sun?'),
    s('Παραβολή', 'Parabola', { kind: 'parabola', p: 4 }, 'Τι κοινό έχουν όλα τα σημεία της;', 'What do all its points have in common?'),
  ],
  probability: [
    s('Άθροισμα δύο ζαριών', 'Sum of two dice', { kind: 'two-dice', n: 0, watch: 7 }, 'Ποιο άθροισμα θα έρθει πιο συχνά;', 'Which sum will come most often?'),
    s('Κέρμα, 10 ρίψεις', 'Coin, 10 throws', { kind: 'coin', n: 10 }, 'Θα έρθουν ακριβώς 5 κορώνες;', 'Will there be exactly 5 heads?'),
  ],
  statistics: [
    s('Ομοιογενές δείγμα', 'Homogeneous sample', { data: '18 18 19 19 19 20 20 20 21 21 22', classes: 4 }),
    s('Μία ακραία τιμή', 'One extreme value', { data: '10 11 12 12 13 14 60', classes: 5 }, 'Ποιο αλλάζει περισσότερο, η μέση τιμή ή η διάμεσος;', 'Which moves more, the mean or the median?'),
  ],
  derivative: [
    s('Ακρότατο', 'Turning point', { f: 'x^3 - 3x', x0: 1, secant: false }, 'Πόση είναι η κλίση στο x = 1;', 'What is the slope at x = 1?'),
    s('Η παράγωγος της εκθετικής', 'The derivative of the exponential', { f: 'exp(x)', x0: 0, prime: true, secant: false }, 'Με τι μοιάζει η παράγωγος;', 'What does the derivative look like?'),
  ],
  integral: [
    s('Λίγα ορθογώνια', 'Few rectangles', { f: 'x^2', a: 0, b: 3, n: 4, kind: 'left' }, 'Το άθροισμα είναι μικρότερο ή μεγαλύτερο από το εμβαδόν;', 'Is the sum smaller or larger than the area?'),
    s('Μία περίοδος του ημιτόνου', 'One period of the sine', { f: 'sin(x)', a: 0, b: 6.28, n: 40, kind: 'mid' }, 'Γιατί βγαίνει περίπου μηδέν;', 'Why is it about zero?'),
  ],
  atom: [
    s('Ιόν νατρίου', 'Sodium ion', { p: 11, n: 12, e: 10 }, 'Με ποιο ευγενές αέριο μοιάζει;', 'Which noble gas does it look like?'),
    s('Άνθρακας-14', 'Carbon-14', { p: 6, n: 8, e: 6 }, 'Σε τι διαφέρει από τον άνθρακα-12;', 'How does it differ from carbon-12?'),
  ],
  organic: [
    s('Οινόπνευμα', 'Drinking alcohol', { family: 'alcohol', n: 2 }, 'Πώς ονομάζεται κατά IUPAC;', 'What is its systematic name?'),
    s('Υγραέριο (προπάνιο)', 'Propane', { family: 'alkane', n: 3 }, 'Πόσα mol O₂ χρειάζεται ένα mol για να καεί;', 'How many mol of O₂ does one mol need to burn?'),
    s('Ξίδι', 'Vinegar', { family: 'acid', n: 2 }, 'Ποια ομάδα το κάνει οξύ;', 'Which group makes it an acid?'),
  ],
  balance: [
    s('Σύνθεση αμμωνίας', 'Making ammonia', { r: 1, a: 1, b: 1, c: 1, d: 1 }),
    s('Καύση προπανίου', 'Burning propane', { r: 9, a: 1, b: 1, c: 1, d: 1 }),
  ],
  solution: [
    s('Διπλασιασμός όγκου', 'Twice the volume', { mode: 'dilute', c1: 2, v1: 200, w: 200 }, 'Πόση θα γίνει η συγκέντρωση;', 'What will the concentration be?'),
    s('Ανάμειξη ίσων όγκων', 'Equal volumes mixed', { mode: 'mix', c1: 1, v1: 200, c2: 3, v2: 200 }, 'Πόση θα γίνει η συγκέντρωση; Πότε ισχύει ο μέσος όρος;', 'What will the concentration be? When is it the average?'),
  ],
  calorimetry: [
    s('Στιγμιαία παγοκύστη', 'Instant cold pack', { salt: 'nh4no3', g: 15, w: 60, T0: 25 }, 'Θα ζεσταθεί ή θα κρυώσει;', 'Will it warm up or cool down?'),
    s('Καυστικό νάτριο', 'Caustic soda', { salt: 'naoh', g: 10, w: 100, T0: 20 }, 'Γιατί το ρίχνουμε λίγο λίγο;', 'Why do we add it a little at a time?'),
  ],
  rate: [
    s('Κρύο διάλυμα', 'Cold solution', { T: 278, c: 1, cat: false }, 'Θα τελειώσει πιο γρήγορα ή πιο αργά;', 'Will it finish sooner or later?'),
    s('Με καταλύτη', 'With a catalyst', { T: 298, c: 1, cat: true }, 'Αλλάζει η τελική ποσότητα;', 'Does the final amount change?'),
  ],
  equilibrium: [
    s('Μικρός όγκος', 'Small volume', { T: 320, V: 5 }, 'Προς τα πού μετατοπίζεται;', 'Which way does it shift?'),
    s('Θέρμανση', 'Heated', { T: 350, V: 10 }, 'Τι χρώμα θα πάρει;', 'What colour will it take?'),
  ],
  'equilibrium-table': [
    s('Ισομοριακό μείγμα', 'Equal amounts', { r: 'hi', n1: 1, n2: 1, n3: 0, V: 10, k: 14 }, 'Πόση είναι η απόδοση; Αλλάζει αν διπλασιάσετε τον όγκο;', 'What is the yield? Does it change when you double the volume?'),
    s('Και από τις δύο πλευρές', 'From both sides', { r: 'co', n1: 1, n2: 1, n3: 2, n4: 1, V: 10, k: 6 }, 'Προς τα πού θα πάει; Υπολογίστε πρώτα το Qc.', 'Which way will it go? Work out Qc first.'),
    s('Μόνο προϊόν', 'Product only', { r: 'no2', n1: 0, n2: 2, V: 10, k: 3 }, 'Μπορεί να ξεκινήσει η αντίδραση από τα δεξιά;', 'Can the reaction start from the right?'),
  ],
  'acid-table': [
    s('Μισή εξουδετέρωση', 'Half neutralised', { pair: 'acid', pk: 5, a: 'weak', ca: 0.2, va: 500, b: 'base', cb: 0.1, vb: 500 }, 'Γιατί το pH ισούται με το pKa;', 'Why does the pH equal the pKa?'),
    s('Πλήρης εξουδετέρωση', 'Fully neutralised', { pair: 'acid', pk: 5, a: 'weak', ca: 0.2, va: 500, b: 'base', cb: 0.2, vb: 500 }, 'Θα είναι ουδέτερο το διάλυμα;', 'Will the solution be neutral?'),
    s('Κοινό ιόν', 'Common ion', { pair: 'acid', pk: 5, a: 'acid', ca: 0.2, va: 500, b: 'weak', cb: 0.2, vb: 500 }, 'Πόσο ιοντίζεται το ασθενές οξύ δίπλα στο ισχυρό;', 'How far does the weak acid ionise next to the strong one?'),
    s('Όταν οι προσεγγίσεις δεν ισχύουν', 'When the approximations fail', { pair: 'acid', pk: 2, a: 'weak', ca: 0.05, va: 500, b: 'water', vb: 0 }, 'Πόσο απέχει το pH με και χωρίς προσεγγίσεις;', 'How far apart are the two values of the pH?'),
  ],
  buffer: [
    s('Μικρή προσθήκη βάσης', 'A little base', { acid: 0.1, salt: 0.1, V: 1, add: 10 }, 'Πόσο αλλάζει το pH στο νερό και πόσο στο ρυθμιστικό;', 'How far does the pH move in water and in the buffer?'),
    s('Πέρα από τα όριά του', 'Past its limit', { acid: 0.1, salt: 0.1, V: 1, add: 110 }, 'Γιατί δεν κρατά πια;', 'Why does it no longer hold?'),
  ],
  titration: [
    s('Ισχυρό οξύ', 'Strong acid', { acid: 'strong', ca: 0.1, va: 25, ind: 'btb' }, 'Πόσο θα είναι το pH στο ισοδύναμο σημείο;', 'What will the pH be at the equivalence point?'),
    s('Λάθος δείκτης', 'Wrong indicator', { acid: 'weak', ind: 'mo' }, 'Γιατί δεν κάνει αυτός ο δείκτης;', 'Why does this indicator not work?'),
  ],
  enzyme: [
    s('Πυρετός', 'Fever', { id: 'amylase', T: 42, axis: 'T' }, 'Δουλεύει καλύτερα ή χειρότερα από τους 37 °C;', 'Does it work better or worse than at 37 °C?'),
    s('Στο στομάχι', 'In the stomach', { id: 'amylase', ph: 2, axis: 'ph' }, 'Συνεχίζει η αμυλάση να δουλεύει εκεί;', 'Does amylase go on working there?'),
  ],
  osmosis: [
    s('Σε καθαρό σχεδόν νερό', 'In almost pure water', { c: 0.2, plant: false }, 'Τι θα πάθει το αιμοσφαίριο;', 'What will happen to the blood cell?'),
    s('Μαρούλι στο αλάτι', 'Lettuce in salt', { c: 2.5, plant: true }, 'Γιατί μαραίνεται η σαλάτα;', 'Why does a salad go limp?'),
  ],
  dna: [
    s('Δρεπανοκυτταρική αναιμία (μία βάση)', 'One base changed', { gene: 'CCATGGTACTTTGGAAAGGCTAACG' }, 'Τι αλλάζει στην πρωτεΐνη;', 'What changes in the protein?'),
  ],
  genetics: [
    s('Δύο φορείς', 'Two carriers', { mode: 'mono', m: 'Aa', f: 'Aa' }, 'Ποια είναι η πιθανότητα για παιδί με την ασθένεια;', 'What is the chance of a child with the illness?'),
    s('Αιμορροφιλία', 'Haemophilia', { mode: 'x', m: 'Aa', f: 'AY' }, 'Ποια παιδιά μπορεί να πάσχουν;', 'Which children can be ill?'),
    s('Διασταύρωση ελέγχου', 'Test cross', { mode: 'di', m: 'AaBb', f: 'aabb' }, 'Ποια αναλογία περιμένετε;', 'Which ratio do you expect?'),
    s('Ομάδες αίματος', 'Blood groups', { mode: 'blood', m: 'Ai', f: 'Bi' }, 'Ποιες ομάδες μπορεί να έχουν τα παιδιά;', 'Which groups can the children have?'),
    s('Θνησιγόνο αλληλόμορφο', 'Lethal allele', { mode: 'lethal', m: 'Aa', f: 'Aa' }, 'Γιατί η αναλογία δεν είναι 3 : 1;', 'Why is the ratio not 3 : 1?'),
    s('Δύο ασθένειες μαζί', 'Two illnesses at once', { mode: 'ax', m: 'AaDd', f: 'AaDY' }, 'Ποια είναι η πιθανότητα ένα παιδί να μην έχει καμία;', 'What is the chance that a child has neither?'),
  ],
  pedigree: [
    s('Υγιείς γονείς, κόρη που πάσχει', 'Healthy parents, ill daughter', { shape: 'c', sexes: '', ills: '001000', mode: 'AR', couple: 0 }, 'Πόσοι τρόποι κληρονομικότητας μένουν;', 'How many ways of inheritance are left?'),
    s('Υγιείς γονείς, γιος που πάσχει', 'Healthy parents, ill son', { shape: 'c', sexes: '', ills: '000100', mode: 'XR', couple: 0 }, 'Τι αλλάζει όταν πάσχει γιος και όχι κόρη;', 'What changes when a son is ill and not a daughter?'),
    s('Ο πατέρας και όλες οι κόρες', 'The father and all his daughters', { shape: 'c', sexes: '', ills: '101010', mode: 'XD', couple: 0 }, 'Αποδεικνύει το δέντρο ότι η ασθένεια είναι φυλοσύνδετη;', 'Does the tree prove that the illness is X-linked?'),
  ],
  culture: [
    s('Στο ψυγείο', 'In the fridge', { mode: 'closed', T: 5 }, 'Σταματά ή απλώς καθυστερεί;', 'Does it stop, or only slow down?'),
    s('Συνεχής καλλιέργεια', 'Continuous culture', { mode: 'open', T: 37 }, 'Γιατί δεν έρχεται η φάση θανάτου;', 'Why does the death phase never come?'),
  ],
  immunity: [
    s('Εμβόλιο και μετά λοίμωξη', 'Vaccine, then infection', { how: 'vaccine', second: 45 }, 'Θα αρρωστήσει;', 'Will this person fall ill?'),
    s('Ορός μετά από δάγκωμα φιδιού', 'Serum after a snake bite', { how: 'serum', second: 60 }, 'Προστατεύει και δύο μήνες μετά;', 'Does it still protect two months later?'),
  ],
  populations: [
    s('Χωρίς αλεπούδες', 'No foxes', { prey: 50, hunters: 0, room: 1 }, 'Μέχρι πού θα φτάσουν οι λαγοί;', 'How far will the hares go?'),
    s('Πολύ καλοί κυνηγοί', 'Very good hunters', { prey: 200, hunters: 40, hunt: 5 }, 'Ποιος κινδυνεύει περισσότερο;', 'Who is in more danger?'),
  ],
  selection: [
    s('Χωρίς αντιβιοτικό', 'No antibiotic', { start: 10, drug: false }, 'Θα αυξηθούν τα ανθεκτικά;', 'Will the resistant ones increase?'),
    s('Ισχυρή δόση', 'Strong dose', { start: 2, drug: true, dose: 90 }, 'Σε πόσες γενιές επικρατούν τα ανθεκτικά;', 'After how many generations do the resistant ones take over?'),
  ],
  logic: [
    s('Νόμος De Morgan', 'De Morgan’s law', { a: 'ΟΧΙ (Α Ή Β)', b: 'ΟΧΙ Α ΚΑΙ ΟΧΙ Β', row: 0 }, 'Είναι ισοδύναμες;', 'Are they equivalent?'),
    s('Προτεραιότητα', 'Which goes first?', { a: 'Α Ή Β ΚΑΙ Γ', b: '(Α Ή Β) ΚΑΙ Γ', row: 0 }, 'Σε ποιες γραμμές διαφέρουν;', 'In which rows do they differ?'),
  ],
  binary: [
    s('Το γράμμα A', 'The letter A', { n: 65, base: '2' }, 'Ποιοι διακόπτες είναι αναμμένοι;', 'Which switches are on?'),
    s('Ο μεγαλύτερος σε ένα byte', 'The largest in one byte', { n: 255, base: '16' }, 'Πώς γράφεται στο δεκαεξαδικό;', 'How is it written in hexadecimal?'),
  ],
  glossa: [
    s('Άσκηση: περνά το μάθημα;', 'Exercise: does the student pass?', { task: 'pass' }, 'Τι γίνεται όταν ο μέσος όρος είναι ακριβώς 10;', 'What happens when the average is exactly 10?'),
    s('Άσκηση: μέσος όρος άγνωστου πλήθους', 'Exercise: average of an unknown count', { task: 'mean' }, 'Τι πρέπει να γραφεί αν το πρώτο που δοθεί είναι 0;', 'What should be written if the first value is 0?'),
    s('Άσκηση: μέγιστο και θέση του σε πίνακα', 'Exercise: maximum and its position in an array', { task: 'max' }, 'Από ποια τιμή ξεκινά το μέγιστο; Τι γίνεται αν είναι όλοι αρνητικοί;', 'Which value should the maximum start from? What if they are all negative?'),
    s('Άσκηση: συνάρτηση ΜΚΔ', 'Exercise: function for the GCD', { task: 'gcd' }, 'Ποιες παραμέτρους παίρνει η συνάρτηση και τι επιστρέφει;', 'Which parameters does the function take and what does it give back?'),
    s('Φυσαλίδα, εντολή εντολή', 'Bubble sort, one command at a time', { task: 'ex-bubble', ran: true, at: 0 }, 'Πόσες αντιμεταθέσεις θα γίνουν;', 'How many swaps will there be?'),
  ],
  sorting: [
    s('Επιλογή αντί για φυσαλίδα', 'Selection instead of bubble', { kind: 'selection', n: 10 }, 'Ποια κάνει λιγότερες αντιμεταθέσεις;', 'Which one makes fewer swaps?'),
  ],
  tree: [
    s('Ταξινομημένοι αριθμοί', 'Sorted numbers', { keys: '10 20 30 40 50 60', walk: 'none', step: 0 }, 'Τι σχήμα θα έχει το δέντρο;', 'What shape will the tree have?'),
    s('Ενδοδιατεταγμένη διάσχιση', 'In-order walk', { keys: '50 30 70 20 40 60 80', walk: 'in', step: 0 }, 'Με ποια σειρά θα βγουν οι αριθμοί;', 'In which order will the numbers come out?'),
  ],
  search: [
    s('Μεγάλος πίνακας', 'Large array', { n: 31 }, 'Πόσα βήματα κάνει το πολύ η δυαδική;', 'At most how many steps does binary search need?'),
  ],
  stack: [
    s('Άδεια στοίβα και ουρά', 'Empty stack and queue', { stack: '', queue: '', front: 1, next: 1 }, 'Βάλτε 1, 2, 3. Ποιο βγαίνει πρώτο από την καθεμία;', 'Put in 1, 2, 3. Which comes out first from each?'),
  ],
};

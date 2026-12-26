/** «Από την ενεργητική στην παθητική σύνταξη», Λατινικά Γ΄ Λυκείου, 45 λεπτά. Every Latin form comes from the tables of shared/lang. */
import { seeded } from '../../shared/lab/models2';
import { conjugate, declineAdjective, declineNoun, type Gender, type Tense, type Voice } from '../../shared/lang/latin';
import { makeTurn, type Turn, type TurnKind } from '../../shared/lang/latinTurns';
import { ADJECTIVES, NOUNS, VERBS } from '../../shared/lang/latinWords';
import { shape, words, type Lesson } from './types';

const at = (point: string) => `latin/${point}`;
const AT = at('ablative');
const BLUE = '#4338ca', ORANGE = '#b45309', GREEN = '#047857', RED = '#be123c', GREY = '#475569', LINE = '#94a3b8';

/* ---------- Forms, from the tables ---------- */

const NOM = 0, ACC = 3, ABL = 5;
type Count = 0 | 1;
const find = <X,>(all: X[], is: (x: X) => boolean, name: string): X => { const x = all.find(is); if (!x) throw new Error(`Δεν υπάρχει στους πίνακες: ${name}`); return x; };
/** urbs, 0, ACC → urbem. */
export const noun = (nom: string, k: Count, c: number): string => declineNoun(find(NOUNS, (x) => x.nom === nom, nom))[k][c][0];
export const adjective = (nom: string, g: Gender, k: Count, c: number): string => declineAdjective(find(ADJECTIVES, (x) => x.nom[0] === nom, nom), g)[k][c][0];
/** The third person. `g` is for the participle. */
export const verb = (first: string, t: Tense, voice: Voice, k: Count, g: Gender = 'm'): string => conjugate(find(VERBS, (x) => x.pp[0] === first, first), 'ind', t, voice, g)[k ? 5 : 2][0];
/** Who acts, when it is a person: a or ab, and the ablative. */
export const agent = (nom: string, k: Count): string => { const w = noun(nom, k, ABL); return `${/^[aeiouh]/.test(w) ? 'ab' : 'a'} ${w}`; };
const cap = (s: string) => s[0].toUpperCase() + s.slice(1);

/** The sentence the experiment shows for a number: the same dice as in the page (client/src/components/lab/latin.tsx). */
export function sentence(kind: TurnKind, no: number): Turn {
  const next = seeded(no);
  for (let i = 0; i < 5; i++) next();
  return makeTurn({ int: (a, b) => a + Math.floor(next() * (b - a + 1)), pick: (xs) => xs[Math.floor(next() * xs.length)] }, kind);
}
const run = (name: string, kind: TurnKind, no: number, ask: string) => ({ name, kind, no, ask, turn: sentence(kind, no) });
export const RUNS = [
  run('Α. Ενεστώτας', 'passive', 50, 'Γράψτε την παθητική σύνταξη. Ποια λέξη είναι τώρα το υποκείμενο;'),
  run('Β. Παρακείμενος', 'passive', 74, 'Ποια μετοχή και ποιος τύπος του sum χρειάζονται;'),
  run('Γ. Υπερσυντέλικος', 'passive', 117, 'Τι γένος και τι αριθμό έχει το νέο υποκείμενο;'),
  run('Δ. Αντίστροφα', 'active', 142, 'Ποιος ενεργεί; Σε ποιον χρόνο είναι το ρήμα;'),
];

/** The sentence of the slides: the enemies and the city. */
export const SHOWN = {
  active: [cap(noun('hostis', 1, NOM)), noun('urbs', 0, ACC), verb('deleo', 'perf', 'act', 1)],
  passive: [cap(noun('urbs', 0, NOM)), agent('hostis', 1), verb('deleo', 'perf', 'pass', 0, 'f')],
};
/** Every tense of it: they did it, it was done by them. */
export const TENSES = ([['Ενεστώτας', 'pres'], ['Παρατατικός', 'impf'], ['Μέλλοντας', 'fut'], ['Παρακείμενος', 'perf'], ['Υπερσυντέλικος', 'plup'], ['Συντελ. μέλλοντας', 'futp']] as Array<[string, Tense]>)
  .map(([name, t]) => ({ name, t, act: verb('deleo', t, 'act', 1), pass: verb('deleo', t, 'pass', 0, 'f') }));
/** The worked example: an adjective goes along with its noun. */
export const EXAMPLE = {
  active: [cap(noun('imperator', 0, NOM)), adjective('bonus', 'm', 1, ACC), noun('miles', 1, ACC), verb('laudo', 'perf', 'act', 0)],
  passive: [cap(adjective('bonus', 'm', 1, NOM)), noun('miles', 1, NOM), agent('imperator', 0), verb('laudo', 'perf', 'pass', 1, 'm')],
};
/** What the questions use. */
export const ASKED = {
  before: { who: agent('hostis', 1), what: noun('bellum', 0, ABL), agree: verb('scribo', 'pres', 'pass', 1), tense: `${cap(noun('urbs', 0, NOM))} ${agent('hostis', 1)} ${verb('deleo', 'perf', 'pass', 0, 'f')}` },
  after: { who: agent('consul', 0), what: noun('metus', 0, ABL), agree: verb('mitto', 'pres', 'pass', 0), tense: `${cap(noun('rex', 0, NOM))} ${noun('exercitus', 0, ACC)} ${verb('duco', 'perf', 'act', 0)}` },
};

/* ---------- Drawings ---------- */

const COLOR = { who: ORANGE, whom: BLUE, verb: RED };
/** A word in its frame. */
const card = (x: number, y: number, w: number, text: string, under: string, color: string) => [
  shape('rect', x, y, x + w, y + 62, color, '#ffffff'), words(x + 18, y + 13, text, 30, { bold: true, color }), words(x + 4, y + 70, under, 22, { color: GREY }),
];

export const LATIN_PASSIVE: Lesson = {
  id: 'latin-passive',
  title: 'Από την ενεργητική στην παθητική σύνταξη',
  subjectIds: ['C-2073'],
  ref: AT,
  topic: 'Παθητική σύνταξη στα Λατινικά',
  minutes: 45,
  goals: [
    'Μετατρέπουν μια πρόταση από την ενεργητική στην παθητική σύνταξη και αντίστροφα, με σταθερή σειρά βημάτων.',
    'Ξεχωρίζουν το έμψυχο ποιητικό αίτιο (a/ab και αφαιρετική) από το άψυχο (σκέτη αφαιρετική).',
    'Συμφωνούν το ρήμα με το νέο υποκείμενο: στον αριθμό και, στους συντελεσμένους χρόνους, στο γένος της μετοχής.',
    'Αναγνωρίζουν ότι ο τύπος «μετοχή + est» είναι παρακείμενος, όχι ενεστώτας.',
  ],
  needs: ['Κλίση ουσιαστικών: ονομαστική, αιτιατική, αφαιρετική', 'Οριστική ενεργητικής και παθητικής φωνής', 'Μετοχή παθητικού παρακειμένου', 'Υποκείμενο, αντικείμενο, ποιητικό αίτιο'],
  parts: [
    {
      key: 'predict', kind: 'recall', title: 'Πρόβλεψη: τι αλλάζει στην πρόταση;', minutes: 5, optional: false,
      page: { title: 'Τι αλλάζει στην πρόταση;', draw: () => [
        words(80, 50, 'Ίδιο γεγονός, άλλο υποκείμενο. Τι αλλάζει;', 44, { bold: true }),
        words(80, 120, 'Από «ποιος κάνει κάτι» σε «ποιος το παθαίνει».', 28, { color: GREY }),
        words(80, 205, '1', 34, { bold: true, color: ORANGE }), words(140, 207, 'Από ποιον; Από τι;', 30, { bold: true, color: ORANGE }),
        words(140, 262, `Urbs __________ ${verb('deleo', 'pres', 'pass', 0)}.`, 36), words(960, 245, 'Η πόλη καταστρέφεται', 28), words(960, 283, 'από τους εχθρούς · από τον πόλεμο.', 28),
        shape('line', 80, 350, 1520, 350, LINE, undefined, 2),
        words(80, 385, '2', 34, { bold: true, color: BLUE }), words(140, 387, 'Με ποιον συμφωνεί το ρήμα;', 30, { bold: true, color: BLUE }),
        words(140, 442, `${cap(noun('poeta', 0, NOM))} ${noun('liber', 1, ACC)} ${verb('scribo', 'pres', 'act', 0)}.`, 36), shape('arrow', 540, 466, 610, 466, GREY), words(640, 442, `${cap(noun('liber', 1, NOM))} ${agent('poeta', 0)} __________.`, 36),
        words(140, 497, 'Ο ποιητής γράφει βιβλία.', 26, { color: GREY }), words(640, 497, 'Τα βιβλία γράφονται από τον ποιητή.', 26, { color: GREY }),
        shape('line', 80, 555, 1520, 555, LINE, undefined, 2),
        words(80, 590, '3', 34, { bold: true, color: RED }), words(140, 592, 'Ποιος χρόνος;', 30, { bold: true, color: RED }),
        words(140, 647, `${SHOWN.active.join(' ')}.`, 36), shape('arrow', 640, 671, 710, 671, GREY), words(740, 647, `${SHOWN.passive.slice(0, 2).join(' ')} __________.`, 36),
        words(140, 702, 'Οι εχθροί κατέστρεψαν την πόλη.', 26, { color: GREY }), words(740, 702, 'Η πόλη καταστράφηκε από τους εχθρούς.', 26, { color: GREY }),
      ] },
      say: [
        'Πείτε: «Δεν βαθμολογείται. Θέλω να δω τι θυμάστε πριν το δουλέψουμε».',
        'Διαβάστε τις προτάσεις δυνατά και πείτε τι σημαίνουν. Το λεξιλόγιο δεν είναι το θέμα σήμερα.',
        'Στείλτε τις τρεις ερωτήσεις και δώστε τρία λεπτά, χωρίς συζήτηση.',
        'Συχνές ιδέες: «το ποιητικό αίτιο θέλει πάντα a ή ab» στο 1, «ο ποιητής είναι ένας, άρα ενικός» στο 2, «έχει est, άρα ενεστώτας» στο 3.',
      ],
      quiz: { title: 'Πρόβλεψη: παθητική σύνταξη', guess: true, questions: [
        { id: 'lesson-latin-passive-1', pair: 'Έμψυχο και άψυχο ποιητικό αίτιο', at: AT, ask: '«Urbs ___ deletur»: η πόλη καταστρέφεται. Πώς λέμε «από τους εχθρούς» και πώς «από τον πόλεμο»; (hostis, bellum)',
          options: [`${ASKED.before.who} και ${ASKED.before.what}`, 'ab hostibus και a bello', 'hostibus και bello', 'hostibus και a bello'],
          how: 'Οι εχθροί είναι έμψυχο ποιητικό αίτιο: a ή ab με αφαιρετική. Ο πόλεμος είναι άψυχο: σκέτη αφαιρετική. Στα ελληνικά λέμε «από» και στα δύο, γι’ αυτό μπερδεύονται.' },
        { id: 'lesson-latin-passive-2', pair: 'Συμφωνία με το νέο υποκείμενο', at: at('pass-present'), ask: '«Poeta libros scribit.» Συμπληρώστε την παθητική σύνταξη: «Libri a poeta ___.»',
          options: [ASKED.before.agree, 'scribitur', 'scribunt', 'scribentur'],
          how: 'Υποκείμενο είναι τώρα τα βιβλία: libri, πληθυντικός. Το scribitur θα συμφωνούσε με τον ποιητή, που δεν είναι πια υποκείμενο. Το scribunt είναι ενεργητικό και το scribentur μέλλοντας.' },
        { id: 'lesson-latin-passive-3', pair: 'Μετοχή + est: ποιος χρόνος;', at: at('pass-perfect'), ask: '«Hostes urbem deleverunt.» Ποια είναι η παθητική σύνταξη στον ίδιο χρόνο;',
          options: [`${ASKED.before.tense}.`, 'Urbs ab hostibus deletur.', 'Urbs ab hostibus deleta erat.', 'Urbs ab hostibus delebatur.'],
          how: 'Το deleverunt είναι παρακείμενος. Ο παθητικός παρακείμενος σχηματίζεται με τη μετοχή και το est: deleta est. Το deletur είναι ενεστώτας, το delebatur παρατατικός και το deleta erat υπερσυντέλικος.' },
      ] },
    },
    {
      key: 'observe', kind: 'lab', title: 'Μετατροπές στο πείραμα', minutes: 10, optional: false, lab: 'latin-turns',
      runs: RUNS.map((r) => ({ name: r.name, v: { kind: r.kind, no: r.no, said: '', shown: true, _ask: r.ask, _hide: true } })),
      page: { title: 'Τι αλλάζει κάθε φορά;', draw: () => [
        words(40, 60, 'Τι αλλάζει κάθε φορά;', 36, { bold: true }),
        words(40, 120, 'Γράψτε την απάντηση στο τετράδιο.', 24, { color: GREY }),
        words(98, 180, 'υποκείμενο', 22, { bold: true, color: BLUE }), words(248, 180, 'a / ab', 22, { bold: true, color: ORANGE }), words(350, 180, 'ρήμα', 22, { bold: true, color: RED }),
        ...RUNS.flatMap((r, i) => [words(48, 238 + i * 66, r.name[0], 28, { bold: true }), shape('line', 40, 220 + i * 66, 480, 220 + i * 66, LINE, undefined, 2)]),
        shape('line', 40, 484, 480, 484, LINE, undefined, 2),
        ...[86, 236, 338].map((x) => shape('line', x, 175, x, 484, LINE, undefined, 2)),
        words(40, 515, 'Ποιος όρος έγινε', 26, { color: BLUE }), words(40, 550, 'υποκείμενο;', 26, { color: BLUE }),
        words(40, 610, 'Άλλαξε ο χρόνος;', 26, { color: RED }), words(40, 645, 'Άλλαξε ο αριθμός;', 26, { color: RED }),
      ] },
      say: [
        'Τα κουμπιά Α έως Δ ανοίγουν τις δοκιμές με την απάντηση κρυμμένη. Δώστε ένα λεπτό στο τετράδιο, γράψτε την πρόταση που σας λέει ένας μαθητής στο πεδίο «Η απάντησή σας» και διαβάστε τι λέει το πείραμα. Μετά πατήστε «Εμφάνιση αποτελεσμάτων» για την απάντηση και τα βήματα.',
        `Οι απαντήσεις: ${RUNS.map((r) => `${r.name[0]} ${r.turn.want[0]}`).join(' ')}`,
        'Στην Α αλλάζει ο αριθμός: ένας φίλος, πολλά κορίτσια. Στη Β το αντίθετο: πολλοί στρατιώτες, μία πόλη, άρα και η μετοχή σε θηλυκό ενικό.',
        'Στη Γ το castra είναι ουδέτερο και έχει μόνο πληθυντικό: η ονομαστική είναι ίδια με την αιτιατική, αλλά η σύνταξη άλλαξε. Μεταφράζουμε «το στρατόπεδο», το ρήμα όμως μένει στον πληθυντικό.',
        'Στη Δ ρωτήστε πρώτα «Ποιος έκανε την πράξη;». Το ρήμα έρχεται σε ενικό, γιατί ο ύπατος είναι ένας, και μένει παρακείμενος.',
        'Το πείραμα δέχεται τις λέξεις με όποια σειρά. Φτιάχνει προτάσεις μόνο με έμψυχο ποιητικό αίτιο: το άψυχο το δουλεύετε στην επόμενη διαφάνεια.',
      ],
    },
    {
      key: 'explain', kind: 'teach', title: 'Τα βήματα της μετατροπής', minutes: 12, optional: false,
      page: { title: 'Τα βήματα της μετατροπής', draw: () => {
        const [who, whom, does] = SHOWN.active, [subject, by, done] = SHOWN.passive;
        return [
          words(80, 40, 'Τα βήματα της μετατροπής', 42, { bold: true }),
          ...card(80, 120, 190, who, 'υποκείμενο', COLOR.who), ...card(330, 120, 190, whom, 'αντικείμενο', COLOR.whom), ...card(580, 120, 230, does, 'παρακείμενος', COLOR.verb),
          shape('arrow', 400, 228, 200, 312, COLOR.whom), shape('arrow', 200, 228, 400, 312, COLOR.who), shape('arrow', 695, 228, 695, 312, COLOR.verb),
          ...card(80, 325, 190, subject, 'υποκείμενο', COLOR.whom), ...card(330, 325, 210, by, 'ποιητικό αίτιο', COLOR.who), ...card(580, 325, 230, done, 'παρακείμενος', COLOR.verb),
          words(80, 465, '1. Αντικείμενο → υποκείμενο, σε ονομαστική.', 27, { color: BLUE }),
          words(80, 510, '2. Υποκείμενο → ποιητικό αίτιο:', 27, { color: ORANGE }),
          words(120, 552, `έμψυχο: a / ab + αφαιρετική`, 26), words(530, 552, agent('hostis', 1), 26, { bold: true, color: ORANGE }),
          words(120, 592, 'άψυχο: σκέτη αφαιρετική', 26), words(530, 592, noun('bellum', 0, ABL), 26, { bold: true, color: ORANGE }),
          words(80, 640, '3. Ρήμα: ίδιος χρόνος και έγκλιση, παθητική φωνή,', 27, { color: RED }), words(120, 678, 'πρόσωπο και αριθμός του νέου υποκειμένου.', 27, { color: RED }),
          words(80, 740, 'a μόνο πριν από σύμφωνο, ab πριν από φωνήεν ή h.', 26, { color: GREY }), words(80, 780, 'Οι άλλοι όροι της πρότασης μένουν όπως είναι.', 26, { color: GREY }),
          // The six tenses.
          words(900, 60, 'χρόνος', 24, { bold: true, color: GREY }), words(1135, 62, `${who} ${whom} …`, 22, { bold: true, color: GREY }), words(1335, 62, `${subject} ${by} …`, 22, { bold: true, color: GREY }),
          ...TENSES.flatMap((t, i) => { const y = 115 + i * 62 + (i > 2 ? 50 : 0); return [words(900, y + 2, t.name, 24), words(1135, y, t.act, 27), words(1335, y, t.pass, 27, { bold: true, color: RED }), shape('line', 890, y - 14, 1550, y - 14, LINE, undefined, 2)]; }),
          words(900, 304, 'Συντελεσμένοι χρόνοι: μετοχή + sum', 26, { bold: true, color: GREEN }),
          words(900, 580, 'Η μετοχή συμφωνεί με το υποκείμενο:', 27, { bold: true }),
          words(900, 625, `${cap(noun('miles', 0, NOM))} ${verb('laudo', 'perf', 'pass', 0, 'm')}.`, 27), words(1240, 625, `${cap(noun('miles', 1, NOM))} ${verb('laudo', 'perf', 'pass', 1, 'm')}.`, 27),
          words(900, 668, `${cap(noun('puella', 0, NOM))} ${verb('laudo', 'perf', 'pass', 0, 'f')}.`, 27), words(1240, 668, `${cap(noun('puella', 1, NOM))} ${verb('laudo', 'perf', 'pass', 1, 'f')}.`, 27),
          words(900, 711, `${cap(noun('donum', 0, NOM))} ${verb('laudo', 'perf', 'pass', 0, 'n')}.`, 27), words(1240, 711, `${cap(noun('donum', 1, NOM))} ${verb('laudo', 'perf', 'pass', 1, 'n')}.`, 27),
          words(900, 775, `${verb('laudo', 'perf', 'pass', 0, 'm')}: «επαινέθηκε», όχι «επαινείται».`, 27, { color: RED }),
        ];
      } },
      say: [
        'Ξεκινήστε από τον πίνακα της τάξης: «Ποιος όρος της πρώτης πρότασης έγινε υποκείμενο κάθε φορά;». Μετά γράψτε τα τρία βήματα.',
        'Έμψυχο ή άψυχο: δουλέψτε προφορικά το «από τους εχθρούς» και το «από τον πόλεμο». Στα ελληνικά το «από» δεν ξεχωρίζει τα δύο, στα λατινικά η πρόθεση ναι.',
        'Για το «μετοχή + est»: το est είναι ενεστώτας του sum, ολόκληρος ο τύπος όμως είναι παρακείμενος. Για το «επαινείται» υπάρχει ο μονολεκτικός τύπος laudatur.',
        'Δείξτε ότι οι τρεις πρώτοι χρόνοι έχουν μία λέξη και οι τρεις συντελεσμένοι δύο. Στους συντελεσμένους αλλάζει το γένος της μετοχής, στους άλλους δεν υπάρχει γένος.',
        'Αν ρωτήσουν: τα αποθετικά ρήματα (sequor, hortor) έχουν ήδη παθητικούς τύπους με ενεργητική σημασία και δεν μετατρέπονται έτσι. Στην παθητική περιφραστική συζυγία το πρόσωπο που ενεργεί μπαίνει σε δοτική: είναι άλλο μάθημα.',
        'Αν το άψυχο είναι το εργαλείο που κρατά κάποιος (gladio), το λέμε αφαιρετική του οργάνου. Αρκεί να ρωτήσουν: «Προκαλεί το ίδιο την πράξη ή το χρησιμοποιεί κάποιος;».',
      ],
    },
    {
      key: 'example', kind: 'example', title: 'Λυμένο παράδειγμα: και το επίθετο;', minutes: 5, optional: true,
      page: { title: 'Παράδειγμα: και το επίθετο;', draw: () => {
        const [who, good, whom, does] = EXAMPLE.active, [goodNow, subject, by, done] = EXAMPLE.passive;
        return [
          words(80, 50, 'Παράδειγμα: και το επίθετο;', 42, { bold: true }),
          words(80, 130, 'Να μετατραπεί η σύνταξη σε παθητική:', 28),
          words(80, 180, `${EXAMPLE.active.join(' ')}.`, 40, { bold: true }), words(80, 240, 'Ο στρατηγός επαίνεσε τους καλούς στρατιώτες.', 26, { color: GREY }),
          words(80, 315, '1. Το αντικείμενο γίνεται υποκείμενο, μαζί με το επίθετό του', 30, { bold: true, color: BLUE }),
          words(120, 362, `${good} ${whom}`, 32), shape('arrow', 390, 383, 460, 383, GREY), words(490, 362, `${goodNow} ${subject}`, 32, { bold: true, color: BLUE }), words(790, 366, 'ονομαστική πληθυντικού', 26, { color: GREY }),
          words(80, 435, '2. Το υποκείμενο γίνεται ποιητικό αίτιο', 30, { bold: true, color: ORANGE }),
          words(120, 482, who, 32), shape('arrow', 390, 503, 460, 503, GREY), words(490, 482, by, 32, { bold: true, color: ORANGE }), words(790, 486, 'έμψυχο, και αρχίζει από φωνήεν: ab', 26, { color: GREY }),
          words(80, 555, '3. Το ρήμα μένει παρακείμενος', 30, { bold: true, color: RED }),
          words(120, 602, does, 32), shape('arrow', 390, 623, 460, 623, GREY), words(490, 602, done, 32, { bold: true, color: RED }), words(790, 606, 'γ΄ πληθυντικό, μετοχή σε αρσενικό', 26, { color: GREY }),
          words(80, 695, `${EXAMPLE.passive.join(' ')}.`, 40, { bold: true, color: GREEN }), words(80, 755, 'Οι καλοί στρατιώτες επαινέθηκαν από τον στρατηγό.', 26, { color: GREY }),
        ];
      } },
      say: [
        'Ρωτήστε πρώτα: «Σε ποιον ανήκει το bonos;». Ό,τι προσδιορίζει το αντικείμενο ακολουθεί το αντικείμενο.',
        'Αφήστε την τάξη να γράψει μόνη της το ρήμα πριν δείξετε το τρίτο βήμα.',
        `Συνηθισμένα λάθη: το επίθετο μένει bonos, το ρήμα γίνεται laudatus est επειδή ο στρατηγός είναι ένας, ή laudantur επειδή το sunt μοιάζει με ενεστώτα.`,
        'Για επιβεβαίωση κάντε και την αντίστροφη πορεία: από την παθητική πρέπει να βγει η αρχική πρόταση.',
      ],
    },
    {
      key: 'practice', kind: 'groups', title: 'Ασκήσεις σε ομάδες', minutes: 7, optional: false,
      page: { title: 'Ασκήσεις σε ομάδες', draw: () => [
        words(80, 60, 'Ασκήσεις σε ομάδες', 44, { bold: true }),
        words(80, 170, '1. Βρείτε ρήμα, υποκείμενο, αντικείμενο. Τι σημαίνει η πρόταση;', 32),
        words(80, 250, '2. Ποιος είναι ο χρόνος; Γράψτε τον πριν αλλάξετε το ρήμα.', 32),
        words(80, 330, '3. Ποιητικό αίτιο: έμψυχο ή άψυχο; a ή ab;', 32),
        words(80, 410, '4. Έλεγχος: το ρήμα συμφωνεί με το νέο υποκείμενο; Και η μετοχή;', 32),
        words(80, 530, 'Εξηγήστε ο ένας στον άλλον πριν ζητήσετε βοήθεια.', 28, { color: GREY }),
      ] },
      say: [
        'Οι ομάδες προτείνονται από τις απαντήσεις στην πρόβλεψη. Αλλάξτε ό,τι θέλετε πριν τις δώσετε.',
        'Οι ασκήσεις είναι από την ενότητα «Χρήσεις της αφαιρετικής». Τα «Βασικά» έχουν μόνο χρήσεις της αφαιρετικής, χωρίς μετατροπή. Για μετατροπές διαλέξτε «Μεσαίο» ή «Πιο δύσκολο».',
        'Περάστε πρώτα από την ομάδα που δυσκολεύτηκε: ζητήστε να πουν στα ελληνικά ποιος κάνει την πράξη και ποιος την παθαίνει.',
        'Σε όποιον τελειώσει: «Αλλάξτε τον χρόνο της πρότασής σας σε υπερσυντέλικο και στις δύο συντάξεις».',
      ],
    },
    {
      key: 'after', kind: 'check', title: 'Τι άλλαξε από την πρόβλεψη;', minutes: 4, optional: false,
      page: { title: 'Τι άλλαξε;', draw: () => [
        words(80, 60, 'Τι άλλαξε από την πρόβλεψη;', 44, { bold: true }),
        words(80, 170, 'Τρεις ερωτήσεις, ο καθένας μόνος του.', 32),
        words(80, 250, 'Μετά: ποια απάντησή σας άλλαξε από την αρχή του μαθήματος, και γιατί;', 32, { color: BLUE }),
      ] },
      say: [
        'Ίδιες ιδέες με την πρόβλεψη, άλλες προτάσεις. Ο καθένας μόνος του.',
        'Μόλις απαντήσουν, δείτε εδώ πόσοι απάντησαν σωστά πριν και πόσοι μετά, και δείξτε τις σωστές απαντήσεις.',
        'Αν σε κάποια ιδέα δεν άλλαξε τίποτα, ξεκινήστε από εκεί το επόμενο μάθημα.',
      ],
      quiz: { title: 'Έλεγχος: παθητική σύνταξη', questions: [
        { id: 'lesson-latin-passive-4', pair: 'Έμψυχο και άψυχο ποιητικό αίτιο', at: AT, ask: '«Milites ___ moventur»: οι στρατιώτες παρακινούνται. Πώς λέμε «από τον ύπατο» και πώς «από τον φόβο»; (consul, metus)',
          options: [`${ASKED.after.who} και ${ASKED.after.what}`, 'a consule και a metu', 'consule και metu', 'consule και a metu'],
          how: 'Ο ύπατος είναι έμψυχο ποιητικό αίτιο: a με αφαιρετική, a consule. Ο φόβος είναι άψυχο: σκέτη αφαιρετική, metu.' },
        { id: 'lesson-latin-passive-5', pair: 'Συμφωνία με το νέο υποκείμενο', at: at('pass-present'), ask: '«Consules legatum mittunt.» Συμπληρώστε την παθητική σύνταξη: «Legatus a consulibus ___.»',
          options: [ASKED.after.agree, 'mittuntur', 'mittit', 'mittetur'],
          how: 'Υποκείμενο είναι τώρα ο πρεσβευτής: legatus, ενικός. Το mittuntur θα συμφωνούσε με τους υπάτους. Το mittit είναι ενεργητικό και το mittetur μέλλοντας.' },
        { id: 'lesson-latin-passive-6', pair: 'Μετοχή + est: ποιος χρόνος;', at: at('pass-perfect'), ask: '«Exercitus a rege ductus est.» Ποια είναι η ενεργητική σύνταξη στον ίδιο χρόνο;',
          options: [`${ASKED.after.tense}.`, 'Rex exercitum ducit.', 'Rex exercitum duxerat.', 'Rex exercitum ducebat.'],
          how: 'Το ductus est είναι παρακείμενος, άρα duxit. Στο ducit αντιστοιχεί το ducitur, στο duxerat το ductus erat και στο ducebat το ducebatur.' },
      ] },
    },
    {
      key: 'close', kind: 'close', title: 'Σύνοψη και εργασία για το σπίτι', minutes: 2, optional: false,
      page: { title: 'Σύνοψη', draw: () => [
        words(80, 60, 'Τι κρατάμε', 44, { bold: true }),
        words(80, 160, '1. Το αντικείμενο γίνεται υποκείμενο και το ρήμα συμφωνεί με αυτό.', 32, { color: BLUE }),
        words(80, 240, '2. Ποιητικό αίτιο: έμψυχο με a / ab και αφαιρετική, άψυχο με σκέτη αφαιρετική.', 32, { color: ORANGE }),
        words(80, 320, '3. Ο χρόνος δεν αλλάζει. Μετοχή + est: παρακείμενος, όχι ενεστώτας.', 32, { color: RED }),
        words(80, 400, '4. Στους συντελεσμένους χρόνους η μετοχή παίρνει γένος και αριθμό από το υποκείμενο.', 32, { color: GREEN }),
        words(80, 520, 'Για το σπίτι: οι ασκήσεις που θα σας στείλω.', 28, { color: GREY }),
      ] },
      say: [
        `Ζητήστε από έναν μαθητή να πει τη διαφορά ανάμεσα στο ${verb('deleo', 'pres', 'pass', 0)} και στο ${verb('deleo', 'perf', 'pass', 0, 'f')}.`,
        'Με το κουμπί φτιάχνετε την εργασία από τις ερωτήσεις της ενότητας «Χρήσεις της αφαιρετικής», χωρίς χρονόμετρο, και αντιγράφετε τον σύνδεσμο για την τάξη. Έχει μετατροπές και άλλες χρήσεις της αφαιρετικής.',
      ],
    },
  ],
};

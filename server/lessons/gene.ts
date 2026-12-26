/** «Από το γονίδιο στο πεπτίδιο», Βιολογία Γ΄ Λυκείου, 45 λεπτά. Every sequence is read by the experiment's own model. */
import { AMINO, express, mutationKind } from '../../shared/lab/models';
import type { BoardElement } from '../../shared/types';
import { shape, words, type Lesson } from './types';

const AT = '2407/2', CHANGES = '2407/6';
const BLUE = '#4338ca', ORANGE = '#b45309', GREEN = '#047857', RED = '#be123c', GREY = '#475569', LINE = '#94a3b8';
const BASE: Record<string, string> = { A: '#fde68a', T: '#fecdd3', U: '#fecdd3', G: '#bbf7d0', C: '#bfdbfe' };

/** The gene of every trial: the coding strand, 5΄→3΄. */
export const GENE = 'CCATGGAGCTTTGGAAAGGCTAACG';
/** The same gene with the base at a place (from 1) put in place of the one there. */
export const swapped = (gene: string, at: number, base: string): string => gene.slice(0, at - 1) + base + gene.slice(at);
/** What a coding strand gives: mRNA, codons up to the stop, amino acids without the stop. */
export const read = (coding: string) => {
  const x = express(coding), acids = x.peptide.filter((p) => p.amino !== '*');
  return { ...x, acids: acids.length, names: acids.map((p) => AMINO[p.amino].code).join(' – ') };
};
export const RUNS = [
  { name: 'Α. Το γονίδιο', at: 0, gene: GENE, ask: 'Από πόσα αμινοξέα αποτελείται το πεπτίδιο; Από πού αρχίζετε να μετράτε;' },
  { name: 'Β. CTT → CTC', at: 11, gene: swapped(GENE, 11, 'C'), ask: 'Άλλαξε μία βάση, η 11η. Άλλαξε και το πεπτίδιο;' },
  { name: 'Γ. GAG → GTG', at: 7, gene: swapped(GENE, 7, 'T'), ask: 'Άλλαξε η 7η βάση. Πόσα αμινοξέα είναι διαφορετικά;' },
  { name: 'Δ. TGG → TGA', at: 14, gene: swapped(GENE, 14, 'A'), ask: 'Άλλαξε η 14η βάση. Πόσα αμινοξέα έχει τώρα το πεπτίδιο;' },
  { name: 'Ε. Πριν από το ATG', at: 2, gene: swapped(GENE, 2, 'G'), ask: 'Άλλαξε η 2η βάση. Τι περιμένετε για το πεπτίδιο;' },
];
export const seen = RUNS.map((r) => ({ ...read(r.gene), kind: mutationKind(GENE, r.gene) }));
/** The mRNA of the second prediction, and the coding strand of the same idea after the lesson. */
export const COUNT = { before: 'GGATGGAACTTTGGTAACC', after: 'TCATGTTCAAAGGTCATTAGCT' };
/** The last question: eight amino acids, and what is left when the fifth codon goes from TAC to TAA. */
export const LAST = { gene: 'ATGGGTCACTTTTACGCTAAATGGTGA', changed: 'ATGGGTCACTTTTAAGCTAAATGGTGA' };

const PAIR: Record<string, string> = { A: 'T', T: 'A', G: 'C', C: 'G' };
export const facing = (s: string): string => [...s].map((b) => PAIR[b]).join('');
export const backwards = (s: string): string => [...s].reverse().join('');
/** The worked example as it is printed, its ends not marked. The coding strand is the lower one, from right to left. */
export const EXAMPLE = (() => { const coding = 'TGATGCCATTCGAAGTTTAGCC', lower = backwards(coding); return { coding, upper: facing(lower), lower }; })();
/** The four ways to read two strands, 5΄→3΄ being unknown. Only one has ATG and, in step, a stop codon. */
export const readings = (upper: string, lower: string) => [upper, backwards(upper), lower, backwards(lower)].map((s) => {
  for (let i = s.indexOf('ATG'); i >= 0; i = s.indexOf('ATG', i + 1)) if (express(s.slice(i)).stopped) return true;
  return false;
});

/* ---------- Drawings ---------- */

/** A strand, base by base. `mark` gives the colour of a base's box; without one it has the colour of its base. */
const strand = (x: number, y: number, s: string, ends: [string, string], cell = 40, mark?: (i: number) => string | undefined): BoardElement[] => [
  words(x - 42, y + 4, ends[0], 24, { color: GREY }), words(x + s.length * cell + 10, y + 4, ends[1], 24, { color: GREY }),
  ...[...s].flatMap((b, i) => [shape('rect', x + i * cell, y, x + (i + 1) * cell - 4, y + 38, mark?.(i) ?? BASE[b], BASE[b], 3), words(x + i * cell + cell / 2 - 11, y + 4, b, 24, { bold: true })]),
];
/** The amino acids under their codons; the stop in red. */
const chain = (x: number, y: number, coding: string, cell = 40, skip = 0): BoardElement[] => express(coding).peptide.flatMap((p) => {
  const left = x + (p.at - skip) * cell + 4, stop = p.amino === '*';
  return [shape(stop ? 'rect' : 'ellipse', left, y, left + cell * 3 - 12, y + 44, stop ? RED : BLUE, stop ? '#fee2e2' : '#e0e7ff', 2), words(left + cell * 1.5 - (stop ? 36 : 29), y + 7, stop ? 'λήξη' : AMINO[p.amino].code, 24, { bold: true, color: stop ? RED : BLUE })];
});
/** Triplets with a space between them, after what comes before the first ATG. */
const triplets = (s: string): string => s.match(/.{1,3}/g)!.join(' ');

export const GENE_LESSON: Lesson = {
  id: 'gene',
  title: 'Από το γονίδιο στο πεπτίδιο και γονιδιακές μεταλλάξεις',
  subjectIds: ['C-2064'],
  ref: AT,
  topic: 'Έκφραση της γενετικής πληροφορίας',
  minutes: 45,
  goals: [
    'Γράφουν το mRNA από την κωδική αλυσίδα και εξηγούν γιατί της μοιάζει.',
    'Βρίσκουν πού αρχίζει και πού τελειώνει η μετάφραση και από πόσα αμινοξέα αποτελείται το πεπτίδιο.',
    'Προβλέπουν τι κάνει στο πεπτίδιο μια αντικατάσταση βάσης, από το νέο κωδικόνιο.',
    'Βρίσκουν την κωδική αλυσίδα και τα άκρα 5΄ και 3΄ σε δίκλωνο τμήμα DNA.',
  ],
  needs: ['Συμπληρωματικές βάσεις και αντιπαράλληλες αλυσίδες του DNA', 'Τι γίνεται στη μεταγραφή και τι στη μετάφραση', 'Κωδικόνιο και γενετικός κώδικας'],
  parts: [
    {
      key: 'predict', kind: 'recall', title: 'Πρόβλεψη: τι θα γραφτεί στο mRNA;', minutes: 5, optional: false,
      page: { title: 'Τι θα γραφτεί στο mRNA;', draw: () => [
        words(80, 50, 'Από το DNA στο mRNA και στο πεπτίδιο', 44, { bold: true }),
        words(80, 120, 'Έναρξη στο mRNA: AUG. Λήξη: UAA, UAG, UGA. Συνεχές γονίδιο, χωρίς εσώνια.', 28, { color: GREY }),
        words(80, 205, '1', 34, { bold: true, color: GREEN }), words(130, 208, 'κωδική αλυσίδα', 28, { bold: true, color: GREEN }), ...strand(440, 203, 'ATGCCAGAA', ['5΄', '3΄'], 48), words(970, 208, 'Ποιο είναι το mRNA;', 28),
        words(80, 335, '2', 34, { bold: true, color: ORANGE }), words(130, 338, 'mRNA', 28, { bold: true, color: ORANGE }), ...strand(290, 333, read(COUNT.before).mrna, ['5΄', '3΄'], 48), words(130, 398, 'Πόσα αμινοξέα έχει το πεπτίδιο;', 28),
        words(80, 505, '3', 34, { bold: true, color: BLUE }), words(130, 508, 'κωδική αλυσίδα', 28, { bold: true, color: BLUE }), ...strand(440, 503, 'GAA', ['5΄', '3΄'], 48), shape('arrow', 670, 522, 750, 522, GREY), ...strand(820, 503, 'GAG', ['5΄', '3΄'], 48, (i) => (i === 2 ? RED : undefined)), words(1050, 508, 'Τι παθαίνει το πεπτίδιο;', 28),
        words(130, 570, 'GAA και GAG: γλουταμινικό οξύ. GAU και GAC: ασπαρτικό οξύ.', 26, { color: GREY }),
        words(80, 680, 'Σκεφτείτε: ποια αλυσίδα μεταγράφεται; Διαβάζονται όλες οι βάσεις του mRNA;', 30, { bold: true }),
      ] },
      say: [
        'Πείτε: «Δεν βαθμολογείται. Θέλω να δω τι περιμένετε πριν το δοκιμάσουμε».',
        'Θυμίστε μόνο ότι το RNA έχει U στη θέση του T και ότι κάθε κωδικόνιο είναι τρεις βάσεις. Μην πείτε ακόμη ποια αλυσίδα μεταγράφεται.',
        'Στείλτε τις τρεις ερωτήσεις και δώστε τρία λεπτά, χωρίς συζήτηση. Το 2 θέλει μολύβι.',
        'Συχνές ιδέες: «το mRNA είναι συμπληρωματικό της κωδικής» στο 1, «βάσεις διά τρία» ή «μετράει και το κωδικόνιο λήξης» στο 2, «άλλη βάση, άρα άλλο αμινοξύ» στο 3.',
      ],
      quiz: { title: 'Πρόβλεψη: από το DNA στο πεπτίδιο', guess: true, questions: [
        { id: 'lesson-gene-1', pair: 'Κωδική αλυσίδα και mRNA', at: AT, ask: 'Τμήμα της κωδικής αλυσίδας ενός γονιδίου είναι το 5΄-ATG CCA GAA-3΄. Ποιο είναι το αντίστοιχο τμήμα του mRNA;',
          options: ['5΄-AUG CCA GAA-3΄', '3΄-UAC GGU CUU-5΄', '5΄-UAC GGU CUU-3΄', '5΄-ATG CCA GAA-3΄'],
          how: 'Μεταγράφεται η μη κωδική αλυσίδα, που είναι συμπληρωματική της κωδικής. Το mRNA είναι συμπληρωματικό της μη κωδικής, άρα έχει την αλληλουχία και τον προσανατολισμό της κωδικής, με U στη θέση του T.' },
        { id: 'lesson-gene-2', pair: 'Αρχή και τέλος της μετάφρασης', at: AT, ask: `Ένα mRNA έχει αλληλουχία 5΄-${read(COUNT.before).mrna}-3΄. Από πόσα αμινοξέα αποτελείται το πεπτίδιο αμέσως μετά τη μετάφραση; (Έναρξη: AUG. Λήξη: UAA, UAG, UGA.)`,
          options: ['4: όσα τα κωδικόνια από το AUG ως πριν από το UAA', '5: όσα τα κωδικόνια από το AUG ως και το UAA', '6: όσες τριάδες χωρούν στις 19 βάσεις', '3: όσα τα κωδικόνια ανάμεσα στο AUG και στο UAA'],
          how: 'GG AUG GAA CUU UGG UAA CC. Το AUG αντιστοιχεί και σε αμινοξύ, τη μεθειονίνη. Το UAA δεν αντιστοιχεί σε αμινοξύ. Οι βάσεις πριν από το AUG και μετά το UAA δεν μεταφράζονται.' },
        { id: 'lesson-gene-3', pair: 'Τι κάνει μια αντικατάσταση βάσης', at: CHANGES, ask: 'Μέσα στην κωδική περιοχή ενός γονιδίου το κωδικόνιο GAA της κωδικής αλυσίδας γίνεται GAG. Στο mRNA τα GAA και GAG αντιστοιχούν στο γλουταμινικό οξύ, τα GAU και GAC στο ασπαρτικό οξύ. Τι παθαίνει το πεπτίδιο;',
          options: ['Μένει ίδιο, παρόλο που άλλαξε μία βάση', 'Αλλάζει ένα αμινοξύ, αφού άλλαξε ένα κωδικόνιο', 'Αλλάζουν όλα τα αμινοξέα από εκεί και πέρα', 'Γίνεται μικρότερο: η μετάφραση σταματά στην αλλαγμένη βάση'],
          how: 'Ο γενετικός κώδικας είναι εκφυλισμένος: τα GAA και GAG είναι συνώνυμα κωδικόνια. Η μετάλλαξη είναι σιωπηλή. Τα επόμενα κωδικόνια διαβάζονται όπως πριν, γιατί ο αριθμός των βάσεων δεν άλλαξε.' },
      ] },
    },
    {
      key: 'observe', kind: 'lab', title: 'Παρατήρηση στην προσομοίωση', minutes: 10, optional: false, lab: 'dna',
      runs: RUNS.map((r) => ({ name: r.name, v: { gene: r.gene, was: GENE, _ask: r.ask, _hide: true } })),
      page: { title: 'Τι βλέπουμε;', draw: () => [
        words(40, 60, 'Τι βλέπουμε;', 40, { bold: true }),
        words(40, 120, 'Συμπληρώστε για κάθε δοκιμή:', 24, { color: GREY }),
        words(100, 180, 'αμινοξέα', 22, { bold: true, color: BLUE }), words(228, 180, 'τι άλλαξε στο πεπτίδιο', 22, { bold: true, color: RED }),
        ...['Α', 'Β', 'Γ', 'Δ', 'Ε'].flatMap((x, i) => [words(50, 234 + i * 62, x, 28, { bold: true }), shape('line', 40, 218 + i * 62, 480, 218 + i * 62, LINE, undefined, 2)]),
        words(330, 236, '–', 26, { color: GREY }),
        shape('line', 40, 528, 480, 528, LINE, undefined, 2),
        ...[88, 214].map((x) => shape('line', x, 175, x, 528, LINE, undefined, 2)),
        words(40, 560, 'Ποια αλυσίδα μοιάζει', 26, { color: GREEN }), words(40, 595, 'με το mRNA; Γιατί;', 26, { color: GREEN }),
        words(40, 655, 'Πόσες από τις 25 βάσεις', 26, { color: BLUE }), words(40, 690, 'μεταφράζονται;', 26, { color: BLUE }),
      ] },
      say: [
        'Το πεπτίδιο φαίνεται αμέσως. Γι’ αυτό πείτε πρώτα ποια βάση αλλάζει, ζητήστε πρόβλεψη με το χέρι ψηλά και μετά ανοίξτε τη δοκιμή. Κρυμμένα είναι μόνο το πλήθος των αμινοξέων και το είδος της μετάλλαξης.',
        `Α: ${seen[0].acids} αμινοξέα, ${seen[0].names}. Από τις ${GENE.length} βάσεις μεταφράζονται ${seen[0].acids * 3} και άλλες 3 είναι το κωδικόνιο λήξης. Δείξτε και τις τρεις αλυσίδες: κωδική, μη κωδική, mRNA.`,
        `Β: ${seen[1].acids} αμινοξέα, κανένα διαφορετικό. Τα CUU και CUC είναι συνώνυμα, αντιστοιχούν στη λευκίνη. Γ: ${seen[2].acids} αμινοξέα, στη θέση του γλουταμινικού οξέος (Glu) η βαλίνη (Val). Η ίδια αλλαγή κωδικονίου, GAG σε GTG, προκαλεί στο γονίδιο της β-αλυσίδας της αιμοσφαιρίνης τη δρεπανοκυτταρική αναιμία.`,
        `Δ: ${seen[3].acids} αμινοξέα. Το UGG έγινε UGA, κωδικόνιο λήξης, και η μετάφραση σταματά εκεί. Ε: ${seen[4].acids} αμινοξέα, ίδιο πεπτίδιο: η βάση είναι στην 5΄ αμετάφραστη περιοχή.`,
        'Αν μείνει χρόνος, ξεκινήστε από την Α και πατήστε μια βάση που θα διαλέξει η τάξη. Στο πείραμα γίνονται μόνο αντικαταστάσεις. Για προσθήκη ή έλλειψη βάσης γράψτε τις τριάδες στον πίνακα.',
      ],
    },
    {
      key: 'explain', kind: 'teach', title: 'Αλυσίδες, κωδικόνια, αντικατάσταση βάσης', minutes: 12, optional: false,
      page: { title: 'Από την κωδική αλυσίδα στο πεπτίδιο', draw: () => {
        const x = 350, cell = 44, open = seen[0].start, end = open + 3 * seen[0].acids, part = GENE.slice(0, 25);
        const edge = (i: number) => (i >= open && i < open + 3 ? GREEN : i >= end && i < end + 3 ? RED : undefined);
        return [
          words(80, 40, 'Από την κωδική αλυσίδα στο πεπτίδιο', 42, { bold: true }),
          words(80, 118, 'κωδική', 26, { bold: true, color: GREEN }), ...strand(x, 112, part, ['5΄', '3΄'], cell, edge),
          words(80, 168, 'μη κωδική', 26, { bold: true, color: ORANGE }), ...strand(x, 162, read(part).template, ['3΄', '5΄'], cell),
          shape('arrow', 690, 208, 690, 246, GREY), words(710, 209, 'μεταγραφή της μη κωδικής', 24, { color: GREY }),
          words(80, 258, 'mRNA', 26, { bold: true, color: BLUE }), ...strand(x, 252, read(part).mrna, ['5΄', '3΄'], cell, edge),
          shape('arrow', 690, 298, 690, 336, GREY), words(710, 299, 'μετάφραση, από το AUG', 24, { color: GREY }),
          words(80, 350, 'πεπτίδιο', 26, { bold: true, color: BLUE }), ...chain(x, 344, part, cell),
          words(80, 425, 'Το mRNA έχει την αλληλουχία και τον προσανατολισμό της κωδικής, με U αντί για T.', 28, { bold: true }),
          words(80, 470, 'Αμινοξέα = κωδικόνια από το AUG (μετράει) ως το κωδικόνιο λήξης (δεν μετράει).', 28, { bold: true }),
          shape('line', 80, 525, 1520, 525, LINE, undefined, 2),
          words(80, 543, 'Αντικατάσταση μίας βάσης: κοιτάμε το νέο κωδικόνιο', 28, { bold: true, color: RED }),
          words(80, 593, 'συνώνυμο', 26), words(420, 593, 'ίδιο πεπτίδιο (σιωπηλή μετάλλαξη)', 26, { color: GREEN }), words(1010, 593, 'CTT → CTC', 26, { color: GREY }),
          words(80, 635, 'άλλο αμινοξύ', 26), words(420, 635, 'ένα διαφορετικό αμινοξύ', 26, { color: ORANGE }), words(1010, 635, 'GAG → GTG', 26, { color: GREY }),
          words(80, 677, 'κωδικόνιο λήξης', 26), words(420, 677, 'μικρότερο πεπτίδιο', 26, { color: RED }), words(1010, 677, 'TGG → TGA', 26, { color: GREY }),
          words(80, 735, 'Προσθήκη ή έλλειψη μίας βάσης: αλλάζουν οι τριάδες από εκεί και πέρα.', 26, { color: BLUE }),
        ];
      } },
      say: [
        'Ξεκινήστε από την ερώτηση του πίνακα: «Ποια αλυσίδα μοιάζει με το mRNA;». Βάλτε την τάξη να εξηγήσει γιατί: δύο φορές συμπληρωματικό σημαίνει ίδιο.',
        'Τονίστε ότι μεταγράφεται η μη κωδική. Ο όρος «κωδική» μπερδεύει: λέγεται έτσι επειδή σε αυτήν διαβάζουμε τα κωδικόνια, όχι επειδή είναι αυτή που μεταγράφεται.',
        `Μετρήστε μαζί: ${seen[0].acids} κωδικόνια δίνουν αμινοξέα, το έβδομο είναι λήξη. Για το κωδικόνιο λήξης δεν υπάρχει tRNA. Σε πολλές πρωτεΐνες η μεθειονίνη της αρχής απομακρύνεται αργότερα, γι’ αυτό οι ασκήσεις λένε «αμέσως μετά τη μετάφραση».`,
        'Στη μετάλλαξη κρατήστε σταθερή σειρά: νέο κωδικόνιο στο DNA, νέο κωδικόνιο στο mRNA, αμινοξύ από τον γενετικό κώδικα. Μόνο τότε λέμε τι άλλαξε.',
        'Ένα διαφορετικό αμινοξύ μπορεί να αλλάξει πολύ, λίγο ή καθόλου τη λειτουργία της πρωτεΐνης. Για το πεπτίδιο απαντάμε με σιγουριά, για τη λειτουργία όχι. Μια αλλαγή έξω από την κωδική περιοχή, όπως στη δοκιμή Ε, δεν αλλάζει το πεπτίδιο, μπορεί όμως να επηρεάσει την ποσότητά του.',
      ],
    },
    {
      key: 'example', kind: 'example', title: 'Λυμένο παράδειγμα: ποια είναι η κωδική;', minutes: 5, optional: true,
      page: { title: 'Παράδειγμα: ποια είναι η κωδική;', draw: () => {
        const { coding, upper, lower } = EXAMPLE, r = read(coding), size = coding.length, x = 350, cell = 44;
        const codons = r.peptide.map((p) => coding.slice(p.at, p.at + 3));
        // Where the start and the stop codon are on the lower strand as it is printed.
        const first = r.start, last = r.peptide[r.peptide.length - 1].at;
        const edge = (i: number) => { const at = size - 1 - i; return at >= first && at < first + 3 ? GREEN : at >= last && at < last + 3 ? RED : undefined; };
        return [
          words(80, 45, 'Παράδειγμα: ποια είναι η κωδική;', 42, { bold: true }),
          words(80, 112, 'Τμήμα DNA από βακτήριο περιέχει ένα μικρό γονίδιο. Να βρεθούν η κωδική αλυσίδα, τα άκρα της και το πεπτίδιο.', 26),
          words(80, 174, 'αλυσίδα 1', 26, { bold: true, color: GREY }), ...strand(x, 168, upper, ['', ''], cell),
          words(80, 224, 'αλυσίδα 2', 26, { bold: true, color: GREY }), ...strand(x, 218, lower, ['', ''], cell, edge),
          words(80, 290, '1. Ψάχνουμε ATG και, με βήμα τριπλέτας, TAA, TAG ή TGA', 30, { bold: true, color: BLUE }),
          words(80, 335, 'Και στις δύο αλυσίδες και προς τις δύο κατευθύνσεις, γιατί δεν ξέρουμε τα άκρα.', 28),
          words(80, 377, 'Μόνο η αλυσίδα 2, από δεξιά προς τα αριστερά, τα έχει και τα δύο.', 28, { bold: true }),
          words(80, 445, '2. Άρα κωδική είναι η αλυσίδα 2, με το 5΄ δεξιά', 30, { bold: true, color: GREEN }),
          words(80, 490, `5΄-${coding.slice(0, first)} ${triplets(coding.slice(first, last + 3))} ${coding.slice(last + 3)}-3΄`, 28),
          words(80, 555, '3. mRNA και πεπτίδιο', 30, { bold: true, color: ORANGE }),
          words(80, 600, `5΄-${r.mrna.slice(0, first)} ${triplets(r.mrna.slice(first, last + 3))} ${r.mrna.slice(last + 3)}-3΄`, 28),
          words(80, 650, `${r.names}`, 28, { bold: true, color: BLUE }), words(640, 650, `${r.acids} αμινοξέα, αμέσως μετά τη μετάφραση`, 28),
          words(80, 720, `Δίνονται: ${r.peptide.filter((p) => p.amino !== '*').map((p) => `${p.codon} ${AMINO[p.amino].code}`).join(', ')}. Λήξη: ${codons[codons.length - 1].replace(/T/g, 'U')}.`, 26, { color: GREY }),
        ];
      } },
      say: [
        'Αφήστε την τάξη να ψάξει δύο λεπτά πριν δείξετε τη λύση. Τα χρωματιστά πλαίσια στην αλυσίδα 2 δείχνουν ήδη πού είναι η έναρξη (πράσινο) και η λήξη (κόκκινο): αν θέλετε να μη φαίνονται, γράψτε πρώτα τις δύο αλυσίδες στον πίνακα.',
        'Συνηθισμένα λάθη: ψάχνουν μόνο από αριστερά προς τα δεξιά, ή βρίσκουν ATG και δεν ελέγχουν αν υπάρχει λήξη με βήμα τριπλέτας.',
        'Ζητήστε να γράφουν πάντα τα άκρα 5΄ και 3΄. Χωρίς αυτά η απάντηση δεν είναι ολοκληρωμένη.',
        `Μπορείτε να το ελέγξετε στο πείραμα: η κωδική γράφεται εκεί από το 5΄ προς το 3΄ και το πεπτίδιο έχει ${read(EXAMPLE.coding).acids} αμινοξέα.`,
      ],
    },
    {
      key: 'practice', kind: 'groups', title: 'Ασκήσεις σε ομάδες', minutes: 7, optional: false,
      page: { title: 'Ασκήσεις σε ομάδες', draw: () => [
        words(80, 60, 'Ασκήσεις σε ομάδες', 44, { bold: true }),
        words(80, 170, '1. Τι δίνεται: κωδική, μη κωδική ή mRNA; Σημειώστε τα άκρα 5΄ και 3΄.', 32),
        words(80, 250, '2. Βρείτε την έναρξη και χωρίστε σε τριάδες ως τη λήξη.', 32),
        words(80, 330, '3. Μετρήστε τα αμινοξέα: με την έναρξη, χωρίς τη λήξη.', 32),
        words(80, 410, '4. Μετάλλαξη; Γράψτε πρώτα το νέο κωδικόνιο.', 32),
        words(80, 530, 'Εξηγήστε ο ένας στον άλλον πριν ζητήσετε βοήθεια.', 28, { color: GREY }),
      ] },
      say: [
        'Οι ομάδες προτείνονται από τις απαντήσεις στην πρόβλεψη. Αλλάξτε ό,τι θέλετε πριν τις δώσετε.',
        'Οι ασκήσεις είναι από όλο το κεφάλαιο: μπορεί να έχουν και αντιγραφή του DNA ή ρύθμιση της γονιδιακής έκφρασης. Δείτε τες πριν τις δώσετε.',
        'Περάστε πρώτα από την ομάδα που δυσκολεύτηκε: ζητήστε να δείξουν με το δάχτυλο την πρώτη και την τελευταία βάση που μεταφράζεται.',
        'Σε όποιον τελειώσει: «Ποια αλλαγή μίας βάσης στη δοκιμή Α θα έκανε το πεπτίδιο μεγαλύτερο;». Μια αλλαγή στο κωδικόνιο λήξης, ώστε να αντιστοιχεί σε αμινοξύ.',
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
        'Ίδιες ιδέες με την πρόβλεψη, άλλες αλληλουχίες. Ο καθένας μόνος του, με χαρτί για τις τριάδες.',
        'Μόλις απαντήσουν, δείτε εδώ πόσοι απάντησαν σωστά πριν και πόσοι μετά, και δείξτε τις σωστές απαντήσεις.',
        'Αν σε κάποια ιδέα δεν άλλαξε τίποτα, ξεκινήστε από εκεί το επόμενο μάθημα.',
      ],
      quiz: { title: 'Έλεγχος: από το DNA στο πεπτίδιο', questions: [
        { id: 'lesson-gene-4', pair: 'Κωδική αλυσίδα και mRNA', at: AT, ask: 'Τμήμα ενός mRNA είναι το 5΄-AUG GGU CAC-3΄. Ποιο είναι το αντίστοιχο τμήμα της κωδικής αλυσίδας του γονιδίου;',
          options: ['5΄-ATG GGT CAC-3΄', '3΄-TAC CCA GTG-5΄', '5΄-TAC CCA GTG-3΄', '5΄-AUG GGU CAC-3΄'],
          how: 'Η κωδική έχει την αλληλουχία και τον προσανατολισμό του mRNA, με T στη θέση του U. Το 3΄-TAC CCA GTG-5΄ είναι η μη κωδική, αυτή που μεταγράφηκε.' },
        { id: 'lesson-gene-5', pair: 'Αρχή και τέλος της μετάφρασης', at: AT, ask: `Η κωδική αλυσίδα ενός μικρού συνεχούς γονιδίου είναι 5΄-${COUNT.after}-3΄. Από πόσα αμινοξέα αποτελείται το πεπτίδιο αμέσως μετά τη μετάφραση; (Λήξη στο mRNA: UAA, UAG, UGA.)`,
          options: ['5: όσα τα κωδικόνια από το ATG ως πριν από το TAG', '6: όσα τα κωδικόνια από το ATG ως και το TAG', '7: όσες τριάδες χωρούν στις 22 βάσεις', '4: όσα τα κωδικόνια ανάμεσα στο ATG και στο TAG'],
          how: 'TC ATG TTC AAA GGT CAT TAG CT. Στο mRNA η έναρξη είναι AUG και δίνει μεθειονίνη, η λήξη είναι UAG και δεν δίνει αμινοξύ. Μετράμε 5 κωδικόνια.' },
        { id: 'lesson-gene-6', pair: 'Τι κάνει μια αντικατάσταση βάσης', at: CHANGES, ask: 'Ένα γονίδιο κωδικοποιεί πεπτίδιο με 8 αμινοξέα. Στην κωδική αλυσίδα το πέμπτο κωδικόνιο, με πρώτο το ATG, γίνεται από TAC (τυροσίνη) TAA. Πόσα αμινοξέα έχει το νέο πεπτίδιο αμέσως μετά τη μετάφραση; (Λήξη στο mRNA: UAA, UAG, UGA.)',
          options: ['4: η μετάφραση σταματά στο πέμπτο κωδικόνιο', '8: αλλάζει μόνο το πέμπτο αμινοξύ', '7: λείπει μόνο το πέμπτο αμινοξύ', '5: το πέμπτο αμινοξύ είναι το τελευταίο'],
          how: 'Στο mRNA το πέμπτο κωδικόνιο γίνεται UAA, κωδικόνιο λήξης. Μεταφράζονται μόνο τα τέσσερα πρώτα. Τα κωδικόνια μετά τη λήξη δεν διαβάζονται.' },
      ] },
    },
    {
      key: 'close', kind: 'close', title: 'Σύνοψη και εργασία για το σπίτι', minutes: 2, optional: false,
      page: { title: 'Σύνοψη', draw: () => [
        words(80, 60, 'Τι κρατάμε', 44, { bold: true }),
        words(80, 160, '1. Μεταγράφεται η μη κωδική. Το mRNA μοιάζει με την κωδική, με U αντί για T.', 32, { color: GREEN }),
        words(80, 240, '2. Η μετάφραση αρχίζει στο AUG, που δίνει αμινοξύ, και τελειώνει στη λήξη, που δεν δίνει.', 32, { color: BLUE }),
        words(80, 320, '3. Αντικατάσταση βάσης: το νέο κωδικόνιο αποφασίζει τι θα πάθει το πεπτίδιο.', 32, { color: RED }),
        words(80, 400, '4. Άγνωστα άκρα: ψάχνουμε ATG και λήξη σε δύο αλυσίδες και δύο κατευθύνσεις.', 32, { color: ORANGE }),
        words(80, 520, 'Για το σπίτι: οι ασκήσεις που θα σας στείλω.', 28, { color: GREY }),
      ] },
      say: [
        'Ζητήστε από έναν μαθητή να εξηγήσει γιατί μια αλλαγή στο DNA μπορεί να μη φανεί καθόλου στο πεπτίδιο.',
        'Με το κουμπί φτιάχνετε την εργασία από τις ερωτήσεις του κεφαλαίου, χωρίς χρονόμετρο, και αντιγράφετε τον σύνδεσμο για την τάξη. Για μεταλλάξεις μπορείτε να διαλέξετε εκεί και το κεφάλαιο 6.',
      ],
    },
  ],
};

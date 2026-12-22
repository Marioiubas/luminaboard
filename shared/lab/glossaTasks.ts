/**
 * Exercises in ΓΛΩΣΣΑ. Here is only what everybody may see: the question, one example and an
 * empty program to begin with. The solutions and the hidden values are on the server
 * (server/lab/glossaJudge.ts), which runs the program and says whether it is right.
 */
export type GlossaTopic = 'sequence' | 'choice' | 'loops' | 'arrays' | 'subprograms';
/** Something the question asks the program to use, or not to use. */
export type GlossaUse = 'select' | 'while' | 'until' | 'for' | 'array' | 'function' | 'procedure';

export interface GlossaTask {
  id: string;
  topic: GlossaTopic;
  title: { el: string; en: string };
  text: { el: string; en: string };
  sample: { input: string[]; output: string[] };
  must?: GlossaUse[];
  mustNot?: GlossaUse[];
  starter: string;
}

export const GLOSSA_TOPICS: Array<{ id: GlossaTopic; el: string; en: string }> = [
  { id: 'sequence', el: 'Δομή ακολουθίας', en: 'Sequence' },
  { id: 'choice', el: 'Δομή επιλογής', en: 'Choice' },
  { id: 'loops', el: 'Δομή επανάληψης', en: 'Loops' },
  { id: 'arrays', el: 'Πίνακες', en: 'Arrays' },
  { id: 'subprograms', el: 'Υποπρογράμματα', en: 'Subprograms' },
];

const empty = (name: string, vars = 'ΑΚΕΡΑΙΕΣ: '): string => `ΠΡΟΓΡΑΜΜΑ ${name}
ΜΕΤΑΒΛΗΤΕΣ
  ${vars}
ΑΡΧΗ

ΤΕΛΟΣ_ΠΡΟΓΡΑΜΜΑΤΟΣ`;

export const GLOSSA_TASKS: GlossaTask[] = [
  {
    id: 'vat', topic: 'sequence',
    title: { el: 'Λογαριασμός με ΦΠΑ', en: 'Bill with VAT' },
    text: {
      el: 'Διαβάστε την τιμή ενός προϊόντος (πραγματικός) και πόσα τεμάχια αγοράστηκαν (ακέραιος). Εμφανίστε το συνολικό ποσό με ΦΠΑ 24%.',
      en: 'Read the price of a product (real) and how many pieces were bought (integer). Write the total with 24% VAT.',
    },
    sample: { input: ['10', '3'], output: ['37.2'] },
    starter: empty('Λογαριασμός', 'ΠΡΑΓΜΑΤΙΚΕΣ: '),
  },
  {
    id: 'clock', topic: 'sequence',
    title: { el: 'Ώρες, λεπτά, δευτερόλεπτα', en: 'Hours, minutes, seconds' },
    text: {
      el: 'Διαβάστε μια διάρκεια σε δευτερόλεπτα και εμφανίστε πόσες ώρες, λεπτά και δευτερόλεπτα είναι, με αυτή τη σειρά.',
      en: 'Read a duration in seconds and write how many hours, minutes and seconds it is, in that order.',
    },
    sample: { input: ['3725'], output: ['1 2 5'] },
    starter: empty('Διάρκεια'),
  },
  {
    id: 'pass', topic: 'choice',
    title: { el: 'Περνά το μάθημα;', en: 'Does the student pass?' },
    text: {
      el: 'Διαβάστε τον προφορικό και τον γραπτό βαθμό ενός μαθητή. Εμφανίστε ΠΕΡΝΑ αν ο μέσος όρος τους είναι τουλάχιστον 10, αλλιώς ΔΕΝ ΠΕΡΝΑ.',
      en: 'Read a student’s oral and written mark. Write ΠΕΡΝΑ if their average is at least 10, otherwise ΔΕΝ ΠΕΡΝΑ.',
    },
    sample: { input: ['12', '9'], output: ['ΠΕΡΝΑ'] },
    starter: empty('Βαθμοί', 'ΠΡΑΓΜΑΤΙΚΕΣ: '),
  },
  {
    id: 'water', topic: 'choice',
    title: { el: 'Κλιμακωτή χρέωση νερού', en: 'Water bill in steps' },
    text: {
      el: 'Το νερό χρεώνεται κλιμακωτά: τα πρώτα 10 κυβικά προς 0,5 € το καθένα, τα επόμενα 20 προς 0,8 € και τα υπόλοιπα προς 1,2 €. Διαβάστε τα κυβικά (πραγματικός) και εμφανίστε το ποσό.',
      en: 'Water is charged in steps: the first 10 cubic metres at €0.5 each, the next 20 at €0.8 and the rest at €1.2. Read the cubic metres (real) and write the amount.',
    },
    sample: { input: ['15'], output: ['9'] },
    starter: empty('Νερό', 'ΠΡΑΓΜΑΤΙΚΕΣ: '),
  },
  {
    id: 'season', topic: 'choice', must: ['select'],
    title: { el: 'Εποχή του μήνα (ΕΠΙΛΕΞΕ)', en: 'Season of the month (ΕΠΙΛΕΞΕ)' },
    text: {
      el: 'Διαβάστε τον αριθμό ενός μήνα και με την εντολή ΕΠΙΛΕΞΕ εμφανίστε ΧΕΙΜΩΝΑΣ (12, 1, 2), ΑΝΟΙΞΗ (3 έως 5), ΚΑΛΟΚΑΙΡΙ (6 έως 8), ΦΘΙΝΟΠΩΡΟ (9 έως 11) ή ΛΑΘΟΣ για κάθε άλλον αριθμό.',
      en: 'Read the number of a month and, with ΕΠΙΛΕΞΕ, write ΧΕΙΜΩΝΑΣ (12, 1, 2), ΑΝΟΙΞΗ (3 to 5), ΚΑΛΟΚΑΙΡΙ (6 to 8), ΦΘΙΝΟΠΩΡΟ (9 to 11), or ΛΑΘΟΣ for any other number.',
    },
    sample: { input: ['4'], output: ['ΑΝΟΙΞΗ'] },
    starter: empty('Εποχή'),
  },
  {
    id: 'mean', topic: 'loops',
    title: { el: 'Μέσος όρος άγνωστου πλήθους', en: 'Average of an unknown count' },
    text: {
      el: 'Διαβάζετε θετικούς αριθμούς μέχρι να δοθεί 0. Εμφανίστε το πλήθος και μετά τον μέσο όρο τους, χωρίς το 0. Αν δεν δοθεί κανένας, εμφανίστε μόνο ΚΑΝΕΝΑΣ.',
      en: 'Read positive numbers until 0 is given. Write how many they were and then their average, without the 0. If there were none, write only ΚΑΝΕΝΑΣ.',
    },
    sample: { input: ['12', '15', '18', '0'], output: ['3 15'] },
    starter: empty('Μέσος_Όρος', 'ΠΡΑΓΜΑΤΙΚΕΣ: '),
  },
  {
    id: 'digits', topic: 'loops',
    title: { el: 'Άθροισμα ψηφίων', en: 'Sum of digits' },
    text: {
      el: 'Διαβάστε έναν μη αρνητικό ακέραιο και εμφανίστε το άθροισμα των ψηφίων του.',
      en: 'Read a non-negative integer and write the sum of its digits.',
    },
    sample: { input: ['4072'], output: ['13'] },
    starter: empty('Ψηφία'),
  },
  {
    id: 'valid', topic: 'loops', must: ['until'],
    title: { el: 'Έλεγχος εγκυρότητας (ΜΕΧΡΙΣ_ΟΤΟΥ)', en: 'Checking the input (ΜΕΧΡΙΣ_ΟΤΟΥ)' },
    text: {
      el: 'Διαβάζετε έναν βαθμό ξανά και ξανά, με ΑΡΧΗ_ΕΠΑΝΑΛΗΨΗΣ … ΜΕΧΡΙΣ_ΟΤΟΥ, μέχρι να δοθεί τιμή από 0 έως και 20. Εμφανίστε τον έγκυρο βαθμό και πόσες φορές έγινε λάθος.',
      en: 'Read a mark again and again, with ΑΡΧΗ_ΕΠΑΝΑΛΗΨΗΣ … ΜΕΧΡΙΣ_ΟΤΟΥ, until a value from 0 to 20 is given. Write the valid mark and how many times the input was wrong.',
    },
    sample: { input: ['25', '-3', '17'], output: ['17 2'] },
    starter: empty('Έγκυρος'),
  },
  {
    id: 'rewrite', topic: 'loops', must: ['while'], mustNot: ['for', 'until'],
    title: { el: 'Από ΓΙΑ σε ΟΣΟ', en: 'From ΓΙΑ to ΟΣΟ' },
    text: {
      el: 'Ξαναγράψτε το πρόγραμμα ώστε να κάνει ακριβώς το ίδιο με την εντολή ΟΣΟ, χωρίς ΓΙΑ και χωρίς ΜΕΧΡΙΣ_ΟΤΟΥ.',
      en: 'Rewrite the program so that it does exactly the same with ΟΣΟ, without ΓΙΑ and without ΜΕΧΡΙΣ_ΟΤΟΥ.',
    },
    sample: { input: ['3', '11'], output: ['11', '9', '7', '5', '3', '35'] },
    starter: `ΠΡΟΓΡΑΜΜΑ Μετατροπή
ΜΕΤΑΒΛΗΤΕΣ
  ΑΚΕΡΑΙΕΣ: α, β, i, Σ
ΑΡΧΗ
  ΔΙΑΒΑΣΕ α, β
  Σ <- 0
  ΓΙΑ i ΑΠΟ β ΜΕΧΡΙ α ΜΕ_ΒΗΜΑ -2
    ΓΡΑΨΕ i
    Σ <- Σ + i
  ΤΕΛΟΣ_ΕΠΑΝΑΛΗΨΗΣ
  ΓΡΑΨΕ Σ
ΤΕΛΟΣ_ΠΡΟΓΡΑΜΜΑΤΟΣ`,
  },
  {
    id: 'max', topic: 'arrays', must: ['array'],
    title: { el: 'Μέγιστο και θέση του', en: 'Maximum and its position' },
    text: {
      el: 'Διαβάστε 8 ακέραιους σε πίνακα. Εμφανίστε τον μεγαλύτερο και τη θέση του. Αν υπάρχει πολλές φορές, εμφανίστε την πρώτη θέση.',
      en: 'Read 8 integers into an array. Write the largest and its position. If it appears more than once, write the first position.',
    },
    sample: { input: ['4', '9', '2', '7', '9', '1', '3', '5'], output: ['9 2'] },
    starter: empty('Μέγιστο', 'ΑΚΕΡΑΙΕΣ: Α[8]'),
  },
  {
    id: 'above', topic: 'arrays', must: ['array'],
    title: { el: 'Πάνω από τον μέσο όρο', en: 'Above the average' },
    text: {
      el: 'Διαβάστε τις θερμοκρασίες 7 ημερών (πραγματικοί) σε πίνακα. Εμφανίστε τη μέση θερμοκρασία και πόσες ημέρες ήταν πάνω από αυτήν.',
      en: 'Read the temperatures of 7 days (real) into an array. Write the average temperature and how many days were above it.',
    },
    sample: { input: ['10', '12', '14', '16', '18', '20', '22'], output: ['16 3'] },
    starter: empty('Θερμοκρασίες', 'ΠΡΑΓΜΑΤΙΚΕΣ: Θ[7]'),
  },
  {
    id: 'find', topic: 'arrays', must: ['array'],
    title: { el: 'Σειριακή αναζήτηση', en: 'Linear search' },
    text: {
      el: 'Διαβάστε 6 ονόματα σε πίνακα και μετά ένα όνομα που ψάχνετε. Εμφανίστε την πρώτη θέση του, ή ΔΕΝ ΥΠΑΡΧΕΙ.',
      en: 'Read 6 names into an array and then a name to look for. Write its first position, or ΔΕΝ ΥΠΑΡΧΕΙ.',
    },
    sample: { input: ['Άννα', 'Νίκος', 'Ελένη', 'Πέτρος', 'Σοφία', 'Γιώργος', 'Ελένη'], output: ['3'] },
    starter: empty('Αναζήτηση', 'ΧΑΡΑΚΤΗΡΕΣ: ΟΝ[6]'),
  },
  {
    id: 'sort', topic: 'arrays', must: ['array'],
    title: { el: 'Φθίνουσα ταξινόμηση', en: 'Sort from large to small' },
    text: {
      el: 'Διαβάστε 6 ακέραιους σε πίνακα, ταξινομήστε τον σε φθίνουσα σειρά (από τον μεγαλύτερο στον μικρότερο) και εμφανίστε τον.',
      en: 'Read 6 integers into an array, sort it from the largest to the smallest and write it.',
    },
    sample: { input: ['5', '2', '8', '1', '9', '3'], output: ['9', '8', '5', '3', '2', '1'] },
    starter: empty('Ταξινόμηση', 'ΑΚΕΡΑΙΕΣ: Α[6]'),
  },
  {
    id: 'names', topic: 'arrays', must: ['array'],
    title: { el: 'Παράλληλοι πίνακες', en: 'Parallel arrays' },
    text: {
      el: 'Για 5 αθλητές διαβάστε το όνομα και μετά την επίδοσή του στο άλμα εις μήκος, για τον έναν μετά τον άλλον. Εμφανίστε το όνομα του νικητή. Δεν υπάρχουν ίσες πρώτες επιδόσεις.',
      en: 'For 5 athletes read the name and then the long-jump result, one athlete after the other. Write the winner’s name. There is no tie for first place.',
    },
    sample: { input: ['Κώστας', '7.1', 'Μάριος', '7.45', 'Λευτέρης', '6.9', 'Άρης', '7.3', 'Θανάσης', '7'], output: ['Μάριος'] },
    starter: `ΠΡΟΓΡΑΜΜΑ Άλμα
ΜΕΤΑΒΛΗΤΕΣ
  ΧΑΡΑΚΤΗΡΕΣ: ΟΝ[5]
  ΠΡΑΓΜΑΤΙΚΕΣ: ΕΠ[5]
ΑΡΧΗ

ΤΕΛΟΣ_ΠΡΟΓΡΑΜΜΑΤΟΣ`,
  },
  {
    id: 'rows', topic: 'arrays', must: ['array'],
    title: { el: 'Δισδιάστατος: άθροισμα γραμμών', en: 'Two dimensions: sum of rows' },
    text: {
      el: 'Διαβάστε κατά γραμμές έναν πίνακα ακεραίων 3×4. Εμφανίστε το άθροισμα κάθε γραμμής και στο τέλος τον αριθμό της γραμμής με το μεγαλύτερο άθροισμα. Δεν υπάρχουν ίσα μέγιστα.',
      en: 'Read a 3×4 array of integers, row by row. Write the sum of each row and at the end the number of the row with the largest sum. There is no tie.',
    },
    sample: { input: ['1', '2', '3', '4', '5', '6', '7', '8', '1', '1', '1', '1'], output: ['10', '26', '4', '2'] },
    starter: empty('Γραμμές', 'ΑΚΕΡΑΙΕΣ: Α[3, 4]'),
  },
  {
    id: 'stack', topic: 'arrays', must: ['array'],
    title: { el: 'Στοίβα με πίνακα', en: 'Stack in an array' },
    text: {
      el: 'Διαβάζετε ακέραιους μέχρι να δοθεί 0 (το πολύ 20). Κάθε θετικός ωθείται σε στοίβα· κάθε αρνητικός απωθεί ένα στοιχείο, που εμφανίζεται, ή εμφανίζει ΑΔΕΙΑ αν η στοίβα είναι άδεια. Υλοποιήστε τη στοίβα με μονοδιάστατο πίνακα.',
      en: 'Read integers until 0 is given (20 at most). Each positive one is pushed onto a stack; each negative one pops an element, which is written, or writes ΑΔΕΙΑ if the stack is empty. Build the stack with a one-dimensional array.',
    },
    sample: { input: ['5', '8', '-1', '3', '-1', '-1', '-1', '0'], output: ['8', '3', '5', 'ΑΔΕΙΑ'] },
    starter: empty('Στοίβα', 'ΑΚΕΡΑΙΕΣ: Σ[20], κορυφή'),
  },
  {
    id: 'gcd', topic: 'subprograms', must: ['function'],
    title: { el: 'Συνάρτηση ΜΚΔ', en: 'Function for the GCD' },
    text: {
      el: 'Γράψτε συνάρτηση που βρίσκει τον μέγιστο κοινό διαιρέτη δύο θετικών ακεραίων. Το πρόγραμμα διαβάζει δύο αριθμούς και τον εμφανίζει καλώντας τη συνάρτηση.',
      en: 'Write a function that finds the greatest common divisor of two positive integers. The program reads two numbers and writes it by calling the function.',
    },
    sample: { input: ['12', '18'], output: ['6'] },
    starter: `ΠΡΟΓΡΑΜΜΑ Διαιρέτης
ΜΕΤΑΒΛΗΤΕΣ
  ΑΚΕΡΑΙΕΣ: α, β
ΑΡΧΗ
  ΔΙΑΒΑΣΕ α, β
  ΓΡΑΨΕ ΜΚΔ(α, β)
ΤΕΛΟΣ_ΠΡΟΓΡΑΜΜΑΤΟΣ

ΣΥΝΑΡΤΗΣΗ ΜΚΔ(χ, ψ): ΑΚΕΡΑΙΑ
ΜΕΤΑΒΛΗΤΕΣ
  ΑΚΕΡΑΙΕΣ: χ, ψ
ΑΡΧΗ

ΤΕΛΟΣ_ΣΥΝΑΡΤΗΣΗΣ`,
  },
  {
    id: 'minmax', topic: 'subprograms', must: ['procedure', 'array'],
    title: { el: 'Διαδικασία: ελάχιστο και μέγιστο', en: 'Procedure: smallest and largest' },
    text: {
      el: 'Το πρόγραμμα διαβάζει 5 ακέραιους σε πίνακα. Μια διαδικασία παίρνει τον πίνακα και επιστρέφει το ελάχιστο και το μέγιστο, που εμφανίζονται από το κύριο πρόγραμμα με αυτή τη σειρά.',
      en: 'The program reads 5 integers into an array. A procedure takes the array and gives back the smallest and the largest, which the main program writes in that order.',
    },
    sample: { input: ['4', '-2', '9', '0', '7'], output: ['-2 9'] },
    starter: `ΠΡΟΓΡΑΜΜΑ Ακραίες
ΜΕΤΑΒΛΗΤΕΣ
  ΑΚΕΡΑΙΕΣ: Α[5], i, μικρό, μεγάλο
ΑΡΧΗ
  ΓΙΑ i ΑΠΟ 1 ΜΕΧΡΙ 5
    ΔΙΑΒΑΣΕ Α[i]
  ΤΕΛΟΣ_ΕΠΑΝΑΛΗΨΗΣ
  ΚΑΛΕΣΕ Άκρα(Α, μικρό, μεγάλο)
  ΓΡΑΨΕ μικρό, μεγάλο
ΤΕΛΟΣ_ΠΡΟΓΡΑΜΜΑΤΟΣ

ΔΙΑΔΙΚΑΣΙΑ Άκρα(Π, ελ, μεγ)
ΜΕΤΑΒΛΗΤΕΣ
  ΑΚΕΡΑΙΕΣ: Π[5], ελ, μεγ, i
ΑΡΧΗ

ΤΕΛΟΣ_ΔΙΑΔΙΚΑΣΙΑΣ`,
  },
];

export const glossaTask = (id: string): GlossaTask | undefined => GLOSSA_TASKS.find((t) => t.id === id);

/** What marking a program gives back. */
export interface GlossaMark {
  ok: boolean;
  passed: number;
  total: number;
  /** One line for each set of values, in the order they were tried. */
  cases: Array<{ ok: boolean; hidden: boolean; note: { el: string; en: string } }>;
  /** What went wrong first. */
  problem?: {
    kind: 'syntax' | 'runtime' | 'endless' | 'input' | 'wrong' | 'missing' | 'extra' | 'must' | 'mustNot';
    line?: number;
    /** The interpreter's own words, in Greek. */
    message?: string;
    use?: GlossaUse;
    /** Only for the example everybody sees. */
    wrote?: string[];
    expected?: string[];
    /** Values were left unread. */
    unread?: number;
    note?: { el: string; en: string };
  };
}

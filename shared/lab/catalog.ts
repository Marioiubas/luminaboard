import type { LykeioArea, LykeioGrade } from '../books/types';

/**
 * The laboratory's experiments: names, what each is for, where it fits in the Λύκειο and the
 * words that ask for it. No drawing here, so the server (Lumina) and the home page can use it.
 */
export type LabArea = 'physics' | 'maths' | 'chemistry' | 'biology' | 'informatics';

export interface LabInfo {
  id: string;
  area: LabArea;
  title: { el: string; en: string };
  about: { el: string; en: string };
  /** Where it belongs: class, book area and the chapters that match (accents and case don't matter). */
  fits: Array<{ grade: LykeioGrade; area?: LykeioArea; chapter?: RegExp }>;
  /** Stems, without accents, that name it in speech or in a lesson's title. */
  words: RegExp;
}

export const LABS: LabInfo[] = [
  {
    id: 'projectile', area: 'physics',
    title: { el: 'Βολές', en: 'Projectiles' },
    about: { el: 'Οριζόντια και πλάγια βολή στη Γη, στη Σελήνη ή στον Άρη. Τροχιά, ταχύτητα, βεληνεκές.', en: 'Horizontal and angled throws on Earth, the Moon or Mars. Path, velocity, range.' },
    fits: [{ grade: 'B', chapter: /(?<![α-ω])βολη|καμπυλογραμμ/ }],
    words: /(?<![α-ω])βολ(η|ησ|εσ|ων)(?![α-ω])|βεληνεκ|projectile|throw/,
  },
  {
    id: 'incline', area: 'physics',
    title: { el: 'Κεκλιμένο επίπεδο και τριβή', en: 'Slope and friction' },
    about: { el: 'Πότε ξεκινά να γλιστρά ένα σώμα; Βάρος, κάθετη δύναμη, στατική τριβή και τριβή ολίσθησης.', en: 'When does a body start to slide? Weight, normal force, static and kinetic friction.' },
    fits: [{ grade: 'A', chapter: /δυναμικη|δυναμεισ/ }],
    words: /κεκλιμεν|τριβη|incline|slope|friction/,
  },
  {
    id: 'circuit', area: 'physics',
    title: { el: 'Κύκλωμα με δύο αντιστάσεις', en: 'Circuit with two resistors' },
    about: { el: 'Σειρά ή παράλληλα; Ρεύμα, τάσεις και ισχύς, με πηγή που έχει εσωτερική αντίσταση.', en: 'Series or parallel? Current, voltages and power, with a source that has internal resistance.' },
    fits: [{ grade: 'B', chapter: /ηλεκτρικο ρευμα/ }],
    words: /κυκλωμα|αντιστασ|(?<![α-ω])ωμ(?![α-ω])|ρευμα|circuit|resistor|ohm/,
  },
  {
    id: 'gas', area: 'physics',
    title: { el: 'Ιδανικό αέριο', en: 'Ideal gas' },
    about: { el: 'Μόρια σε δοχείο με έμβολο: πίεση, όγκος, θερμοκρασία και ταχύτητα των μορίων.', en: 'Molecules under a piston: pressure, volume, temperature and how fast molecules move.' },
    fits: [{ grade: 'B', chapter: /αεριων|θερμοδυναμικ/ }, { grade: 'C', chapter: /αεριων|θερμοδυναμικ/ }, { grade: 'A', area: 'chemistry', chapter: /στοιχειομετρια/ }],
    words: /αεριο|αερια(?![α-ω])|αεριων|εμβολο|gas\b|pressure/,
  },
  {
    id: 'collision', area: 'physics',
    title: { el: 'Κρούσεις', en: 'Collisions' },
    about: { el: 'Ελαστική, ανελαστική ή πλαστική κρούση δύο σωμάτων. Ορμή και κινητική ενέργεια πριν και μετά.', en: 'Elastic, inelastic or perfectly inelastic collision of two bodies. Momentum and energy before and after.' },
    fits: [{ grade: 'C', chapter: /κρουσ/ }, { grade: 'B', chapter: /(?<![α-ω])ορμη/ }],
    words: /κρουσ|συγκρου|(?<![α-ω])ορμη|collision|collid|momentum/,
  },
  {
    id: 'oscillation', area: 'physics',
    title: { el: 'Ταλαντώσεις', en: 'Oscillations' },
    about: { el: 'Σώμα σε ελατήριο, με ή χωρίς απόσβεση. Απομάκρυνση, ταχύτητα και ενέργειες σε κάθε στιγμή.', en: 'A body on a spring, damped or not. Displacement, velocity and energies at every moment.' },
    fits: [{ grade: 'C', chapter: /ταλαντωσ/ }],
    words: /ταλαντωσ|ελατηρι|αποσβεσ|oscillat|spring|harmonic/,
  },
  {
    id: 'waves', area: 'physics',
    title: { el: 'Κύματα και στάσιμο κύμα', en: 'Waves and standing waves' },
    about: { el: 'Τρέχον κύμα, δύο αντίθετα κύματα και το άθροισμά τους: δεσμοί και κοιλίες.', en: 'A travelling wave, two opposite waves and their sum: nodes and antinodes.' },
    fits: [{ grade: 'C', chapter: /στασιμ|μηχανικα κυματα/ }, { grade: 'B', chapter: /στασιμ|μηχανικα κυματα/ }],
    words: /κυμα|κυματ|δεσμ(οι|ουσ) και|στασιμ|wave/,
  },
  {
    id: 'refraction', area: 'physics',
    title: { el: 'Διάθλαση και ολική ανάκλαση', en: 'Refraction and total reflection' },
    about: { el: 'Μια ακτίνα περνά από το ένα υλικό στο άλλο. Νόμος του Snell και κρίσιμη γωνία.', en: 'A ray passes from one material to another. Snell’s law and the critical angle.' },
    fits: [{ grade: 'B', chapter: /φωσ|φωτοσ|οπτικ/ }, { grade: 'C', chapter: /διαθλαση|ανακλαση/ }],
    words: /διαθλασ|ανακλασ|snell|refract|reflect/,
  },

  {
    id: 'transform', area: 'maths',
    title: { el: 'Μετασχηματισμοί συναρτήσεων', en: 'Transforming functions' },
    about: { el: 'Από την f(x) στην α·f(β(x − γ)) + δ: μετατοπίσεις, συμμετρίες, άνοιγμα και κλείσιμο.', en: 'From f(x) to a·f(b(x − c)) + d: shifts, reflections, stretching and squeezing.' },
    fits: [{ grade: 'A', chapter: /συναρτησ/ }, { grade: 'B', chapter: /συναρτησ/ }],
    words: /μετασχηματισμ|μετατοπισ|transform|shift/,
  },
  {
    id: 'unit-circle', area: 'maths',
    title: { el: 'Τριγωνομετρικός κύκλος', en: 'Unit circle' },
    about: { el: 'Ημίτονο, συνημίτονο και εφαπτομένη μιας γωνίας που γυρίζει, και οι γραφικές τους παραστάσεις.', en: 'Sine, cosine and tangent of a turning angle, and their graphs.' },
    fits: [{ grade: 'B', chapter: /τριγωνομετρι/ }, { grade: 'A', chapter: /τριγωνομετρι/ }],
    words: /τριγωνομετρ|ημιτον|συνημιτον|εφαπτομενη γωνιασ|unit circle|sine|cosine|trigonom/,
  },
  {
    id: 'conics', area: 'maths',
    title: { el: 'Κωνικές τομές', en: 'Conic sections' },
    about: { el: 'Κύκλος, έλλειψη, παραβολή, υπερβολή: εστίες, εκκεντρότητα και ο ορισμός τους με ένα σημείο που κινείται.', en: 'Circle, ellipse, parabola, hyperbola: foci, eccentricity and their definition with a moving point.' },
    fits: [{ grade: 'B', chapter: /κωνικ/ }],
    words: /κωνικ|ελλειψη|υπερβολη|εστι(α|εσ)|conic|ellipse|hyperbola/,
  },
  {
    id: 'derivative', area: 'maths',
    title: { el: 'Παράγωγος και εφαπτομένη', en: 'Derivative and tangent' },
    about: { el: 'Η τέμνουσα γίνεται εφαπτομένη καθώς h → 0. Κλίση σε κάθε σημείο και η γραφική παράσταση της f΄.', en: 'The secant becomes the tangent as h → 0. Slope at every point and the graph of f′.' },
    fits: [{ grade: 'C', chapter: /διαφορικ/ }],
    words: /παραγωγ|εφαπτομεν|κλιση|derivative|tangent/,
  },
  {
    id: 'integral', area: 'maths',
    title: { el: 'Ολοκλήρωμα ως εμβαδόν', en: 'Integral as area' },
    about: { el: 'Ορθογώνια κάτω από την καμπύλη: όσο πληθαίνουν, τόσο πλησιάζουν το ολοκλήρωμα.', en: 'Rectangles under the curve: the more there are, the closer they get to the integral.' },
    fits: [{ grade: 'C', chapter: /ολοκληρωτικ/ }],
    words: /ολοκληρωμα|εμβαδον|riemann|integral|area under/,
  },

  {
    id: 'atom', area: 'chemistry',
    title: { el: 'Χτίστε ένα άτομο', en: 'Build an atom' },
    about: { el: 'Πρωτόνια, νετρόνια, ηλεκτρόνια στις στιβάδες. Ποιο στοιχείο είναι, ποιο ιόν, ποια η θέση του στον πίνακα.', en: 'Protons, neutrons, electrons in shells. Which element, which ion, which place in the table.' },
    fits: [{ grade: 'A', chapter: /δομη ατομου|περιοδικ|δεσμ/ }],
    words: /ατομο|ατομικ|στιβαδ|ηλεκτρονι|atom\b|electron shell/,
  },
  {
    id: 'balance', area: 'chemistry',
    title: { el: 'Ισοστάθμιση αντιδράσεων', en: 'Balancing equations' },
    about: { el: 'Βάλτε συντελεστές ώσπου τα άτομα να είναι ίσα και στα δύο μέλη.', en: 'Set the coefficients until the atoms are equal on both sides.' },
    fits: [{ grade: 'A', chapter: /χημικεσ αντιδρασεισ|αντιδρασ|στοιχειομετρι/ }],
    words: /ισοσταθμ|συντελεστ|balanc/,
  },
  {
    id: 'rate', area: 'chemistry',
    title: { el: 'Ταχύτητα αντίδρασης', en: 'Reaction rate' },
    about: { el: 'Θερμοκρασία, συγκέντρωση και καταλύτης: πόσο γρήγορα τελειώνει η αντίδραση και γιατί.', en: 'Temperature, concentration and catalyst: how fast the reaction ends, and why.' },
    fits: [{ grade: 'C', chapter: /κινητικη|ταχυτητα/ }, { grade: 'B', chapter: /κινητικη|ταχυτητα/ }],
    words: /ταχυτητα (τησ )?αντιδρασ|καταλυτ|ενεργεια ενεργοποι|reaction rate|catalyst/,
  },
  {
    id: 'equilibrium', area: 'chemistry',
    title: { el: 'Χημική ισορροπία', en: 'Chemical equilibrium' },
    about: { el: 'N₂O₄ ⇌ 2NO₂: αλλάξτε όγκο, θερμοκρασία ή ποσότητες και δείτε πού πηγαίνει (αρχή Le Chatelier).', en: 'N₂O₄ ⇌ 2NO₂: change volume, temperature or amounts and see which way it goes (Le Chatelier).' },
    fits: [{ grade: 'C', chapter: /χημικη ισορροπια|χημικησ ισορροπιασ/ }],
    words: /χημικη ισορροπια|le chatelier|λε σατελιε|equilibrium/,
  },
  {
    id: 'titration', area: 'chemistry',
    title: { el: 'Ογκομέτρηση', en: 'Titration' },
    about: { el: 'Πρότυπο NaOH σε οξύ, σταγόνα σταγόνα: καμπύλη του pH, ισοδύναμο σημείο και δείκτες.', en: 'Standard NaOH into an acid, drop by drop: the pH curve, equivalence point and indicators.' },
    fits: [{ grade: 'C', chapter: /οξεα|ιοντικη|ιοντων|βασεισ/ }],
    words: /ογκομετρησ|προχοιδ|δεικτ(ησ|εσ)|\bph\b|titrat/,
  },

  {
    id: 'enzyme', area: 'biology',
    title: { el: 'Ένζυμα', en: 'Enzymes' },
    about: { el: 'Πώς αλλάζει η ταχύτητα ενός ενζύμου με τη θερμοκρασία, το pH και το υπόστρωμα.', en: 'How an enzyme’s speed changes with temperature, pH and substrate.' },
    fits: [{ grade: 'C', chapter: /μεταβολισμ|ενζυμ/ }, { grade: 'A', chapter: /πεπτικ/ }],
    words: /ενζυμ|υποστρωμα|enzyme/,
  },
  {
    id: 'dna', area: 'biology',
    title: { el: 'Από το DNA στην πρωτεΐνη', en: 'From DNA to protein' },
    about: { el: 'Μεταγραφή και μετάφραση. Αλλάξτε μία βάση και δείτε τι κάνει η μετάλλαξη στο πεπτίδιο.', en: 'Transcription and translation. Change one base and see what the mutation does to the peptide.' },
    fits: [{ grade: 'C', chapter: /γενετικησ πληροφοριασ|γενετικο υλικο|μεταλλαξ/ }, { grade: 'B', chapter: /γενετικη/ }],
    words: /\bdna\b|\brna\b|μεταγραφη|μεταφραση (του|τησ|σε)|κωδικονι|μεταλλαξ|codon|mutation|transcription/,
  },
  {
    id: 'culture', area: 'biology',
    title: { el: 'Καλλιέργεια μικροοργανισμών', en: 'Growing microorganisms' },
    about: { el: 'Κλειστή ή συνεχής καλλιέργεια: λανθάνουσα, εκθετική, στατική φάση και φάση θανάτου.', en: 'Closed or continuous culture: lag, exponential, stationary and death phase.' },
    fits: [{ grade: 'C', chapter: /βιοτεχνολογιασ$|μεθοδολογια τησ βιοτεχνολογιασ|μικροοργανισμ/ }],
    words: /καλλιεργει|μικροοργανισμ|βακτηρι|bacteria|culture/,
  },
  {
    id: 'selection', area: 'biology',
    title: { el: 'Φυσική επιλογή', en: 'Natural selection' },
    about: { el: 'Βακτήρια και αντιβιοτικό: πώς τα λίγα ανθεκτικά γίνονται σχεδόν όλα, γενιά με τη γενιά.', en: 'Bacteria and an antibiotic: how the few resistant ones become nearly all, generation by generation.' },
    fits: [{ grade: 'C', chapter: /εξελιξη/ }, { grade: 'B', chapter: /εξελιξη/ }],
    words: /φυσικη επιλογη|εξελιξη των ειδων|ανθεκτικ|natural selection|evolution/,
  },

  {
    id: 'glossa', area: 'informatics',
    title: { el: 'Εκτέλεση ΓΛΩΣΣΑΣ', en: 'Run ΓΛΩΣΣΑ' },
    about: { el: 'Γράψτε ένα πρόγραμμα σε ΓΛΩΣΣΑ και τρέξτε το: έξοδος, πίνακας τιμών και μηνύματα λαθών.', en: 'Write a program in ΓΛΩΣΣΑ (the Greek teaching language) and run it: output, value table and error messages.' },
    fits: [{ grade: 'C', chapter: /προγραμματισ|επιλογη|υποπρογραμματα|πινακεσ|αλγοριθμ|εκσφαλματωση/ }, { grade: 'B', chapter: /υπολογιστων/ }],
    words: /(^|[^α-ω])γλωσσα(σ)? (προγραμματισμ|αεππ)|αεππ|ψευδογλωσσα|ψευδοκωδικ|glossa/,
  },
  {
    id: 'sorting', area: 'informatics',
    title: { el: 'Ταξινόμηση', en: 'Sorting' },
    about: { el: 'Φυσαλίδα, επιλογή, εισαγωγή: βήμα βήμα, με μέτρηση συγκρίσεων και αντιμεταθέσεων.', en: 'Bubble, selection, insertion: step by step, counting comparisons and swaps.' },
    fits: [{ grade: 'C', chapter: /δομεσ δεδομενων|πινακεσ/ }],
    words: /ταξινομησ|φυσαλιδ|sort/,
  },
  {
    id: 'search', area: 'informatics',
    title: { el: 'Αναζήτηση', en: 'Searching' },
    about: { el: 'Σειριακή και δυαδική αναζήτηση στον ίδιο πίνακα: πόσες θέσεις κοιτάζει η καθεμία;', en: 'Serial and binary search in the same array: how many places does each look at?' },
    fits: [{ grade: 'C', chapter: /δομεσ δεδομενων|πινακεσ|σχεδιασησ αλγοριθμων/ }],
    words: /(σειριακ|δυαδικ)\S* αναζητησ|αναζητηση σε πινακα|binary search|serial search/,
  },
  {
    id: 'stack', area: 'informatics',
    title: { el: 'Στοίβα και ουρά', en: 'Stack and queue' },
    about: { el: 'Ώθηση, απώθηση, εισαγωγή και εξαγωγή σε πίνακα, με τους δείκτες top, front και rear.', en: 'Push, pop, enqueue and dequeue in an array, with the top, front and rear pointers.' },
    fits: [{ grade: 'C', chapter: /δομεσ δεδομενων/ }],
    words: /στοιβα|(?<![α-ω])ουρα(?![α-ω])|ωθηση|απωθηση|stack|queue/,
  },
];

export const labById = (id: string): LabInfo | undefined => LABS.find((l) => l.id === id);

const fold = (s: string) => s.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').replace(/ς/g, 'σ').normalize('NFC').trim();

/** Experiments for a part of a book: the chapter's own first. */
export function labsForChapter(grade: LykeioGrade, area: LykeioArea, chapterTitles: Array<string | undefined>): LabInfo[] {
  const text = fold(chapterTitles.filter(Boolean).join(' · '));
  return LABS.filter((l) => l.fits.some((f) => f.grade === grade && (f.area ?? l.area) === area && (!f.chapter || f.chapter.test(text))));
}

/** The experiment somebody asks for by name or topic, null when none is clearly meant. */
export function findLab(text: string): LabInfo | null {
  const t = fold(text);
  const exact = LABS.find((l) => t.includes(fold(l.title.el)) || t.includes(fold(l.title.en)));
  return exact ?? LABS.find((l) => l.words.test(t)) ?? null;
}

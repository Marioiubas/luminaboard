import type { LykeioArea, LykeioGrade } from '../books/types';

/**
 * The laboratory's experiments: names, what each is for, where it fits in the Λύκειο and the
 * words that ask for it. No drawing here, so the server (Lumina) and the home page can use it.
 */
export type LabArea = 'physics' | 'maths' | 'chemistry' | 'biology' | 'informatics' | 'economics' | 'classics';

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
    id: 'motion', area: 'physics',
    title: { el: 'Ευθύγραμμη κίνηση', en: 'Motion on a line' },
    about: { el: 'Ένα αυτοκίνητο σε ευθύ δρόμο μαζί με τα διαγράμματα θέσης και ταχύτητας. Επιτάχυνση, μετατόπιση, διάστημα.', en: 'A car on a straight road next to its position and speed graphs. Acceleration, displacement, distance.' },
    fits: [{ grade: 'A', chapter: /ευθυγραμμη κινηση/ }],
    words: /ευθυγραμμ|^(?!.*(?:πτωσ|πεφτ|fall|κυκλικ|κεντρομολ|circular|centripetal)).*(?:επιταχυν|acceleration)|straight.line motion/,
  },
  {
    id: 'projectile', area: 'physics',
    title: { el: 'Βολές', en: 'Projectiles' },
    about: { el: 'Οριζόντια και πλάγια βολή στη Γη, στη Σελήνη ή στον Άρη. Τροχιά, ταχύτητα, βεληνεκές.', en: 'Horizontal and angled throws on Earth, the Moon or Mars. Path, velocity, range.' },
    fits: [{ grade: 'B', chapter: /(?<![α-ω])βολη|καμπυλογραμμ/ }],
    words: /^(?!.*(?:κατακορυφ|vertical|straight (?:up|down))).*(?:(?<![α-ω])βολ(η|ησ|εσ|ων)(?![α-ω])|throw(?! (?:an? |the |two |some )?(?:dice|die|coin)))|βεληνεκ|projectile/,
  },
  {
    id: 'freefall', area: 'physics',
    title: { el: 'Ελεύθερη πτώση', en: 'Free fall' },
    about: { el: 'Σώμα που πέφτει ή ρίχνεται κατακόρυφα από όποιο ύψος θέλετε, στη Γη, στη Σελήνη ή στον Άρη. Ύψος, ταχύτητα, ενέργειες.', en: 'A body dropped, or thrown straight up or down, from any height, on Earth, the Moon or Mars. Height, speed, energies.' },
    fits: [{ grade: 'A', chapter: /δυναμικη σε μια διασταση|διατηρηση τησ μηχανικησ/ }],
    words: /ελευθερ\S* πτωσ|(?:^| )πτωσησ? (?:ενοσ |του |των |μιασ )?(?:σωμα|σφαιρ|μπαλ|πετρ)|(?:^| )(?:πεφτ|πεσ(?:ει|ουν)|αφην|αφησ|ασε|ριχν|ριξ|πετ(?:α|αξ))(?=.*(?:σωμα|μπαλ|πετρ|σφαιρ|αντικειμεν|μηλο|κερμα|βαρο))(?=.*(?:υψο[συ]|\d ?(?:μετρ|m(?![α-ωa-z]))|ψηλα|κτιρι|μπαλκονι|γκρεμο|πυργο|ταρατσα))|(?:μπαλ|πετρ|σωμα|σφαιρ|αντικειμεν)\S*(?: που)? (?:πεφτ|να πεσ)|κατακορυφ\S* (?:βολ|ριψ|κινησ)|free.?fall|falling (?:body|bodies|ball|object|stone)|\b(?:drop|fall)\S*\b(?=.*\b(?:ball|stone|rock|body|object|mass|apple|coin|it)\b)(?=.*(?:\bheight|\btall|\bbuilding|\btower|\bcliff|\d ?m))|(?:ball|stone|rock|body|object) (?:falls|falling|dropped)|\bthrow\S* .{0,30}(?:straight (?:up|down)|vertical)|vertical (?:throw|motion)/,
  },
  {
    id: 'incline', area: 'physics',
    title: { el: 'Κεκλιμένο επίπεδο και τριβή', en: 'Slope and friction' },
    about: { el: 'Πότε ξεκινά να γλιστρά ένα σώμα; Βάρος, κάθετη δύναμη, στατική τριβή και τριβή ολίσθησης.', en: 'When does a body start to slide? Weight, normal force, static and kinetic friction.' },
    fits: [{ grade: 'A', chapter: /δυναμικη|δυναμεισ/ }],
    words: /κεκλιμεν|τριβη|incline|slope|friction/,
  },
  {
    id: 'circuit-builder', area: 'physics',
    title: { el: 'Φτιάξε κύκλωμα', en: 'Build a circuit' },
    about: { el: 'Πηγές, αντιστάτες, λάμπες, διακόπτες και όργανα σε πλέγμα. Ό,τι κύκλωμα θέλετε, με τα ρεύματα και τις τάσεις του.', en: 'Sources, resistors, lamps, switches and meters on a grid. Any circuit you like, with its currents and voltages.' },
    fits: [{ grade: 'B', chapter: /kirchhoff|συνδεσμολογια/ }],
    words: /(φτιαξ|κατασκευ|σχεδιασ|δικο)\S*.{0,20} κυκλωμα|kirchhoff|κιρχοφ|(build|make).{0,20}circuit|αμπερομετρ|βολτομετρ/,
  },
  {
    id: 'circuit', area: 'physics',
    title: { el: 'Κύκλωμα με δύο αντιστάσεις', en: 'Circuit with two resistors' },
    about: { el: 'Σειρά ή παράλληλα; Ρεύμα, τάσεις και ισχύς, με πηγή που έχει εσωτερική αντίσταση.', en: 'Series or parallel? Current, voltages and power, with a source that has internal resistance.' },
    fits: [{ grade: 'B', chapter: /ηλεκτρικο ρευμα/ }],
    words: /κυκλωμα|αντιστασ(?!\S* (?:του |απο τον )?αερα)|(?<![α-ω])ωμ(?![α-ω])|ρευμα|circuit|resistor|ohm/,
  },
  {
    id: 'circular', area: 'physics',
    title: { el: 'Ομαλή κυκλική κίνηση', en: 'Uniform circular motion' },
    about: { el: 'Σώμα δεμένο σε νήμα που κάνει κύκλους με σταθερή ταχύτητα: περίοδος, γωνιακή ταχύτητα, κεντρομόλος δύναμη. Κόψτε το νήμα και δείτε προς τα πού φεύγει.', en: 'A body on a string going round at a steady speed: period, angular velocity, centripetal force. Cut the string and see which way it goes.' },
    fits: [{ grade: 'B', chapter: /κεντρομολο|κυκλικη κινηση/ }],
    words: /κυκλικη(?:σ)? κινηση|κεντρομολ|κυκλικη τροχια|circular (?:motion|path)|centripetal/,
  },
  {
    id: 'orbit', area: 'physics',
    title: { el: 'Δορυφόροι', en: 'Satellites' },
    about: { el: 'Εκτόξευση από διάφορα ύψη: κύκλος, έλλειψη, πτώση ή διαφυγή από τη Γη.', en: 'Thrown sideways from high above: circle, ellipse, fall or escape from the Earth.' },
    fits: [{ grade: 'B', chapter: /κεντρομολο|κυκλικη κινηση|βαρυτικο πεδιο|ταχυτητα διαφυγησ/ }],
    words: /δορυφορ|ταχυτητα διαφυγησ|satellite|orbit|escape speed/,
  },
  {
    id: 'gas', area: 'physics',
    title: { el: 'Ιδανικό αέριο', en: 'Ideal gas' },
    about: { el: 'Μόρια σε δοχείο με έμβολο: πίεση, όγκος, θερμοκρασία και ταχύτητα των μορίων.', en: 'Molecules under a piston: pressure, volume, temperature and how fast molecules move.' },
    fits: [{ grade: 'B', chapter: /αεριων|θερμοδυναμικ/ }, { grade: 'C', chapter: /αεριων|θερμοδυναμικ/ }, { grade: 'A', area: 'chemistry', chapter: /στοιχειομετρια/ }],
    words: /αεριο|αερια(?![α-ω])|αεριων|εμβολο|gas\b|pressure/,
  },
  {
    id: 'charges', area: 'physics',
    title: { el: 'Ηλεκτρικό πεδίο', en: 'Electric field' },
    about: { el: 'Σύρετε φορτία και δείτε δυναμικές γραμμές, ένταση και δυναμικό σε όποιο σημείο θέλετε.', en: 'Drag charges and see field lines, field strength and potential wherever you like.' },
    fits: [{ grade: 'B', chapter: /coulomb|ηλεκτρικο πεδιο/ }, { grade: 'C', chapter: /ηλεκτρικο πεδιο/ }],
    words: /ηλεκτρικ[οα] πεδι|δυναμικ(ησ|εσ) γραμμ|coulomb|κουλομπ|σημειακ\S* φορτι|electric field|charges/,
  },
  {
    id: 'magnetic', area: 'physics',
    title: { el: 'Φορτίο σε μαγνητικό πεδίο', en: 'Charge in a magnetic field' },
    about: { el: 'Η δύναμη Lorentz στρίβει το φορτίο σε κύκλο. Ακτίνα και περίοδος.', en: 'The Lorentz force bends a charge into a circle. Radius and period.' },
    fits: [{ grade: 'C', chapter: /μαγνητικο πεδιο/ }],
    words: /(?<!ηλεκτρο)μαγνητικο πεδιο|lorentz|λορεντζ|magnetic field/,
  },
  {
    id: 'induction', area: 'physics',
    title: { el: 'Επαγωγή και εναλλασσόμενη τάση', en: 'Induction and alternating voltage' },
    about: { el: 'Πλαίσιο που στρέφεται σε μαγνητικό πεδίο: μαγνητική ροή, τάση, ενεργές τιμές.', en: 'A coil turning in a magnetic field: flux, voltage, effective values.' },
    fits: [{ grade: 'C', chapter: /ηλεκτρομαγνητικη επαγωγη/ }],
    words: /ηλεκτρομαγνητικη επαγωγη|εναλλασσομεν|γεννητρια|μαγνητικη ροη|(?<!mathematical )induction|alternating|generator/,
  },
  {
    id: 'carnot', area: 'physics',
    title: { el: 'Μηχανή Carnot', en: 'Carnot engine' },
    about: { el: 'Ο κύκλος βήμα βήμα στο διάγραμμα p–V: θερμότητες, έργο, απόδοση.', en: 'The cycle step by step on the p–V graph: heat, work, efficiency.' },
    fits: [{ grade: 'B', chapter: /θερμικεσ μηχανεσ|carnot|δευτεροσ θερμοδυναμικοσ/ }, { grade: 'C', chapter: /θερμοδυναμικη/ }],
    words: /carnot|καρνο|θερμικ\S* μηχαν|heat engine/,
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
    words: /^(?!.*(?:εκκρεμ|pendul)).*(?:ταλαντωσ|ελατηρι|αποσβεσ|oscillat|spring|harmonic)/,
  },
  {
    id: 'pendulum', area: 'physics',
    title: { el: 'Απλό εκκρεμές', en: 'Simple pendulum' },
    about: { el: 'Σώμα κρεμασμένο από νήμα που αιωρείται: μήκος, γωνία, μάζα και g. Περίοδος, ταχύτητα, ενέργειες και η τάση του νήματος.', en: 'A body swinging on a string: length, angle, mass and g. Period, speed, energies and the pull of the string.' },
    fits: [{ grade: 'C', chapter: /ταλαντωσ/ }, { grade: 'A', chapter: /διατηρηση τησ μηχανικησ/ }],
    words: /εκκρεμ|pendul|swinging (?:ball|body|weight)/,
  },
  {
    id: 'doppler', area: 'physics',
    title: { el: 'Φαινόμενο Doppler', en: 'Doppler effect' },
    about: { el: 'Πηγή ήχου που κινείται: τα κύματα πυκνώνουν μπροστά και αραιώνουν πίσω.', en: 'A sound source that moves: waves squeezed ahead and spread out behind.' },
    fits: [{ grade: 'C', chapter: /doppler/ }],
    words: /doppler|ντοπλερ/,
  },
  {
    id: 'rolling', area: 'physics',
    title: { el: 'Κύλιση στερεών', en: 'Rolling bodies' },
    about: { el: 'Σφαίρα, δίσκος και δακτύλιος στο ίδιο κεκλιμένο: ποιος φτάνει πρώτος και γιατί;', en: 'A ball, a disc and a ring down the same slope: which one wins, and why?' },
    fits: [{ grade: 'C', chapter: /στερεου σωματοσ/ }],
    words: /κυλιση|κυλιετ|κυλουν|κυλαν|ροπη αδρανειασ|rolling|moment of inertia/,
  },
  {
    id: 'photoelectric', area: 'physics',
    title: { el: 'Φωτοηλεκτρικό φαινόμενο', en: 'Photoelectric effect' },
    about: { el: 'Φως σε μέταλλο: ποιο χρώμα βγάζει ηλεκτρόνια και πόση ενέργεια έχουν;', en: 'Light on a metal: which colour pulls electrons out, and with how much energy?' },
    fits: [{ grade: 'C', chapter: /φωτοηλεκτρικο/ }],
    words: /φωτοηλεκτρ|εργο εξαγωγησ|photoelectric/,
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
    id: 'studio', area: 'physics',
    title: { el: 'Στούντιο προσομοιώσεων', en: 'Simulation studio' },
    about: { el: 'Περιγράψτε ένα φαινόμενο με λόγια και η Lumina φτιάχνει την προσομοίωση, με ελεγμένες μονάδες και αριθμούς.', en: 'Describe a phenomenon in words and Lumina builds the simulation, with units and numbers checked.' },
    fits: [],
    words: /στουντιο\S* προσομοιωσ|προσομοιωση με λογια|φθινουσ\S* ταλαντωσ|αντισταση (?:του |απο τον )?αερα|(ψυξη|κρυωνει) \S* ?καφε|φορτιση \S* ?πυκνωτ|διαδοση \S* ?(γριπη|επιδημια)|simulation studio|damped oscillat|air resistance|epidemic/,
  },
  {
    id: 'custom', area: 'maths',
    title: { el: 'Δικό σας πείραμα', en: 'Your own experiment' },
    about: { el: 'Γράψτε όποιον τύπο θέλετε: κάθε γράμμα γίνεται ρυθμιστικό. Γράφημα ή κίνηση στο επίπεδο.', en: 'Write any formula: every letter becomes a slider. A graph, or motion on a plane.' },
    fits: [{ grade: 'A', chapter: /μελετη βασικων συναρτησεων/ }, { grade: 'B', chapter: /εκθετικη συναρτηση|αημx/ }],
    words: /δικ(ο|οσ|η|ησ|ου) (μου|μασ|σασ) (πειραμα|τυπο|συναρτηση)|(your|my|our) own (experiment|formula|function)/,
  },
  {
    id: 'maths-studio', area: 'maths',
    title: { el: 'Μελέτη συνάρτησης', en: 'Study of a function' },
    about: { el: 'Μονοτονία, ακρότατα, κυρτότητα, ασύμπτωτες, ανισώσεις, εφαπτομένες, εμβαδά και όρια οποιασδήποτε συνάρτησης: ακριβείς τιμές, βήμα βήμα.', en: 'Monotonicity, extrema, convexity, asymptotes, inequalities, tangents, areas and limits of any function: exact values, step by step.' },
    fits: [{ grade: 'C', chapter: /διαφορικ|ολοκληρωτικ|οριο/ }, { grade: 'B', chapter: /πολυωνυμα -|πολυωνυμα$|εκθετικη συναρτηση|λογαριθμικη συναρτηση|μονοτονια|εκθετικη και|ιδιοτητεσ συναρτησεων/ }, { grade: 'A', chapter: /ανισωσεισ/ }],
    words: /μελετη (τησ |μιασ )?συναρτησ|πινακα(σ)? (προσημων|μεταβολων)|προσημο συναρτησ|μονοτονι|ακροτατ|ασυμπτωτ|κυρτοτητ|σημει(α|ο|ων) καμπησ|μαθηματικο εργαστηρι|ανισωσ|study of a function|curve sketching|sign table|monotonic|extrema|asymptote|convexity|inflection|inequalit/,
  },
  {
    id: 'solution-check', area: 'maths',
    title: { el: 'Έλεγχος λύσης', en: 'Check a solution' },
    about: { el: 'Γράψτε μια λύση γραμμή γραμμή: βρίσκει το πρώτο βήμα που δεν προκύπτει από το προηγούμενο και λέει ποιο λάθος έγινε.', en: 'Write a solution line by line: it finds the first step that does not follow from the one before and says which slip was made.' },
    fits: [{ grade: 'A', chapter: /εξισωσεισ|ανισωσεισ|πραγματικοι αριθμοι/ }, { grade: 'B', chapter: /πολυωνυμα|εκθετικη|λογαριθμικη/ }, { grade: 'C', chapter: /διαφορικ|ολοκληρωτικ/ }],
    words: /ελεγχο(σ)? (τησ |μιασ )?(λυσ|πραξ)|(πρωτο|λαθοσ) (λαθοσ|βημα)|βρεσ το λαθοσ|check (a|the|my) solution|first (mistake|wrong step)|find the mistake/,
  },
  {
    id: 'quadratic', area: 'maths',
    title: { el: 'Τριώνυμο', en: 'Quadratic' },
    about: { el: 'Παραβολή, διακρίνουσα, ρίζες, κορυφή και πρόσημο, όλα μαζί καθώς αλλάζουν τα α, β, γ.', en: 'Parabola, discriminant, roots, vertex and sign together, as a, b, c change.' },
    fits: [{ grade: 'A', chapter: /(?<!ανισ)(?<![α-ω])εξισωσεισ|ανισωσεισ|μελετη βασικων/ }],
    words: /τριωνυμο|δευτεροβαθμι|δευτερου βαθμου|διακρινουσα|quadratic|discriminant/,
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
    id: 'linear-system', area: 'maths',
    title: { el: 'Γραμμικό σύστημα 2×2', en: '2×2 linear system' },
    about: { el: 'Δύο εξισώσεις, δύο ευθείες: πότε έχει λύση, καμία ή άπειρες; Ορίζουσες.', en: 'Two equations, two lines: one solution, none or infinitely many? Determinants.' },
    fits: [{ grade: 'B', chapter: /γραμμικα συστηματα/ }, { grade: 'C', chapter: /γραμμικα συστηματα/ }],
    words: /γραμμικ\S* συστηματ|γραμμικο συστημα|συστημα\S* (δυο )?εξισωσ|οριζουσ|linear system|simultaneous/,
  },
  {
    id: 'vectors', area: 'maths',
    title: { el: 'Διανύσματα', en: 'Vectors' },
    about: { el: 'Σύρετε δύο διανύσματα: άθροισμα, γραμμικός συνδυασμός, εσωτερικό γινόμενο, προβολή.', en: 'Drag two vectors: sum, linear combination, inner product, projection.' },
    fits: [{ grade: 'B', chapter: /διανυσμα/ }],
    words: /διανυσμα|εσωτερικο γινομενο|vector|dot product|inner product/,
  },
  {
    id: 'progressions', area: 'maths',
    title: { el: 'Πρόοδοι', en: 'Progressions' },
    about: { el: 'Αριθμητική και γεωμετρική πρόοδος με όρους, αθροίσματα και άθροισμα απείρων όρων.', en: 'Arithmetic and geometric progressions with terms, sums and the sum of infinitely many.' },
    fits: [{ grade: 'A', chapter: /προοδοι/ }],
    words: /προοδο[σιυ]|(?<![α-ω])προοδων|progression/,
  },
  {
    id: 'conics', area: 'maths',
    title: { el: 'Κωνικές τομές', en: 'Conic sections' },
    about: { el: 'Κύκλος, έλλειψη, παραβολή, υπερβολή: εστίες, εκκεντρότητα και ο ορισμός τους με ένα σημείο που κινείται.', en: 'Circle, ellipse, parabola, hyperbola: foci, eccentricity and their definition with a moving point.' },
    fits: [{ grade: 'B', chapter: /κωνικ/ }],
    words: /κωνικ|ελλειψη|υπερβολη|εστι(α|εσ)|conic|ellipse|hyperbola/,
  },
  {
    id: 'probability', area: 'maths',
    title: { el: 'Πιθανότητες', en: 'Probability' },
    about: { el: 'Ζάρια, κέρμα ή δική σας πιθανότητα: ρίξτε χίλιες φορές και δείτε πού πάει η σχετική συχνότητα.', en: 'Dice, a coin or your own chance: throw a thousand times and watch the relative frequency.' },
    fits: [{ grade: 'A', chapter: /πιθανοτητεσ/ }],
    words: /πιθανοτητ|(?<![α-ω])ζαρι|(?<![α-ω])κερμα(?![α-ω])|σχετικη συχνοτητα|probabilit|(?<![a-z])dice|toss/,
  },
  {
    id: 'statistics', area: 'maths',
    title: { el: 'Στατιστική με δικά σας δεδομένα', en: 'Statistics with your own data' },
    about: { el: 'Γράψτε αριθμούς από την τάξη: ιστόγραμμα, θηκόγραμμα, μέση τιμή, διάμεσος, τυπική απόκλιση.', en: 'Write numbers from your class: histogram, box plot, mean, median, standard deviation.' },
    fits: [],
    words: /στατιστικ|μεση τιμη|τυπικη αποκλιση|ιστογραμμ|θηκογραμμ|διαμεσοσ(?! τριγ)|statistic|histogram|standard deviation|box plot/,
  },
  {
    id: 'derivative', area: 'maths',
    title: { el: 'Παράγωγος και εφαπτομένη', en: 'Derivative and tangent' },
    about: { el: 'Η τέμνουσα γίνεται εφαπτομένη καθώς h → 0. Κλίση σε κάθε σημείο και η γραφική παράσταση της f΄.', en: 'The secant becomes the tangent as h → 0. Slope at every point and the graph of f′.' },
    fits: [{ grade: 'C', chapter: /διαφορικ/ }],
    words: /παραγωγ(?!ικ|ησ(?![α-ω])|η(?![α-ω]))|εφαπτομεν|κλιση|derivative|tangent/,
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
    id: 'organic', area: 'chemistry',
    title: { el: 'Οργανικές ενώσεις', en: 'Organic compounds' },
    about: { el: 'Διαλέξτε οικογένεια και άνθρακες: συντακτικός τύπος, όνομα και καύση.', en: 'Pick a family and the carbon atoms: structure, name and combustion.' },
    fits: [{ grade: 'B', chapter: /γενικο μεροσ οργανικησ|υδρογονανθρακεσ|αλκοολεσ|καρβοξυλικα/ }, { grade: 'C', chapter: /οργανικη χημεια/ }],
    words: /οργανικ\S* (ενωσ|χημ)|αλκανι|αλκενι|αλκινι|αλκοολ|αλδε[υο]δ|καρβοξυλικ|υδρογονανθρακ|organic|alkane|alkene|alcohol/,
  },
  {
    id: 'balance', area: 'chemistry',
    title: { el: 'Ισοστάθμιση αντιδράσεων', en: 'Balancing equations' },
    about: { el: 'Βάλτε συντελεστές ώσπου τα άτομα να είναι ίσα και στα δύο μέλη.', en: 'Set the coefficients until the atoms are equal on both sides.' },
    fits: [{ grade: 'A', chapter: /χημικεσ αντιδρασεισ|αντιδρασ|στοιχειομετρι/ }],
    words: /ισοσταθμ|στοιχειομετρικ\S* συντελεστ|συντελεστ\S* (?:τησ |μιασ |στην |στη )?(?:χημικ|αντιδρασ)|balanc\w* (?:(?:the|an?|chemical|some) )*(?:equation|reaction)/,
  },
  {
    id: 'calorimetry', area: 'chemistry',
    title: { el: 'Θερμιδομετρία', en: 'Calorimetry' },
    about: { el: 'Διάλυση στερεών στο νερό: άλλα το ζεσταίνουν, άλλα το παγώνουν. Θερμότητα και ενθαλπία.', en: 'Solids dissolving in water: some warm it, some chill it. Heat and enthalpy.' },
    fits: [{ grade: 'C', chapter: /θερμοχημεια/ }],
    words: /θερμιδομετρ|θερμοχημ|ενθαλπι|εξωθερμ|ενδοθερμ|calorimet|enthalpy|exothermic|endothermic/,
  },
  {
    id: 'solution', area: 'chemistry',
    title: { el: 'Αραίωση και ανάμειξη διαλυμάτων', en: 'Diluting and mixing solutions' },
    about: { el: 'Συγκέντρωση πριν και μετά, με τα σωματίδια της διαλυμένης ουσίας στο ποτήρι.', en: 'Concentration before and after, with the dissolved particles in the beaker.' },
    fits: [{ grade: 'A', chapter: /αραιωσ|διαλυματ/ }],
    words: /αραιωσ|αναμειξ|αναμιξ|συγκεντρωση (του )?διαλυμ|dilut|mixing solutions|concentration/,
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
    words: /χημικη ισορροπια|le chatelier|λε σατελιε|(?<!market )(?<!price )equilibrium/,
  },
  {
    id: 'equilibrium-table', area: 'chemistry',
    title: { el: 'Πίνακας ισορροπίας', en: 'Equilibrium table' },
    about: { el: 'Αρχικά – μεταβολή – ισορροπία για έξι αντιδράσεις αερίων: Qc, η εξίσωση με το x, απόδοση, και νέα ισορροπία μετά από κάθε αλλαγή.', en: 'Start – change – equilibrium for six gas reactions: Qc, the equation for x, the yield, and a new equilibrium after every change.' },
    fits: [{ grade: 'C', chapter: /χημικη ισορροπια/ }],
    words: /σταθερα\S* (τησ )?(χημικησ )?ισορροπιασ|αποδοση (τησ )?αντιδρασ|πηλικο αντιδρασ|\bkc\b|\bqc\b|equilibrium constant|ice table/,
  },
  {
    id: 'acid-table', area: 'chemistry',
    title: { el: 'Πίνακας οξέων και βάσεων', en: 'Acid–base table' },
    about: { el: 'Αναμείξτε δύο διαλύματα: τι αντιδρά, τι μένει, πίνακας ιοντισμού και pH βήμα βήμα, με έλεγχο των προσεγγίσεων.', en: 'Mix two solutions: what reacts, what is left, the ionisation table and the pH step by step, with a check of the approximations.' },
    fits: [{ grade: 'C', chapter: /οξεα|ιοντικη|ιοντων|βασεισ/ }],
    words: /ιοντισμ|εξουδετερωσ|ionisation|ionization|neutrali[sz]ation/,
  },
  {
    id: 'buffer', area: 'chemistry',
    title: { el: 'Ρυθμιστικό διάλυμα', en: 'Buffer solution' },
    about: { el: 'Το ίδιο οξύ ή βάση σε ρυθμιστικό και σε νερό: πόσο αλλάζει το pH;', en: 'The same acid or base in a buffer and in water: how far does the pH move?' },
    fits: [{ grade: 'C', chapter: /ρυθμιστικα διαλυματα|ιοντικη ισορροπια/ }],
    words: /ρυθμιστικ\S* διαλυμ|buffer/,
  },
  {
    id: 'titration', area: 'chemistry',
    title: { el: 'Ογκομέτρηση', en: 'Titration' },
    about: { el: 'Πρότυπο NaOH σε οξύ, σταγόνα σταγόνα: καμπύλη του pH, ισοδύναμο σημείο και δείκτες.', en: 'Standard NaOH into an acid, drop by drop: the pH curve, equivalence point and indicators.' },
    fits: [{ grade: 'C', chapter: /οξεα|ιοντικη|ιοντων|βασεισ|ογκομετρηση/ }],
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
    id: 'osmosis', area: 'biology',
    title: { el: 'Ώσμωση', en: 'Osmosis' },
    about: { el: 'Ερυθρό αιμοσφαίριο ή φυτικό κύτταρο σε αλατόνερο: φουσκώνει, σπάει ή ζαρώνει;', en: 'A red blood cell or a plant cell in salt water: does it swell, burst or shrink?' },
    fits: [{ grade: 'A', chapter: /ωσμορρυθμιση/ }, { grade: 'C', chapter: /πλασματικη μεμβρανη/ }],
    words: /[οω]σμωσ|αιμολυσ|πλασμολυσ|υποτονικ|υπερτονικ|ισοτονικ|osmosis|hypotonic|hypertonic/,
  },
  {
    id: 'dna', area: 'biology',
    title: { el: 'Από το DNA στην πρωτεΐνη', en: 'From DNA to protein' },
    about: { el: 'Μεταγραφή και μετάφραση. Αλλάξτε μία βάση και δείτε τι κάνει η μετάλλαξη στο πεπτίδιο.', en: 'Transcription and translation. Change one base and see what the mutation does to the peptide.' },
    fits: [{ grade: 'C', chapter: /γενετικησ πληροφοριασ|γενετικο υλικο|μεταλλαξ/ }, { grade: 'B', chapter: /γενετικη/ }],
    words: /\bdna\b|\brna\b|μεταγραφη|μεταφραση (του|τησ|σε)|κωδικονι|μεταλλαξ|codon|mutation|transcription/,
  },
  {
    id: 'genetics', area: 'biology',
    title: { el: 'Διασταυρώσεις', en: 'Genetic crosses' },
    about: { el: 'Τετράγωνο του Punnett για μονοϋβριδισμό, διυβριδισμό, ατελή επικράτηση, ομάδες αίματος, θνησιγόνα και φυλοσύνδετα, με τυχαίους απογόνους.', en: 'Punnett squares for one and two pairs, incomplete dominance, blood groups, lethal alleles and X-linked genes, with descendants at random.' },
    fits: [{ grade: 'C', chapter: /μενδελικη/ }],
    words: /διασταυρωσ|μενδελ|κληρονομικοτητ|punnett|υβριδισμ|φυλοσυνδετ|ομαδ\S* αιματοσ|θνησιγον|blood group|mendel|inheritance|genetic cross/,
  },
  {
    id: 'pedigree', area: 'biology',
    title: { el: 'Γενεαλογικό δέντρο', en: 'Family tree' },
    about: { el: 'Ποιοι τρόποι κληρονομικότητας είναι δυνατοί και ποια οικογένεια αποκλείει τους άλλους· γονότυποι και πιθανότητα για το επόμενο παιδί.', en: 'Which ways of inheritance are possible and which family rules out the others; genotypes and the chance for the next child.' },
    fits: [{ grade: 'C', chapter: /μενδελικη/ }],
    words: /γενεαλογικ|τροπο\S* κληρονομ|pedigree|family tree/,
  },
  {
    id: 'culture', area: 'biology',
    title: { el: 'Καλλιέργεια μικροοργανισμών', en: 'Growing microorganisms' },
    about: { el: 'Κλειστή ή συνεχής καλλιέργεια: λανθάνουσα, εκθετική, στατική φάση και φάση θανάτου.', en: 'Closed or continuous culture: lag, exponential, stationary and death phase.' },
    fits: [{ grade: 'C', chapter: /βιοτεχνολογιασ$|μεθοδολογια τησ βιοτεχνολογιασ|μικροοργανισμ/ }],
    words: /καλλιεργει|μικροοργανισμ|βακτηρι|bacteria|culture/,
  },
  {
    id: 'immunity', area: 'biology',
    title: { el: 'Ανοσία και εμβόλια', en: 'Immunity and vaccines' },
    about: { el: 'Αντισώματα μετά από εμβόλιο, λοίμωξη ή ορό: γιατί η δεύτερη φορά είναι αλλιώς;', en: 'Antibodies after a vaccine, an infection or serum: why is the second time different?' },
    fits: [{ grade: 'A', chapter: /λεμφικο/ }, { grade: 'B', chapter: /ανοσια/ }],
    words: /ανοσ(ι|ο)|εμβολι[οαω]|αντισωμα|immun|vaccin|antibod/,
  },
  {
    id: 'populations', area: 'biology',
    title: { el: 'Θηρευτές και θηράματα', en: 'Predators and prey' },
    about: { el: 'Λαγοί και αλεπούδες: πώς ανεβοκατεβαίνουν οι πληθυσμοί σε ένα οικοσύστημα.', en: 'Hares and foxes: how populations rise and fall in an ecosystem.' },
    fits: [{ grade: 'B', chapter: /οικοσυστ|πληθυσμοσ/ }],
    words: /θηρευτ|θηραμα|λαγο\S* και|αλεπου|οικοσυστημ|predator|(?<![a-z])prey|ecosystem/,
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
    title: { el: 'Εργαστήριο ΓΛΩΣΣΑΣ', en: 'ΓΛΩΣΣΑ workbench' },
    about: { el: 'Γράψτε και τρέξτε πρόγραμμα σε ΓΛΩΣΣΑ, εντολή εντολή, με πίνακα τιμών και 18 ασκήσεις που διορθώνονται αμέσως.', en: 'Write and run a program in ΓΛΩΣΣΑ (the Greek teaching language), one command at a time, with a value table and 18 exercises marked at once.' },
    fits: [{ grade: 'C', chapter: /προγραμματισ|επιλογη|υποπρογραμματα|πινακεσ|αλγοριθμ|εκσφαλματωση/ }, { grade: 'B', chapter: /υπολογιστων/ }],
    words: /(^|[^α-ω])γλωσσα(σ)? (προγραμματισμ|αεππ)|αεππ|ψευδογλωσσα|ψευδοκωδικ|glossa|(εργαστηριο|προγραμμα|προγραμματα|ασκηση|ασκησεισ) (τησ |σε |στη |με )?γλωσσα/,
  },
  {
    id: 'logic', area: 'informatics',
    title: { el: 'Πίνακας αληθείας', en: 'Truth table' },
    about: { el: 'Γράψτε μια συνθήκη με ΚΑΙ, Ή, ΟΧΙ και συγκρίνετέ τη με μια άλλη.', en: 'Write a condition with AND, OR, NOT and compare it with another one.' },
    fits: [{ grade: 'C', chapter: /επιλογη και επαναληψη|βασικα στοιχεια προγραμματισμου/ }],
    words: /πινακ\S* αληθειασ|λογικ\S* (πραξ|εκφρασ|τελεστ|συνθηκ)|truth table|logical? (operator|expression)|boolean/,
  },
  {
    id: 'binary', area: 'informatics',
    title: { el: 'Δυαδικό σύστημα', en: 'Binary numbers' },
    about: { el: 'Οκτώ διακόπτες φτιάχνουν έναν αριθμό. Δυαδικό, οκταδικό, δεκαεξαδικό και διαδοχικές διαιρέσεις.', en: 'Eight switches make a number. Binary, octal, hexadecimal and repeated division.' },
    fits: [{ grade: 'A', chapter: /υλικο υπολογιστων/ }],
    words: /δυαδικ\S* (συστημα|αριθμ|ψηφι)|δεκαεξαδικ|οκταδικ|συστημ\S* αριθμησησ|binary number|hexadecimal|octal/,
  },
  {
    id: 'sorting', area: 'informatics',
    title: { el: 'Ταξινόμηση', en: 'Sorting' },
    about: { el: 'Φυσαλίδα, επιλογή, εισαγωγή: βήμα βήμα, με μέτρηση συγκρίσεων και αντιμεταθέσεων.', en: 'Bubble, selection, insertion: step by step, counting comparisons and swaps.' },
    fits: [{ grade: 'C', chapter: /δομεσ δεδομενων|πινακεσ/ }],
    words: /ταξινομησ|φυσαλιδ|sort/,
  },
  {
    id: 'tree', area: 'informatics',
    title: { el: 'Δυαδικό δέντρο αναζήτησης', en: 'Binary search tree' },
    about: { el: 'Βάλτε αριθμούς, δείτε το δέντρο να φτιάχνεται, ψάξτε και διασχίστε το βήμα βήμα.', en: 'Put in numbers, see the tree grow, search it and walk through it step by step.' },
    fits: [{ grade: 'C', chapter: /δομεσ δεδομενων/ }],
    words: /δυαδικ\S* δε[ν]?[δτ]ρ|δεν[δτ]ρ\S* αναζητησ|διασχιση|(binary|search) tree|tree traversal/,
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
  {
    id: 'ppf', area: 'economics',
    title: { el: 'Παραγωγικές δυνατότητες', en: 'Production possibilities' },
    about: { el: 'Δύο αγαθά με περιορισμένους συντελεστές: εφικτοί συνδυασμοί και κόστος ευκαιρίας.', en: 'Two goods with limited resources: what is possible, and the opportunity cost.' },
    fits: [{ grade: 'C', chapter: /βασικεσ οικονομικεσ εννοιεσ/ }],
    words: /παραγωγικ\S* δυνατοτητ|(?<![α-ω])κπδ(?![α-ω])|κοστ\S* ευκαιρια|production possib|opportunity cost/,
  },
  {
    id: 'elasticity', area: 'economics',
    title: { el: 'Ελαστικότητα ζήτησης', en: 'Elasticity of demand' },
    about: { el: 'Ελαστικότητα σημείου και τόξου, και τι παθαίνει η συνολική δαπάνη όταν αλλάζει η τιμή.', en: 'Point and arc elasticity, and what a new price does to total spending.' },
    fits: [{ grade: 'C', chapter: /ζητηση/ }],
    words: /ελαστικοτητ|συνολικ\S* δαπαν|elasticit/,
  },
  {
    id: 'demand', area: 'economics',
    title: { el: 'Ζήτηση και μετατόπιση', en: 'Demand and its shift' },
    about: { el: 'Κίνηση πάνω στην καμπύλη ζήτησης ή μετατόπιση ολόκληρης της καμπύλης;', en: 'A move along the demand curve, or a shift of the whole curve?' },
    fits: [{ grade: 'C', chapter: /ζητηση/ }],
    words: /(καμπυλ|νομ|μετατοπισ)\S*( \S+)? (τησ )?ζητησησ|demand curve|law of demand|shift of demand/,
  },
  {
    id: 'production', area: 'economics',
    title: { el: 'Συνολικό, μέσο και οριακό προϊόν', en: 'Total, average and marginal product' },
    about: { el: 'Προσθέτουμε εργάτες: πότε αρχίζει να μειώνεται το οριακό προϊόν;', en: 'Add workers: when does the marginal product start to fall?' },
    fits: [{ grade: 'C', chapter: /παραγωγη τησ επιχειρησησ/ }],
    words: /(οριακ|μεσ|συνολικ)\S* προ[ιϊ]ον|φθινουσ\S* αποδοσ|marginal product|diminishing returns/,
  },
  {
    id: 'costs', area: 'economics',
    title: { el: 'Κόστος και προσφορά της επιχείρησης', en: 'Costs and what a firm supplies' },
    about: { el: 'Μέσο και οριακό κόστος, και η καμπύλη προσφοράς που βγαίνει από αυτά.', en: 'Average and marginal cost, and the supply curve they lead to.' },
    fits: [{ grade: 'C', chapter: /παραγωγη τησ επιχειρησησ|προσφορα των αγαθων/ }],
    words: /(οριακ|μεσ|μεταβλητ|σταθερ)\S* κοστοσ|κοστοσ παραγωγησ|marginal cost|average cost/,
  },
  {
    id: 'market', area: 'economics',
    title: { el: 'Αγορά και ισορροπία', en: 'Market and equilibrium' },
    about: { el: 'Ζήτηση και προσφορά μαζί: ισορροπία, μετατοπίσεις, έλλειμμα και πλεόνασμα, ανώτατη και κατώτατη τιμή.', en: 'Demand and supply together: equilibrium, shifts, shortage and surplus, price limits.' },
    fits: [{ grade: 'C', chapter: /προσφορα των αγαθων|προσδιορισμοσ/ }],
    words: /(τιμ|ποσοτητ|σημει)\S* ισορροπια|ισορροπια\S* (τησ |στην )?αγορα|προσφορα\S* και (η |τη |τησ )?ζητησ|ζητησ\S* και (η |την |τησ )?προσφορα|(ανωτατ|κατωτατ)\S* τιμ|supply and demand|demand and supply|market equilibrium|price ceiling|price floor/,
  },
  {
    id: 'gdp', area: 'economics',
    title: { el: 'Ονομαστικό και πραγματικό ΑΕΠ', en: 'Nominal and real GDP' },
    about: { el: 'Τιμές και ποσότητες δύο ετών: πόσο μεγάλωσε στ’ αλήθεια η παραγωγή;', en: 'Prices and quantities of two years: how much did output really grow?' },
    fits: [{ grade: 'C', chapter: /ακαθαριστο εγχωριο/ }],
    words: /(?<![α-ω])αεπ(?![α-ω])|ακαθαριστ\S* εγχωρι|αποπληθωριστ|\bgdp\b|gross domestic/,
  },
  {
    id: 'labour', area: 'economics',
    title: { el: 'Πληθωρισμός και ανεργία', en: 'Inflation and unemployment' },
    about: { el: 'Δείκτης τιμών, ρυθμός πληθωρισμού, εργατικό δυναμικό και ποσοστό ανεργίας.', en: 'Price index, inflation, labour force and the unemployment rate.' },
    fits: [{ grade: 'C', chapter: /οικονομικεσ διακυμανσεισ/ }],
    words: /πληθωρισμ|ανεργι|δεικτ\S* τιμων|inflation|unemployment/,
  },
  {
    id: 'greek-verbs', area: 'classics',
    title: { el: 'Αρχαία Ελληνικά: ρήματα', en: 'Ancient Greek: verbs' },
    about: { el: 'Βαρύτονα, συνηρημένα, υγρόληκτα και ρήματα σε -μι: όλοι οι χρόνοι, οι εγκλίσεις και οι φωνές, με τόνους και πνεύματα.', en: 'Barytone, contracted, liquid and -μι verbs: all tenses, moods and voices, with accents and breathings.' },
    fits: [{ grade: 'A', area: 'ancient-greek', chapter: /τυπολογικο|ρηματ|χρονοι|αοριστ/ }, { grade: 'B', area: 'ancient-greek', chapter: /τυπολογικο|ρηματ|χρονοι|αοριστ/ }, { grade: 'C', area: 'ancient-greek', chapter: /τυπολογικο|ρηματ|χρονοι|αοριστ|μετοχη|απαρεμφατο/ }],
    words: /(αρχαι|ancient)\S*.{0,30}(ρημα|συζυγ|verb|conjug)|συνηρημεν\S* ρημα|υγροληκτ\S* ρημα|ρηματ\S* σε -?μι(?![α-ω])/,
  },
  {
    id: 'greek-words', area: 'classics',
    title: { el: 'Αρχαία Ελληνικά: ουσιαστικά, επίθετα, αντωνυμίες', en: 'Ancient Greek: nouns, adjectives, pronouns' },
    about: { el: 'Οι τρεις κλίσεις, παραθετικά, αντωνυμίες και αριθμητικά, με τόνους και πνεύματα. Για διάβασμα ή για συμπλήρωση με έλεγχο.', en: 'The three declensions, degrees, pronouns and numerals, with accents and breathings. To read, or to fill in and check.' },
    fits: [{ grade: 'A', area: 'ancient-greek', chapter: /τυπολογικο|ουσιαστικα|επιθετα|αντωνυμι|αριθμητικα|ονοματα/ }, { grade: 'B', area: 'ancient-greek', chapter: /τυπολογικο|ουσιαστικα|επιθετα|αντωνυμι|αριθμητικα|ονοματα/ }, { grade: 'C', area: 'ancient-greek', chapter: /τυπολογικο|ουσιαστικα|επιθετα|αντωνυμι|αριθμητικα|ονοματα/ }],
    words: /(αρχαι|ancient)\S*.{0,30}(κλισ|ουσιαστικ|επιθετ|αντωνυμ|declen|noun|adjective)|(κλινε|κλισ)\S*.{0,20}αρχαι|αττικοκλιτ|φωνηεντοληκτ/,
  },
  {
    id: 'greek-read', area: 'classics',
    title: { el: 'Αρχαία Ελληνικά: τι τύπος είναι;', en: 'Ancient Greek: what form is it?' },
    about: { el: 'Γράφετε έναν τύπο, με ή χωρίς τόνους, και βλέπετε σε ποιες λέξεις, πτώσεις και χρόνους μπορεί να ανήκει.', en: 'Write a form, with or without accents, and see every word, case and tense it can belong to.' },
    fits: [{ grade: 'A', area: 'ancient-greek', chapter: /τυπολογικο/ }, { grade: 'B', area: 'ancient-greek', chapter: /τυπολογικο/ }, { grade: 'C', area: 'ancient-greek', chapter: /τυπολογικο|αδιδακτο/ }],
    words: /(αρχαι|ancient)\S*.{0,30}(τυποσ|τυπο|αναγνωρισ|form)|αρχαια ελληνικα|ancient greek/,
  },
  {
    id: 'latin-turns', area: 'classics',
    title: { el: 'Λατινικά: συντακτικές μετατροπές', en: 'Latin: turning sentences' },
    about: { el: 'Παθητική σύνταξη, απαρέμφατο, απόλυτη αφαιρετική, cum, γερουνδιακό, υποθετικοί λόγοι. Με έλεγχο και βήματα.', en: 'Passive, infinitive, ablative absolute, cum, gerundive, conditionals. Checked, with steps.' },
    fits: [{ grade: 'C', area: 'latin', chapter: /μαθημ|προτασ|υποθετικ|χρησ|αφαιρετικη|αιτιο|ερωτησ|ακολουθια|απαγορευση|περιφραστικη|ελξη|οροσ|ειδικο|cum|dum|quod|προσδιορισμ/ }],
    words: /(λατιν|latin)\S*.{0,30}(συνταξ|συντακτικ|μετατροπ|μετατρεψ|syntax|turn)|απολυτ\S* αφαιρετικ|ablative absolute|γερουνδιακ\S* ελξ/,
  },
  {
    id: 'latin-verbs', area: 'classics',
    title: { el: 'Λατινικά: ρήματα', en: 'Latin: verbs' },
    about: { el: 'Όλοι οι χρόνοι και οι εγκλίσεις, απαρέμφατα, μετοχές, γερούνδιο, σουπίνο. Για διάβασμα ή για συμπλήρωση.', en: 'All tenses and moods, infinitives, participles, gerund, supine. To read or to fill in.' },
    fits: [{ grade: 'B', area: 'latin' }, { grade: 'C', area: 'latin', chapter: /μαθημ|μεροσ|υποτακτικη|οριστικη|προστακτικη|μετοχη|απαρεμφατο|ρημα|γερουνδι|σουπιν|συντελεσμεν/ }],
    words: /(λατιν|latin)\S*.{0,30}(ρημα|συζυγ|verb|conjug)|σουπιν|γερουνδι|supine|gerund/,
  },
  {
    id: 'latin-words', area: 'classics',
    title: { el: 'Λατινικά: ουσιαστικά, επίθετα, αντωνυμίες', en: 'Latin: nouns, adjectives, pronouns' },
    about: { el: 'Κλίση κάθε λέξης, παραθετικά και επιρρήματα. Για διάβασμα ή για συμπλήρωση με έλεγχο.', en: 'Every word declined, with degrees and adverbs. To read, or to fill in and check.' },
    fits: [{ grade: 'B', area: 'latin' }, { grade: 'C', area: 'latin', chapter: /μαθημ|μεροσ|επιθετ|αντωνυμι|ουσιαστικο|επιρρηματ|παραθετικ/ }],
    words: /(λατιν|latin)\S*.{0,30}(κλισ|ουσιαστικ|επιθετ|αντωνυμ|declen|noun|adjective)|(κλινε|κλισ)\S*.{0,20}λατιν/,
  },
  {
    id: 'latin-read', area: 'classics',
    title: { el: 'Λατινικά: τι τύπος είναι;', en: 'Latin: what form is it?' },
    about: { el: 'Γράφετε έναν τύπο και βλέπετε όλες τις λέξεις, τις πτώσεις και τους χρόνους στους οποίους μπορεί να ανήκει.', en: 'Write a form and see every word, case and tense it can belong to.' },
    fits: [{ grade: 'B', area: 'latin' }, { grade: 'C', area: 'latin', chapter: /μαθημ|μεροσ/ }],
    words: /(λατιν|latin)\S*.{0,30}(τυποσ|τυπο|αναγνωρισ|form)|λατινικ|latin/,
  },
];

export const labById = (id: string): LabInfo | undefined => LABS.find((l) => l.id === id);

const fold = (s: string) => s.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').replace(/ς/g, 'σ').normalize('NFC').trim();

/** Experiments for a part of a book: the chapter's own first. */
export function labsForChapter(grade: LykeioGrade, area: LykeioArea, chapterTitles: Array<string | undefined>): LabInfo[] {
  const text = fold(chapterTitles.filter(Boolean).join(' · '));
  return LABS.filter((l) => l.fits.some((f) => f.grade === grade && (f.area ?? l.area) === area && (!f.chapter || f.chapter.test(text))));
}

/** Experiments for one section of a chapter: those that fit its own title first, then the chapter's. */
export function labsForSection(grade: LykeioGrade, area: LykeioArea, chapter: string | undefined, section: string | undefined): LabInfo[] {
  const own = section ? labsForChapter(grade, area, [section]) : [];
  return [...own, ...labsForChapter(grade, area, [chapter, section]).filter((l) => !own.includes(l))];
}

/** The experiment somebody asks for by name or topic, null when none is clearly meant. */
/** Other names a teacher gives them, when none of the usual ones was said. */
const ALSO: Array<[string, RegExp]> = [
  // The ready simulations by their other names; which one it is, `exampleNamed` (shared/sim/examples.ts) says.
  ['studio', /οριακη ταχυτητα|αλεξιπτωτ|terminal (?:speed|velocity)|parachut|sky ?div|(?<![α-ω])καφεσ?(?![α-ω])|(?<![α-ω])ψυξησ?(?![α-ω])|coffee|(?<![a-z])cooling|(?<![α-ω])πυκνωτησ?(?![α-ω])|(?<![a-z])capacitor|(?<![α-ω])(?:γριπησ?|επιδημιασ?)(?![α-ω])|(?<![a-z])flu(?![a-z])/],
  ['titration', /τιτλοδοτησ|οξυμετρι|αλκαλιμετρι|(?<![α-ω])πεχα(?![α-ω])/],
  ['charges', /στατικ\S* ηλεκτρισμ|static electricity/],
  ['oscillation', /(?<![α-ω])νομο\S? (?:του )?χουκ|hooke/],
  ['gas', /ισοβαρ|ισοθερμ|ισοχωρ|αδιαβατικ|(?<![α-ω])μποιλ|(?<![α-ω])νομο\S? (?:του )?σαρλ|boyle|charles.? law|isotherm|isobar|isochor|adiabatic/],
  ['induction', /(?<!μαθηματικη )(?<!μαθηματικησ )(?<![α-ω])επαγωγη|φαρ[αε]ντ[εα]?ι|faraday|πηνιο\S* και (?:ενασ |ο |τον? )?μαγνητ|μαγνητ\S* και (?:το |ενα )?πηνι|magnets? and (?:a |the )?coil|coil and (?:a |the )?magnet/],
  ['collision', /καροτσ|αμαξιδι|(?<![a-z])(?:two |the )?(?:carts|trolleys)(?![a-z])/],
  ['waves', /(?<![a-z])interference/],
  ['atom', /(?<![α-ω])μπορ(?![α-ω])|(?<![a-z])bohr/],
  ['rate', /rates? of (?:the |a )?(?:chemical )?reaction/],
  ['balance', /χημικ\S* εξισωσ|εξισωσ\S* χημικ|chemical equation/],
  ['solution', /(?<![α-ω])διαλυμα(?:τα|τοσ|των)?(?![α-ω])/],
  ['dna', /πρωτεινοσυνθεσ|(?:μεταφραση|συνθεση) (?:των |τησ |μιασ )?πρωτειν|protein synthesis/],
  ['genetics', /μεντελ|(?<![α-ω])γενετικη(?![α-ω])|(?<![a-z])genetics/],
  ['culture', /growth curve|bacterial growth/],
  ['quadratic', /(?<![α-ω])παραβολη(?![α-ω])|(?<![a-z])parabola/],
  ['probability', /(?<![α-ω])νομισμα(?:τα|τοσ)?(?![α-ω])|(?<![a-z])coins?(?![a-z])/],
  ['logic', /λογικ\S* πυλ|logic gate/],
  ['circuit', /σειρα και (?:εν )?παραλληλ|series and parallel/],
  ['costs', /production costs?|costs? of production|(?<![a-z])costs(?![a-z])/],
];

export function findLab(text: string): LabInfo | null {
  const t = fold(text);
  const exact = LABS.find((l) => t.includes(fold(l.title.el)) || t.includes(fold(l.title.en)));
  return exact ?? LABS.find((l) => l.words.test(t)) ?? labById(ALSO.find(([, words]) => words.test(t))?.[0] ?? '') ?? null;
}

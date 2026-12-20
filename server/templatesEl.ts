/**
 * Greek text for the lesson templates (gallery cards and the board each template creates).
 * Keys are the English text exactly as written in templates.ts. Formulas follow the Greek
 * Λύκειο notation: ημ/συν, decimal comma, υ for speed.
 */
import type { BoardPage, LessonLanguage, TemplateMetadata } from '../shared/types';

const EL: Record<string, string> = {
  // Gallery cards
  'AP Physics: Projectile Motion & Kinematics': 'Φυσική: Πλάγια βολή και κινηματική',
  '2D parabolic arc, launch velocity vectors, apex height, and horizontal range derivations.':
    'Παραβολική τροχιά, διανύσματα αρχικής ταχύτητας, μέγιστο ύψος και βεληνεκές.',
  'Physics & Kinematics': 'Φυσική – Κινηματική',
  Physics: 'Φυσική',
  'Pre-Calc: Trig & Wave Superposition': 'Μαθηματικά: Τριγωνομετρία και επαλληλία κυμάτων',
  'Unit circle linked to sinusoidal curves with amplitude, period, and interference.':
    'Τριγωνομετρικός κύκλος και ημιτονοειδείς καμπύλες με πλάτος, περίοδο και συμβολή.',
  'Pre-Calculus & Trigonometry': 'Άλγεβρα – Τριγωνομετρία',
  Math: 'Μαθηματικά',
  'Calculus: Riemann Sums & Definite Integrals': 'Ανάλυση: Αθροίσματα Riemann και ορισμένο ολοκλήρωμα',
  'Area under curve approximation with rectangles converging to the definite integral.':
    'Προσέγγιση του εμβαδού κάτω από καμπύλη με ορθογώνια που συγκλίνουν στο ορισμένο ολοκλήρωμα.',
  'AP Calculus AB/BC': 'Μαθηματικά Γ΄ Λυκείου',
  'AP Biology: Mitosis & Cell Division': 'Βιολογία: Μίτωση και κυτταρική διαίρεση',
  'Step-by-step PMAT chromosome alignment and separation diagram.':
    'Τα στάδια της μίτωσης βήμα βήμα: διάταξη και διαχωρισμός χρωμοσωμάτων.',
  'Cellular Biology': 'Κυτταρική βιολογία',
  Biology: 'Βιολογία',
  'Chemistry: Bohr Model & Covalent Bonding': 'Χημεία: Πρότυπο του Bohr και ομοιοπολικός δεσμός',
  'Electron shell energy levels, valence sharing (H₂O / CH₄), and octet rule.':
    'Στιβάδες και ενεργειακές στάθμες, κοινά ζεύγη ηλεκτρονίων (H₂O / CH₄) και κανόνας της οκτάδας.',
  'General & AP Chemistry': 'Γενική χημεία',
  Chemistry: 'Χημεία',
  'Computer Science: Big-O & Merge Sort Tree': 'Πληροφορική: Πολυπλοκότητα και ταξινόμηση με συγχώνευση',
  'Divide-and-conquer recursion tree comparing O(n log n) vs O(n²) growth.':
    'Δέντρο αναδρομής «διαίρει και βασίλευε» που συγκρίνει την αύξηση O(n log n) με O(n²).',
  'Algorithms & Data Structures': 'Αλγόριθμοι και δομές δεδομένων',
  'Computer Science': 'Πληροφορική',
  'Env Science: Clean Energy Grid Transition': 'Περιβάλλον: Η μετάβαση σε καθαρή ενέργεια',
  '2019–2025 solar, wind, battery storage, and carbon intensity classroom dataset.':
    'Δεδομένα 2019–2025 για ηλιακή και αιολική ενέργεια, αποθήκευση σε μπαταρίες και ένταση άνθρακα.',
  'Environmental & Data Science': 'Περιβάλλον και ανάλυση δεδομένων',
  'Data & Climate': 'Δεδομένα και κλίμα',
  'Essay & Debate: Claim-Evidence-Reasoning': 'Έκθεση και αντιλογία: Θέση – τεκμήρια – επιχειρήματα',
  'Structured Cornell/Split argument mapping with thesis, primary source quotes & rebuttal.':
    'Δομημένος χάρτης επιχειρημάτων με θέση, παραθέματα από πηγές και αντίκρουση.',
  'English, History & Rhetoric': 'Νεοελληνική γλώσσα, Ιστορία και ρητορική',
  Humanities: 'Θεωρητικές επιστήμες',
  // Tags
  'AP Physics': 'Φυσική',
  'AP Bio': 'Βιολογία',
  Algorithms: 'Αλγόριθμοι',
  'Area Under Curve': 'Εμβαδόν',
  'Big-O': 'Πολυπλοκότητα',
  Bonding: 'Δεσμοί',
  CER: 'Επιχειρηματολογία',
  Calculus: 'Ανάλυση',
  'Cell Cycle': 'Κυτταρικός κύκλος',
  Climate: 'Κλίμα',
  'Data Analysis': 'Ανάλυση δεδομένων',
  Debate: 'Αντιλογία',
  Essay: 'Έκθεση',
  Integrals: 'Ολοκληρώματα',
  Kinematics: 'Κινηματική',
  Orbitals: 'Τροχιακά',
  PMAT: 'Στάδια μίτωσης',
  'Periodic Table': 'Περιοδικός πίνακας',
  Recursion: 'Αναδρομή',
  Renewables: 'ΑΠΕ',
  Trigonometry: 'Τριγωνομετρία',
  'Unit Circle': 'Τριγωνομετρικός κύκλος',
  Vectors: 'Διανύσματα',
  Waves: 'Κύματα',

  // Projectile motion board
  'Projectile Motion': 'Πλάγια βολή',
  'AP Physics 1 — Projectile Motion & 2D Kinematics': 'Φυσική — Πλάγια βολή και κίνηση στο επίπεδο',
  'Launch velocity v₀ = 25 m/s at θ = 45°  |  Gravity g = 9.81 m/s²':
    'Αρχική ταχύτητα υ₀ = 25 m/s με γωνία θ = 45°  |  g = 9,81 m/s²',
  'Apex: vᵧ = 0, H_max ≈ 15.9 m': 'Μέγιστο ύψος: υᵧ = 0, H_max ≈ 15,9 m',
  'Range R ≈ 63.7 m': 'Βεληνεκές R ≈ 63,7 m',
  'Key Kinematic Equations': 'Βασικές εξισώσεις κίνησης',
  '1. Horizontal (constant velocity):\n    vₓ = v₀ cos(θ)\n    x(t) = v₀ cos(θ) · t':
    '1. Οριζόντια (ευθύγραμμη ομαλή):\n    υₓ = υ₀ συνθ\n    x(t) = υ₀ συνθ · t',
  '2. Vertical (free fall acceleration):\n    vᵧ(t) = v₀ sin(θ) - g · t\n    y(t) = v₀ sin(θ) · t - ½ g t²':
    '2. Κατακόρυφη (επιτάχυνση g):\n    υᵧ(t) = υ₀ ημθ − g · t\n    y(t) = υ₀ ημθ · t − ½ g t²',
  '3. Trajectory & Max Range:\n    R = (v₀² · sin(2θ)) / g\n    Max range at θ = 45° (no drag)':
    '3. Τροχιά και μέγιστο βεληνεκές:\n    R = (υ₀² · ημ2θ) / g\n    Μέγιστο βεληνεκές για θ = 45° (χωρίς αντίσταση αέρα)',
  'Note: x & y motions are independent!': 'Προσοχή: οι κινήσεις στους άξονες x και y είναι ανεξάρτητες!',

  // Trigonometry board
  'Trig & Wave Functions': 'Τριγωνομετρία και κύματα',
  'Pre-Calculus — Trigonometric Waves & Unit Circle': 'Μαθηματικά — Τριγωνομετρικός κύκλος και κύματα',
  'Standard Form: y(x) = A · sin(ωx + φ)  |  Period T = 2π / ω':
    'Γενική μορφή: y(x) = A · ημ(ωx + φ)  |  Περίοδος T = 2π / ω',
  'Unit Circle (r = 1)': 'Τριγωνομετρικός κύκλος (ρ = 1)',
  'Amplitude (A)': 'Πλάτος (A)',
  'One Period T = 2π / ω': 'Μία περίοδος T = 2π / ω',
  'Wave Superposition: y_total = y₁ + y₂ (constructive vs destructive interference)':
    'Επαλληλία κυμάτων: y_ολ = y₁ + y₂ (ενισχυτική και αναιρετική συμβολή)',

  // Mitosis board
  'Mitosis Phases': 'Στάδια μίτωσης',
  'AP Biology — Mitosis & Eukaryotic Cell Division': 'Βιολογία — Μίτωση και διαίρεση του ευκαρυωτικού κυττάρου',
  'PMAT Sequence: Parent 2n cell divides into two genetically identical 2n daughter cells':
    'Πρόφαση → Μετάφαση → Ανάφαση → Τελόφαση: ένα 2n κύτταρο δίνει δύο γενετικά πανομοιότυπα 2n θυγατρικά',
  '1. Prophase': '1. Πρόφαση',
  '2. Metaphase': '2. Μετάφαση',
  '3. Anaphase': '3. Ανάφαση',
  '4. Telophase': '4. Τελόφαση',
  'Chromatin condenses;\nspindle fibers form': 'Η χρωματίνη συμπυκνώνεται·\nσχηματίζεται η άτρακτος',
  'Chromosomes align\nalong metaphase plate': 'Τα χρωμοσώματα στοιχίζονται\nστο ισημερινό επίπεδο',
  'Sister chromatids\npull to opposite poles': 'Οι αδελφές χρωματίδες\nκινούνται στους πόλους',
  'Nuclear envelopes\nreform; cytokinesis': 'Ξανασχηματίζεται ο πυρηνικός\nφάκελος· κυτταροπλασματική διαίρεση',
  'Checkpoint Question: Why does DNA replicate during S-phase BEFORE Mitosis begins?':
    'Ερώτηση ελέγχου: Γιατί το DNA αντιγράφεται στη φάση S, ΠΡΙΝ αρχίσει η μίτωση;',

  // Chemistry board
  'Atomic Orbitals & Bonding': 'Ατομικά τροχιακά και δεσμοί',
  'Chemistry — Electron Shells & Covalent Bonding (Octet Rule)':
    'Χημεία — Στιβάδες και ομοιοπολικός δεσμός (κανόνας της οκτάδας)',
  'Carbon (6 e⁻: 1s² 2s² 2p²) shares 4 valence electrons to complete its outer shell':
    'Ο άνθρακας (6 e⁻: 1s² 2s² 2p²) μοιράζεται 4 ηλεκτρόνια σθένους για να συμπληρώσει την εξωτερική στιβάδα',
  'n=1 (2e⁻)  |  n=2 Valence (4e⁻)': 'n=1 (2e⁻)  |  n=2 σθένους (4e⁻)',
  'Key Bonding Comparisons': 'Σύγκριση δεσμών',
  '• Ionic (ΔEN > 1.7): Electron transfer (Na⁺Cl⁻)\n• Polar Covalent (0.4 < ΔEN < 1.7): Unequal sharing (H₂O)\n• Nonpolar Covalent (ΔEN < 0.4): Equal sharing (CH₄, O₂)\n\nTip: Open Class Controls → Periodic Table to inspect any element!':
    '• Ιοντικός (Δηλ.αρν. > 1,7): μεταφορά ηλεκτρονίων (Na⁺Cl⁻)\n• Πολικός ομοιοπολικός (0,4 < Δηλ.αρν. < 1,7): άνιση κατανομή (H₂O)\n• Μη πολικός ομοιοπολικός (Δηλ.αρν. < 0,4): ίση κατανομή (CH₄, O₂)\n\nΣυμβουλή: ανοίξτε Τάξη → Περιοδικός πίνακας για να δείτε κάθε στοιχείο!',

  // Computer science board
  'Merge Sort & Big-O': 'Ταξινόμηση με συγχώνευση και πολυπλοκότητα',
  'Computer Science — Merge Sort Divide & Conquer Tree':
    'Πληροφορική — Ταξινόμηση με συγχώνευση («διαίρει και βασίλευε»)',
  'Recurrence: T(n) = 2T(n/2) + O(n)  ⇒  O(n log n) guaranteed':
    'Αναδρομική σχέση: T(n) = 2T(n/2) + O(n)  ⇒  πάντα O(n log n)',
  'Merged Output: [ 10, 27, 38, 43 ]': 'Αποτέλεσμα συγχώνευσης: [ 10, 27, 38, 43 ]',
  'Complexity Comparison & Live Trace\n\n• Depth of recursion tree: log₂(n)\n• Work per level (merge): c · n\n• Space complexity: O(n) auxiliary\n\nPin the Code Sandbox widget to run\nsorting benchmarks live with students!':
    'Σύγκριση πολυπλοκότητας\n\n• Βάθος δέντρου αναδρομής: log₂(n)\n• Εργασία ανά επίπεδο (συγχώνευση): c · n\n• Χωρική πολυπλοκότητα: O(n) βοηθητική μνήμη\n\nΚαρφιτσώστε το εργαλείο κώδικα για να\nτρέξετε μετρήσεις ταξινόμησης με την τάξη!',

  // Calculus board
  'Riemann Sums & Integrals': 'Αθροίσματα Riemann και ολοκληρώματα',
  'AP Calculus — Riemann Sums & Definite Integrals': 'Ανάλυση — Αθροίσματα Riemann και ορισμένο ολοκλήρωμα',
  'Area A = lim (n→∞) Σ f(xᵢ*) · Δx  =  ∫ₐᵇ f(x) dx  =  F(b) - F(a)':
    'Εμβαδόν E = lim (n→∞) Σ f(xᵢ*) · Δx  =  ∫ₐᵇ f(x) dx  =  F(b) − F(a)',
  'Fundamental Theorem of Calculus\n\n1. Width of each subinterval:\n   Δx = (b - a) / n\n\n2. Left / Right / Midpoint heights:\n   Evaluate f(xᵢ*) at sample points\n\n3. Exact antiderivative:\n   ∫ xⁿ dx = xⁿ⁺¹ / (n + 1) + C':
    'Θεμελιώδες θεώρημα του ολοκληρωτικού λογισμού\n\n1. Πλάτος κάθε υποδιαστήματος:\n   Δx = (b − a) / n\n\n2. Ύψη αριστερά / δεξιά / στο μέσο:\n   υπολογίστε την f(xᵢ*) στα σημεία\n\n3. Ακριβής αρχική συνάρτηση:\n   ∫ xⁿ dx = xⁿ⁺¹ / (n + 1) + c',

  // Argument board
  'CER Argument Notes': 'Σημειώσεις επιχειρηματολογίας',
  'Argument Mapping (Claim • Evidence • Reasoning)': 'Χάρτης επιχειρημάτων (Θέση • Τεκμήρια • Συλλογισμός)',
  'Key Terms &\nGuiding\nQuestions\n\n• Central Thesis\n• Primary Source\n• Counterclaim\n• Rebuttal':
    'Βασικοί όροι &\nκαθοδηγητικές\nερωτήσεις\n\n• Κεντρική θέση\n• Πρωτογενής πηγή\n• Αντίθετη άποψη\n• Αντίκρουση',
  '1. Thesis / Claim:\n    State an arguable interpretation clearly.\n\n2. Textual / Historical Evidence:\n    Quote directly with page or source citation.\n\n3. Reasoning & Counterargument:\n    Explain HOW the evidence supports the claim and address opposing views.':
    '1. Θέση:\n    Διατυπώστε καθαρά μια ερμηνεία που επιδέχεται συζήτηση.\n\n2. Τεκμήρια από το κείμενο ή την ιστορία:\n    Παραθέστε αυτούσια, με σελίδα ή πηγή.\n\n3. Συλλογισμός και αντεπιχείρημα:\n    Εξηγήστε ΠΩΣ τα τεκμήρια στηρίζουν τη θέση και απαντήστε στις αντίθετες απόψεις.',
  'Class Summary Synthesis: Write 2 takeaway sentences in your own words before closing.':
    'Σύνοψη: Γράψτε 2 προτάσεις με τα βασικά συμπεράσματα, με δικά σας λόγια, πριν κλείσουμε.',

  // Clean energy board
  'Clean Energy Data': 'Δεδομένα καθαρής ενέργειας',
  'Environmental Science — Clean Energy Grid Transition (2019–2025)':
    'Περιβάλλον — Η μετάβαση του δικτύου σε καθαρή ενέργεια (2019–2025)',
  'Class Data Analysis: Solar PV, Wind Generation, Battery Storage & Carbon Intensity':
    'Ανάλυση δεδομένων: φωτοβολταϊκά, αιολική παραγωγή, αποθήκευση σε μπαταρίες και ένταση άνθρακα',
  'Renewable Share of Electricity Grid (%)': 'Μερίδιο ΑΠΕ στο ηλεκτρικό δίκτυο (%)',
  'Observed Metrics & Discussion': 'Παρατηρήσεις και συζήτηση',
  '• Solar PV output: +34% YoY growth\n• Wind capacity: 2,150 TWh globally\n• Grid battery storage: 190 GWh\n• Fossil carbon intensity: -18% since 2019\n• Solar cost dropped 89% over decade':
    '• Παραγωγή φωτοβολταϊκών: +34% ετησίως\n• Αιολική παραγωγή: 2.150 TWh παγκοσμίως\n• Αποθήκευση σε μπαταρίες δικτύου: 190 GWh\n• Ένταση άνθρακα ορυκτών καυσίμων: −18% από το 2019\n• Το κόστος των φωτοβολταϊκών μειώθηκε 89% σε μια δεκαετία',
  'Challenge: How do we balance grid\ndemand when solar dips at sunset?\n(Hint: Use AI Lasso -> Dashboard or Animation)':
    'Πρόκληση: Πώς ισορροπούμε τη ζήτηση\nόταν τα φωτοβολταϊκά πέφτουν στη δύση;\n(Βοήθεια: Λάσο AI → Πίνακας δεδομένων ή Κίνηση)',
};

function tr(lang: LessonLanguage | undefined, text: string): string {
  return lang === 'el' ? EL[text] ?? text : text;
}

/** The gallery cards in the reader's language. The category stays English: the app filters on it. */
export function localizeCatalog(catalog: TemplateMetadata[], lang: LessonLanguage | undefined): TemplateMetadata[] {
  if (lang !== 'el') return catalog;
  return catalog.map((t) => ({
    ...t,
    title: tr(lang, t.title),
    description: tr(lang, t.description),
    subject: tr(lang, t.subject),
    tags: t.tags?.map((tag) => tr(lang, tag)),
  }));
}

/** A template's board in the lesson's language (page title and every text on it). */
export function localizeTemplatePage(page: BoardPage, lang: LessonLanguage | undefined): BoardPage {
  if (lang !== 'el') return page;
  const walk = (v: unknown, key: string): unknown => {
    if (typeof v === 'string') return key === 'text' || key === 'title' || key === 'label' ? tr(lang, v) : v;
    if (Array.isArray(v)) return v.map((x) => walk(x, key));
    if (v && typeof v === 'object') {
      return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, walk(x, k)]));
    }
    return v;
  };
  return walk(page, '') as BoardPage;
}

/** English texts that have no Greek yet (used by the unit test). */
export function missingTemplateTexts(texts: string[]): string[] {
  return texts.filter((t) => !(t in EL));
}

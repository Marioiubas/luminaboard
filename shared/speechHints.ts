/**
 * Words a speech recogniser should expect in a lesson, so that «Λούμινα, νέα διαφάνεια» is not heard as talk
 * about "luminous life". Under a hundred per language: more than that and the hints start pulling ordinary speech.
 */
const EL = [
  'Λούμινα', 'Λουμίνα', 'νέα διαφάνεια', 'επόμενη διαφάνεια', 'προηγούμενη διαφάνεια', 'καθάρισε τον πίνακα', 'σβήσε', 'γράψε', 'σχεδίασε', 'ζωγράφισε', 'βγάλε', 'μετακίνησε',
  'κλείσε το πείραμα', 'άνοιξε το πείραμα', 'πείραμα', 'προσομοίωση', 'εκκρεμές', 'βολή', 'κρούση', 'ελεύθερη πτώση', 'κεκλιμένο επίπεδο', 'κύκλωμα', 'ταλάντωση', 'τριβή',
  'χρονόμετρο', 'αυτοκόλλητο', 'ψηφοφορία', 'κουίζ', 'ασκήσεις', 'σημειώσεις', 'υπογράμμισε', 'κύκλωσε', 'αναίρεση', 'περιοδικός πίνακας', 'αριθμομηχανή',
  'παράγωγος', 'ολοκλήρωμα', 'όριο', 'ημίτονο', 'συνημίτονο', 'εφαπτομένη', 'λογάριθμος', 'συνάρτηση', 'γραφική παράσταση', 'εξίσωση', 'διακρίνουσα', 'χι στο τετράγωνο', 'ίσον', 'ρίζα', 'άξονες', 'παραβολή', 'υπερβολή', 'έλλειψη',
  'επιτάχυνση', 'ταχύτητα', 'ορμή', 'δύναμη', 'κινητική ενέργεια', 'δυναμική ενέργεια', 'νόμος του Νεύτωνα', 'νόμος του Ωμ',
  'οξείδωση', 'χημική ισορροπία', 'ογκομέτρηση', 'μόριο', 'άτομο', 'κύτταρο', 'μίτωση', 'μείωση', 'φωτοσύνθεση', 'τροφική αλυσίδα', 'DNA',
];
const EN = [
  'Lumina', 'new slide', 'next slide', 'previous slide', 'clear the board', 'write', 'draw', 'erase', 'plot', 'undo', 'close the experiment', 'open the experiment', 'experiment', 'simulation',
  'pendulum', 'projectile', 'collision', 'free fall', 'inclined plane', 'circuit', 'oscillation', 'friction', 'timer', 'sticky note', 'poll', 'quiz', 'exercises', 'notes', 'underline', 'highlight', 'periodic table', 'calculator',
  'derivative', 'integral', 'limit', 'sine', 'cosine', 'tangent', 'logarithm', 'function', 'graph', 'equation', 'discriminant', 'x squared', 'x cubed', 'square root', 'axes', 'parabola', 'hyperbola', 'ellipse',
  'acceleration', 'velocity', 'momentum', 'kinetic energy', 'potential energy', "Newton's law", "Ohm's law", 'oxidation', 'chemical equilibrium', 'titration', 'molecule', 'atom', 'cell', 'mitosis', 'meiosis', 'photosynthesis', 'food chain', 'DNA',
];

/** Said in every lesson. */
const BOARD_EL = [
  'Λούμινα', 'Λουμίνα', 'νέα διαφάνεια', 'επόμενη διαφάνεια', 'προηγούμενη διαφάνεια', 'καθάρισε τον πίνακα', 'σβήσε', 'γράψε', 'σχεδίασε', 'φτιάξε', 'δείξε', 'βγάλε', 'πρόσθεσε', 'διάγραψε', 'άλλαξε',
  'μετακίνησε', 'υπογράμμισε', 'κύκλωσε', 'χρωμάτισε', 'αναίρεση', 'χρονόμετρο', 'αυτοκόλλητο', 'άσκηση', 'λύσε την', 'σημειώσεις', 'δίπλα', 'από κάτω',
];
/** A lesson of informatics: «κύκλωσε το 12» was heard as «χι στο τετράγωνο» and «ώθηση» as «αύξηση» while the list spoke of maths and physics. */
const INFORMATICS_EL = [
  'πίνακας Α', 'άλφα', 'βήτα', 'γάμα', 'δέλτα', 'λύσε την άσκηση', 'μονοδιάστατος πίνακας', 'δισδιάστατος πίνακας', 'κύρια διαγώνιος', 'γραμμές', 'στήλες', 'στοιχείο', 'θέση', 'αντιμετάθεσε',
  'στοίβα', 'άδεια στοίβα', 'άδεια ουρά', 'βάλε μέσα το', 'βγάλε ένα στοιχείο', 'βγάλε το πρώτο', 'ώθηση', 'απώθηση', 'κορυφή', 'υπερχείλιση', 'υποχείλιση', 'ουρά', 'εισαγωγή', 'εξαγωγή', 'λίστα', 'συνδεδεμένη λίστα', 'κόμβος', 'δείκτης', 'δυαδικό δέντρο',
  'ΓΛΩΣΣΑ', 'ψευδογλώσσα', 'πρόγραμμα', 'αλγόριθμος', 'διάγραμμα ροής', 'πίνακας τιμών', 'δείξε τι εμφανίζει', 'μεταβλητή', 'ακέραια', 'πραγματική', 'λογική', 'συνθήκη', 'επανάληψη', 'μετρητής', 'άθροισμα', 'μέσος όρος', 'μέγιστο', 'ελάχιστο',
  'ταξινόμηση φυσαλίδας', 'ταξινόμηση με επιλογή', 'σειριακή αναζήτηση', 'δυαδική αναζήτηση', 'συγχώνευση', 'διαδικασία', 'συνάρτηση', 'παράμετρος', 'διάβασε', 'εμφάνισε', 'αλλιώς', 'όσο επανάλαβε', 'μέχρις ότου', 'για από μέχρι', 'div', 'mod', 'Python',
];

/** The languages to listen for: a Greek lesson still has English words in it. */
export const speechLanguages = (lang: 'el' | 'en') => (lang === 'en' ? ['en-US'] : ['el-GR', 'en-US']);
export const speechVocabulary = (lang: 'el' | 'en', informatics = false) => (lang === 'en' ? EN : informatics ? [...BOARD_EL, ...INFORMATICS_EL] : EL);

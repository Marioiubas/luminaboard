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

/** The languages to listen for: a Greek lesson still has English words in it. */
export const speechLanguages = (lang: 'el' | 'en') => (lang === 'en' ? ['en-US'] : ['el-GR', 'en-US']);
export const speechVocabulary = (lang: 'el' | 'en') => (lang === 'en' ? EN : EL);

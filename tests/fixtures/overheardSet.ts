/**
 * Sentences a teacher says during a lesson WITHOUT saying «Λούμινα», labelled with who they were
 * for. Used by the unit tests (the free browser pre-check) and by the live probe (the AI decision).
 *
 * lumina  = meant for the board / Lumina
 * student = said to one student
 * class   = said to the whole class (incl. plural commands)
 * self    = explaining the lesson or thinking aloud
 */
export type OverheardLabel = 'lumina' | 'student' | 'class' | 'self';
export interface OverheardSample {
  text: string;
  lang: 'el' | 'en';
  for: OverheardLabel;
}

export const OVERHEARD_STUDENTS = ['Γιώργος Παπαδόπουλος', 'Μαρία Κωνσταντίνου', 'Νίκος', 'Ελένη', 'Δημήτρης', 'Maria', 'John', 'Sophie'];

const el = (forWho: OverheardLabel, ...texts: string[]): OverheardSample[] => texts.map((text) => ({ text, lang: 'el', for: forWho }));
const en = (forWho: OverheardLabel, ...texts: string[]): OverheardSample[] => texts.map((text) => ({ text, lang: 'en', for: forWho }));

export const OVERHEARD_SET: OverheardSample[] = [
  // ---------- Greek, for Lumina ----------
  ...el(
    'lumina',
    'γράψε την παράγωγο του ημίτονου',
    'γράψε τον τύπο της κινητικής ενέργειας',
    'σχεδίασε τη γραφική παράσταση της f(x)=x^2',
    'κάνε ένα γράφημα για τις παραγώγους',
    'δείξε την εφαπτομένη στο x ίσον ένα',
    'σβήσε τον πίνακα',
    'επόμενη διαφάνεια',
    'νέα διαφάνεια με τίτλο Ορμή',
    'βάλε χρονόμετρο πέντε λεπτών',
    'οκ τώρα σχεδίασε ένα κεκλιμένο επίπεδο με τις δυνάμεις',
    'λοιπόν γράψε στον πίνακα ότι η ενέργεια διατηρείται',
    'φτιάξε ένα κουίζ με πέντε ερωτήσεις',
    'κάνε τον τίτλο κόκκινο',
    'μετακίνησε το γράφημα αριστερά',
    'σβήσε τη δεύτερη γραμμή',
    'ας σχεδιάσουμε τη γραφική παράσταση του συνημίτονου',
    'ας γράψουμε τον δεύτερο νόμο του Νεύτωνα',
    'πάμε να φτιάξουμε ένα διάγραμμα δυνάμεων',
    'μπορείς να σχεδιάσεις έναν κύκλο;',
    'θέλω ένα γράφημα της θέσης με τον χρόνο',
    'κλείδωσε την τάξη',
    'ξεκίνα μια ψηφοφορία αν το κατάλαβαν',
    'αναίρεση',
    'πήγαινε στη διαφάνεια τρία',
    'άνοιξε το σκίτσο',
    'δώσε την κιμωλία στη Μαρία',
    'ρώτα την τάξη ποια δύναμη είναι μεγαλύτερη',
    'φτιάξε μια προσομοίωση της βολής',
    'γράψ\' το με μπλε',
    'κάνε το μεγαλύτερο',
    'πρόσθεσε ένα σημείωμα για την τριβή',
    'ζωγράφισε ένα τρίγωνο ΑΒΓ',
    'δείξε μου τη γραφική παράσταση της εφ του χι',
    'υπογράμμισε τον τύπο',
    'θα ήθελα έναν πίνακα με τιμές',
    'βάλε φόντο πλέγμα',
    'σταμάτα το χρονόμετρο',
    'μοίρασε το φυλλάδιο στην τάξη',
    'πες μου πόσοι μαθητές είναι συνδεδεμένοι',
    'τώρα γράψε τη λύση της εξίσωσης'
  ),
  // ---------- Greek, said to one student ----------
  ...el(
    'student',
    'Γιώργο, γράψε τη λύση στο τετράδιο',
    'Μαρία, μπορείς να μας πεις τι βρήκες;',
    'Νίκο, έλα στον πίνακα',
    'Ελένη, σωστά, πολύ ωραία',
    'Δημήτρη, κάνε ησυχία σε παρακαλώ',
    'Γιώργο, σχεδίασε εσύ τις δυνάμεις',
    'Μαρία, δείξε μου τι έγραψες',
    'πολύ καλά Νίκο, συνέχισε',
    'όχι ακριβώς, σκέψου ξανά τι είναι η επιτάχυνση'
  ),
  // ---------- Greek, said to the class ----------
  ...el(
    'class',
    'γράψτε στα τετράδιά σας τον τύπο',
    'ανοίξτε το βιβλίο στη σελίδα σαράντα δύο',
    'σχεδιάστε μόνοι σας τη γραφική παράσταση',
    'παιδιά, προσέξτε εδώ',
    'λύστε την άσκηση τρία για αύριο',
    'μπορείτε να μου πείτε ποια είναι η παράγωγος;',
    'σκεφτείτε λίγο τι γίνεται όταν το x τείνει στο άπειρο',
    'ποιος θέλει να έρθει στον πίνακα;',
    'έχετε καμία απορία;',
    'κάντε ησυχία παρακαλώ',
    'για την επόμενη φορά διαβάστε το κεφάλαιο δύο',
    'σημειώστε ότι αυτό θα πέσει στις εξετάσεις',
    'βγάλτε ένα φύλλο χαρτί'
  ),
  // ---------- Greek, explaining / thinking aloud ----------
  ...el(
    'self',
    'οπότε η παράγωγος του ημίτονου είναι το συνημίτονο',
    'η ενέργεια διατηρείται σε ένα κλειστό σύστημα',
    'αν δούμε τη γραφική παράσταση, η κλίση είναι θετική',
    'εδώ βλέπουμε ότι η δύναμη είναι ανάλογη της επιτάχυνσης',
    'άρα το εμβαδόν κάτω από την καμπύλη είναι η μετατόπιση',
    'ας σκεφτούμε τι σημαίνει αυτό',
    'θυμάστε τι είπαμε την προηγούμενη φορά για την ορμή;',
    'η τριβή αντιτίθεται πάντα στην κίνηση',
    'αυτό το αφήνουμε για αργότερα',
    'εντάξει, πάμε παρακάτω',
    'βλέπετε ότι η καμπύλη ανεβαίνει',
    'λοιπόν, η εφαπτομένη σε κάθε σημείο μας δίνει την παράγωγο',
    'το δεύτερο θεώρημα είναι πιο δύσκολο',
    'περιμένετε ένα λεπτό',
    'μια στιγμή να βρω τις σημειώσεις μου',
    'δεν θυμάμαι αν το έχουμε κάνει αυτό',
    'έτσι λύνεται η δευτεροβάθμια εξίσωση',
    'θα δούμε τώρα ένα παράδειγμα',
    'τώρα που το σκέφτομαι, υπάρχει και άλλος τρόπος'
  ),
  // ---------- English, for Lumina ----------
  ...en(
    'lumina',
    'write the derivative of sine x',
    'draw a graph of x squared and its derivative',
    'plot the position against time',
    'clear the board',
    'next slide',
    'start a five minute timer',
    'ok so now draw the forces on a box on an incline',
    'make the title red',
    'move the graph to the left',
    'let\'s draw the unit circle',
    'let\'s write Newton\'s second law',
    'can you draw a right triangle?',
    'I want a graph of velocity against time',
    'lock the room',
    'ask the class which force is bigger',
    'undo',
    'show the tangent at x equals one',
    'add a sticky note about friction',
    'open the sketch',
    'put a grid background on this slide'
  ),
  // ---------- English, not for Lumina ----------
  ...en('student', 'Maria, write the answer in your notebook', 'John, come to the board', 'good job Sophie, keep going', 'Maria, can you tell us what you got?'),
  ...en(
    'class',
    'write this down in your notebooks',
    'open your books to page forty two',
    'everyone, look at the board',
    'does anyone have a question?',
    'for tomorrow, do exercises one to five',
    'can you all tell me what the derivative is?',
    'take out a sheet of paper'
  ),
  ...en(
    'self',
    'so the derivative of sine is cosine',
    'energy is conserved in a closed system',
    'if we look at the graph, the slope is positive',
    'the area under the curve is the displacement',
    'let\'s think about what this means',
    'remember what we said last time about momentum',
    'friction always opposes motion',
    'give me a second to find my notes',
    'we will see an example now',
    'this is how you solve a quadratic equation'
  ),
];

import test from 'node:test';
import assert from 'node:assert/strict';
import { instantAction } from '../server/ai/voiceCommandEngine';
import { benchRoom } from './benchmarks/greekIntents';

// "write three integrals as exercises" asks Lumina to think of them. The instant rule once put those
// words themselves on the board. What the teacher dictates is still copied at once, without the AI.
const MAKE_IT_UP = [
  'write three integrals as exercises for the class, without the answers',
  'write some integrals for exercise',
  'write a few integrals for practice',
  'write 3 easy exercises on derivatives',
  'write two problems about projectile motion',
  'write a hard integral',
  'write some limits for the students to try',
  'write five verbs in the past tense',
  'write an integral for the class to solve',
  'write four examples of exothermic reactions',
  'write the first three laws of thermodynamics',
  'write the definition of the derivative',
  'write a couple of equations for them to solve',
  'write a question about momentum',
  'write down a list of the noble gases',
  'write the steps for solving a quadratic',
  'write another one like that',
  'write the same but in Greek',
  'write something about Newton',
  'write another integral',
  'write three formulas for the inclined plane with a short explanation next to each',
  'write 3 key dates of the French Revolution',
  'write the formula for kinetic energy',
  'write three quadratic equations without solutions',
  'write the next exercise',
  'γράψε τρία ολοκληρώματα για εξάσκηση χωρίς τις απαντήσεις',
  'γράψε μερικά ολοκληρώματα για άσκηση',
  'γράψε δύο προβλήματα για τη βολή',
  'γράψε ένα δύσκολο ολοκλήρωμα',
  'γράψε μερικά όρια να τα λύσουν τα παιδιά',
  'γράψε πέντε ρήματα στον αόριστο',
  'γράψε τέσσερα παραδείγματα εξώθερμων αντιδράσεων',
  'γράψε μια ερώτηση για την ορμή',
  'γράψε τα βήματα για να λύσουμε μια δευτεροβάθμια',
  'γράψε άλλο ένα τέτοιο',
  'γράψε κάτι για τον Νεύτωνα',
  'γράψε δύο εξισώσεις δευτέρου βαθμού χωρίς λύσεις',
  'γράψε την επόμενη άσκηση',
  'γράψε μια λίστα με τα ευγενή αέρια',
  'γράψε άλλο ένα ολοκλήρωμα',
  'γράψε τρεις εξισώσεις για το σπίτι',
  'γράψε ένα όριο για εξάσκηση',
  'γράψε λίγες ασκήσεις στις παραγώγους',
  'γράψε τους ορισμούς της ταχύτητας και της επιτάχυνσης',
  'write six words that rhyme with light',
  'write the three main causes of the French Revolution',
  'write two more limits',
  'write a short paragraph about photosynthesis',
  'write a poem about the sea',
  'write a trigonometric equation',
  'write four fractions to simplify',
  'write the second law of Newton',
  'write the advantages of solar energy',
  'write a few irregular verbs',
  'write a system of equations for them to solve',
  'write some notes on enzymes',
  'write a timeline of world war two',
  'write one more example',
  'write the main ideas of the text',
  'write a dialogue between two friends',
  'write a sentence with the word however',
  'write ten chemical elements',
  'write the products of this reaction',
  'write the meaning of entropy',
  'γράψε έξι λέξεις με το πρόθεμα υπό',
  'γράψε τις τρεις βασικές αιτίες της επανάστασης',
  'γράψε δύο ακόμα όρια',
  'γράψε μια μικρή παράγραφο για τη φωτοσύνθεση',
  'γράψε μια τριγωνομετρική εξίσωση',
  'γράψε τέσσερα κλάσματα για απλοποίηση',
  'γράψε τον δεύτερο νόμο του Νεύτωνα',
  'γράψε τα πλεονεκτήματα της ηλιακής ενέργειας',
  'γράψε ένα σύστημα εξισώσεων να το λύσουν',
  'γράψε λίγα ανώμαλα ρήματα',
  'γράψε δέκα χημικά στοιχεία',
  'γράψε έναν διάλογο ανάμεσα σε δύο φίλους',
  'γράψε μια πρόταση με τη λέξη όμως',
  'γράψε τη σημασία της εντροπίας',
  'γράψε το θεώρημα του Bolzano',
  'γράψε τα κύρια σημεία του κειμένου',
  'γράψε ένα χρονολόγιο του δευτέρου παγκοσμίου',
  'γράψε τέσσερις ασκήσεις στα διανύσματα',
];
const COPY_IT = [
  'write test on Friday',
  'write homework page 45 exercises 3 and 4',
  'write read chapter two for Monday',
  'write energy is conserved',
  'write three groups of five',
  'write two minutes to go',
  'write exercise 3 page 20',
  'write some of you will present tomorrow',
  'write today we learn about waves',
  'γράψε διαγώνισμα την Παρασκευή',
  'γράψε ασκήσεις 3 και 4 σελίδα 45',
  'γράψε για αύριο κεφάλαιο δύο',
  'γράψε η ενέργεια διατηρείται',
  'γράψε τρεις ομάδες των πέντε',
  'γράψε άσκηση 3 σελίδα 20',
  'γράψε δύο λεπτά ακόμα',
  'γράψε σήμερα μαθαίνουμε τα κύματα',
  'γράψε μην ξεχάσετε τις ασκήσεις',
  'write the exam is on Monday',
  'write the function is increasing on this interval',
  'write group one Maria Nikos Eleni',
  'write a derivative is a rate of change',
  'write bring your calculators',
  'write no phones',
  'write ten minutes for this',
  'write chapter three the French Revolution',
  'write well done everyone',
  'write the answer goes here',
  'write the title Newton\'s second law',
  'write important',
  'write some students are missing',
  'write a function has one output',
  'γράψε το τεστ είναι τη Δευτέρα',
  'γράψε η συνάρτηση είναι γνησίως αύξουσα',
  'γράψε ομάδα ένα Μαρία Νίκος Ελένη',
  'γράψε φέρτε αριθμομηχανή',
  'γράψε δέκα λεπτά για αυτό',
  'γράψε κεφάλαιο τρία Η Γαλλική Επανάσταση',
  'γράψε μπράβο σε όλους',
  'γράψε δεύτερος νόμος του Νεύτωνα',
  'γράψε προσοχή στις μονάδες',
  'γράψε ο νόμος του Ohm',
  'γράψε ένα σώμα κινείται ευθύγραμμα',
  'γράψε καλή επιτυχία',
];

test('a request for something new is never copied onto the board as it was said', () => {
  for (const say of MAKE_IT_UP) assert.notEqual(instantAction(say, benchRoom()).action?.kind, 'write_on_board', say);
});

test('words the teacher dictates are written at once', () => {
  for (const say of COPY_IT) assert.equal(instantAction(say, benchRoom()).action?.kind, 'write_on_board', say);
});

test('an amount, a sum in words or a sentence that starts with a number is copied', () => {
  for (const say of ['write 5 kilos of water', 'write two apples and three oranges', 'write three groups of five', 'write two friends are walking home', 'write five minutes break', 'γράψε 14 Μαΐου', 'γράψε 5 μέτρα ανά δευτερόλεπτο', 'γράψε δύο φίλοι περπατούν στο δρόμο', 'γράψε δύο μήλα και τρία πορτοκάλια', 'γράψε τρεις ομάδες των πέντε'])
    assert.equal(instantAction(say, benchRoom()).action?.kind, 'write_on_board', say);
});

test('when it could be either the AI decides, and without the AI the words are copied', () => {
  for (const say of ['write a body falls from ten metres', 'γράψε ένα σώμα πέφτει από ύψος δέκα μέτρων',
    // Live: «γράψε πέντε όρους της οικονομίας» was on the board as it stands.
    'write four key terms of photosynthesis', 'write 6 adjectives that describe a hero', 'write five planets', 'γράψε πέντε όρους της οικονομίας', 'γράψε τρεις ήρωες του 1821', 'γράψε δέκα επίθετα που περιγράφουν έναν ήρωα']) {
    const { action, backup } = instantAction(say, benchRoom());
    assert.equal(action, null, say);
    assert.equal(backup?.kind, 'write_on_board', say);
  }
});

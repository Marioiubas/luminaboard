/**
 * How each step of the maths studio is done on paper, in the words of a Λύκειο class: what it is for,
 * what to do, what has to be written, and the mistake most often made there. The steps' ids are those
 * of the blocks in study.ts; a test keeps the two together.
 */
type Two = [el: string, en: string];
export interface Method { why: Two; do: Two[]; write?: Two; slip: Two }

export const METHOD: Record<string, Method> = {
  domain: {
    why: ['Όλα τα επόμενα γίνονται μόνο για τα x του πεδίου ορισμού.', 'Everything after this holds only for the x of the domain.'],
    do: [
      ['Παρονομαστής: διάφορος του 0.', 'A denominator: not 0.'],
      ['Υπόριζο τετραγωνικής ρίζας: μεγαλύτερο ή ίσο του 0.', 'Under a square root: at least 0.'],
      ['Λογάριθμος: ό,τι είναι μέσα του θετικό.', 'A logarithm: what is inside it positive.'],
      ['Κρατάμε τα x που ικανοποιούν όλους τους περιορισμούς μαζί.', 'Keep the x that satisfy all of these together.'],
    ],
    slip: ['Απλοποιούμε πρώτα τον τύπο και χάνεται ένας περιορισμός. Το πεδίο ορισμού βρίσκεται από τον αρχικό τύπο.', 'Simplifying first loses a restriction. The domain comes from the formula as given.'],
  },
  symmetry: {
    why: ['Αν η f είναι άρτια ή περιττή, αρκεί να τη μελετήσουμε για x ≥ 0.', 'If f is even or odd, studying x ≥ 0 is enough.'],
    do: [
      ['Ελέγχουμε ότι για κάθε $x \\in D_f$ είναι και $-x \\in D_f$.', 'Check that for each $x \\in D_f$ also $-x \\in D_f$.'],
      ['Υπολογίζουμε το $f(-x)$ και το συγκρίνουμε με το $f(x)$ και με το $-f(x)$.', 'Work out $f(-x)$ and compare it with $f(x)$ and with $-f(x)$.'],
    ],
    slip: ['Δεν ελέγχεται πρώτα ότι το πεδίο ορισμού είναι συμμετρικό ως προς το 0.', 'The domain is not first checked to be symmetric about 0.'],
  },
  zeros: {
    why: ['Δείχνει πού η καμπύλη κόβει τους άξονες και πού είναι πάνω ή κάτω από τον $x\'x$.', 'It shows where the curve cuts the axes and where it lies above or below the $x$ axis.'],
    do: [
      ['Με τον $x\'x$: λύνουμε την $f(x)=0$.', 'With the $x$ axis: solve $f(x)=0$.'],
      ['Με τον $y\'y$: βρίσκουμε το $f(0)$, αν το 0 ανήκει στο πεδίο ορισμού.', 'With the $y$ axis: find $f(0)$, if 0 is in the domain.'],
      ['Πρόσημο: παραγοντοποιούμε και κάνουμε πίνακα, ή χρησιμοποιούμε τη μονοτονία.', 'Sign: factor and make a table, or use monotony.'],
    ],
    slip: ['Μια ρίζα εκτός πεδίου ορισμού δεν απορρίπτεται.', 'A root outside the domain is not rejected.'],
  },
  monotony: {
    why: ['Το πρόσημο της $f\'$ δείχνει πού ανεβαίνει και πού κατεβαίνει η f. Εκεί που αλλάζει, έχουμε ακρότατο.', 'The sign of $f\'$ shows where f rises and falls. Where it changes there is an extremum.'],
    do: [
      ['Βρίσκουμε την $f\'(x)$ και την παραγοντοποιούμε.', 'Find $f\'(x)$ and factor it.'],
      ['Λύνουμε την $f\'(x)=0$.', 'Solve $f\'(x)=0$.'],
      ['Βρίσκουμε το πρόσημο της $f\'$ ανάμεσα στις ρίζες και συμπληρώνουμε τον πίνακα μεταβολών.', 'Find the sign of $f\'$ between the roots and fill in the table of variation.'],
      ['Υπολογίζουμε την τιμή της f σε κάθε σημείο όπου αλλάζει η μονοτονία.', 'Work out f at each point where the monotony changes.'],
    ],
    write: ['Η f είναι συνεχής στο Δ και $f\'(x)>0$ σε κάθε εσωτερικό σημείο του Δ, άρα είναι γνησίως αύξουσα στο Δ.', 'f is continuous on Δ and $f\'(x)>0$ at every inner point of Δ, so it is strictly increasing on Δ.'],
    slip: ['Γράφουμε «γνησίως αύξουσα στο $A \\cup B$». Η μονοτονία δίνεται σε κάθε διάστημα χωριστά.', 'Writing "increasing on $A \\cup B$". Monotony is stated on each interval separately.'],
  },
  limits: {
    why: ['Χρειάζονται για το σύνολο τιμών και για τις ασύμπτωτες.', 'They are needed for the range and for the asymptotes.'],
    do: [
      ['Παίρνουμε το όριο σε κάθε ανοικτό άκρο του πεδίου ορισμού.', 'Take the limit at each open end of the domain.'],
      ['Σε απροσδιοριστία $\\frac{0}{0}$ ή $\\frac{\\infty}{\\infty}$: παραγοντοποίηση, κοινός παράγοντας ή κανόνας De L’Hospital.', 'For $\\frac{0}{0}$ or $\\frac{\\infty}{\\infty}$: factor, take out the largest term, or De L’Hospital.'],
      ['Το $0 \\cdot \\infty$ γράφεται πρώτα ως πηλίκο.', 'Write $0 \\cdot \\infty$ as a quotient first.'],
    ],
    slip: ['Ο κανόνας De L’Hospital εφαρμόζεται χωρίς να υπάρχει απροσδιοριστία $\\frac{0}{0}$ ή $\\frac{\\infty}{\\infty}$.', 'De L’Hospital is used where there is no $\\frac{0}{0}$ or $\\frac{\\infty}{\\infty}$.'],
  },
  range: {
    why: ['Δείχνει ποιες τιμές παίρνει η f, άρα και πόσες λύσεις έχει η $f(x)=\\alpha$.', 'It shows which values f takes, and so how many solutions $f(x)=\\alpha$ has.'],
    do: [
      ['Σε κάθε διάστημα μονοτονίας βρίσκουμε την εικόνα του από τις τιμές ή τα όρια στα άκρα.', 'On each interval of monotony find its image from the values or limits at the ends.'],
      ['Σε γνησίως φθίνουσα τα άκρα αλλάζουν σειρά.', 'Where f decreases, the ends change places.'],
      ['Ενώνουμε τις εικόνες.', 'Take the union of the images.'],
    ],
    write: ['Η f είναι συνεχής και γνησίως μονότονη στο Δ, άρα το $f(\\Delta)$ είναι διάστημα με άκρα τα όρια της f στα άκρα του Δ.', 'f is continuous and strictly monotonic on Δ, so $f(\\Delta)$ is an interval whose ends are the limits of f at the ends of Δ.'],
    slip: ['Δεν αναφέρεται η συνέχεια της f.', 'The continuity of f is not mentioned.'],
  },
  convexity: {
    why: ['Το πρόσημο της $f\'\'$ δείχνει πώς στρίβει η καμπύλη.', 'The sign of $f\'\'$ shows which way the curve bends.'],
    do: [
      ['Παραγωγίζουμε την $f\'$ και λύνουμε την $f\'\'(x)=0$.', 'Differentiate $f\'$ and solve $f\'\'(x)=0$.'],
      ['$f\'\'>0$: κυρτή. $f\'\'<0$: κοίλη.', '$f\'\'>0$: convex. $f\'\'<0$: concave.'],
      ['Σημείο καμπής έχουμε εκεί που αλλάζει η κυρτότητα και υπάρχει εφαπτομένη.', 'There is an inflection point where the convexity changes and a tangent exists.'],
    ],
    slip: ['Κάθε ρίζα της $f\'\'$ λογίζεται σημείο καμπής. Χρειάζεται και αλλαγή προσήμου, π.χ. η $x^4$ δεν έχει στο 0.', 'Every root of $f\'\'$ is taken as an inflection point. The sign has to change too: $x^4$ has none at 0.'],
  },
  asymptotes: {
    why: ['Είναι οι ευθείες που πλησιάζει η καμπύλη στα άκρα της.', 'They are the lines the curve approaches at its ends.'],
    do: [
      ['Κατακόρυφη $x=x_0$: όταν κάποιο πλευρικό όριο στο $x_0$ είναι $\\pm\\infty$.', 'Vertical $x=x_0$: when a one-sided limit at $x_0$ is $\\pm\\infty$.'],
      ['Οριζόντια $y=\\ell$: όταν το όριο στο $\\pm\\infty$ είναι αριθμός.', 'Horizontal $y=\\ell$: when the limit at $\\pm\\infty$ is a number.'],
      ['Πλάγια $y=\\lambda x+\\beta$: $\\lambda=\\lim \\frac{f(x)}{x}$ και $\\beta=\\lim \\left(f(x)-\\lambda x\\right)$.', 'Oblique $y=\\lambda x+\\beta$: $\\lambda=\\lim \\frac{f(x)}{x}$ and $\\beta=\\lim \\left(f(x)-\\lambda x\\right)$.'],
    ],
    slip: ['Εξετάζεται μόνο το $+\\infty$ και ξεχνιέται το $-\\infty$.', 'Only $+\\infty$ is looked at and $-\\infty$ is forgotten.'],
  },
  move: {
    why: ['Το πρόσημο διαβάζεται μόνο όταν το δεύτερο μέλος είναι 0.', 'A sign can be read only when the right side is 0.'],
    do: [['Μεταφέρουμε όλους τους όρους στο πρώτο μέλος και κάνουμε πράξεις.', 'Move every term to the left side and tidy up.']],
    slip: ['Πολλαπλασιάζουμε την ανίσωση με παράσταση που δεν ξέρουμε το πρόσημό της.', 'Multiplying the inequality by something whose sign is not known.'],
  },
  signs: {
    why: ['Ένα γινόμενο αλλάζει πρόσημο μόνο στις ρίζες των παραγόντων του.', 'A product changes sign only at the roots of its factors.'],
    do: [
      ['Παραγοντοποιούμε και βρίσκουμε τις ρίζες κάθε παράγοντα.', 'Factor and find the roots of each factor.'],
      ['Βάζουμε τις ρίζες με τη σειρά σε πίνακα προσήμων.', 'Put the roots in order in a sign table.'],
      ['Πολλαπλασιάζουμε τα πρόσημα σε κάθε στήλη.', 'Multiply the signs in each column.'],
    ],
    slip: ['Οι ρίζες του παρονομαστή μπαίνουν στη λύση. Αυτές εξαιρούνται πάντα.', 'Roots of the denominator end up in the solution. They are always left out.'],
  },
  derivative: {
    why: ['Η κλίση της εφαπτομένης στο $x_0$ είναι ο αριθμός $f\'(x_0)$.', 'The slope of the tangent at $x_0$ is the number $f\'(x_0)$.'],
    do: [['Παραγωγίζουμε με τους κανόνες αθροίσματος, γινομένου, πηλίκου και σύνθεσης.', 'Differentiate with the sum, product, quotient and chain rules.']],
    slip: ['Στη σύνθετη συνάρτηση ξεχνιέται η παράγωγος του εσωτερικού.', 'In a composite function the inner derivative is forgotten.'],
  },
  points: {
    why: ['Η εφαπτομένη ορίζεται από το σημείο επαφής, και αυτό εδώ δεν δίνεται.', 'A tangent is fixed by its point of contact, which is not given here.'],
    do: [
      ['Ονομάζουμε $x_0$ την τετμημένη του σημείου επαφής.', 'Call $x_0$ the abscissa of the point of contact.'],
      ['Με γνωστή κλίση λ: λύνουμε την $f\'(x_0)=\\lambda$.', 'For a given slope λ: solve $f\'(x_0)=\\lambda$.'],
      ['Από γνωστό σημείο: βάζουμε τις συντεταγμένες του στην $y-f(x_0)=f\'(x_0)(x-x_0)$ και λύνουμε ως προς $x_0$.', 'Through a given point: put its coordinates in $y-f(x_0)=f\'(x_0)(x-x_0)$ and solve for $x_0$.'],
    ],
    slip: ['Το σημείο από όπου περνά η εφαπτομένη λογίζεται σημείο επαφής, χωρίς να ανήκει στην καμπύλη.', 'The point it passes through is taken as the point of contact though it is not on the curve.'],
  },
  tangent: {
    why: ['Με το σημείο επαφής και την κλίση έχουμε την ευθεία.', 'The point of contact and the slope give the line.'],
    do: [
      ['Βρίσκουμε τα $f(x_0)$ και $f\'(x_0)$.', 'Find $f(x_0)$ and $f\'(x_0)$.'],
      ['Τα βάζουμε στην $y-f(x_0)=f\'(x_0)(x-x_0)$ και λύνουμε ως προς y.', 'Put them in $y-f(x_0)=f\'(x_0)(x-x_0)$ and solve for y.'],
    ],
    slip: ['Στη θέση της κλίσης μπαίνει η $f\'(x)$ με το x, αντί για τον αριθμό $f\'(x_0)$.', 'The slope is left as $f\'(x)$ with x in it instead of the number $f\'(x_0)$.'],
  },
  difference: {
    why: ['Το εμβαδόν ανάμεσα σε δύο καμπύλες εξαρτάται από τη διαφορά τους.', 'The area between two curves depends on their difference.'],
    do: [['Σχηματίζουμε τη διαφορά $f(x)-g(x)$ και κάνουμε πράξεις.', 'Form $f(x)-g(x)$ and tidy up.']],
    slip: ['Λείπει η παρένθεση στη g και αλλάζουν τα πρόσημά της.', 'The bracket around g is left out and its signs change.'],
  },
  integral: {
    why: ['Το εμβαδόν είναι το ολοκλήρωμα της απόλυτης τιμής.', 'The area is the integral of the absolute value.'],
    do: [
      ['Χωρίζουμε το διάστημα εκεί που αλλάζει το πρόσημο και βγάζουμε την απόλυτη τιμή.', 'Split the interval where the sign changes and remove the absolute value.'],
      ['Βρίσκουμε μια αρχική F και υπολογίζουμε $F(\\beta)-F(\\alpha)$ σε κάθε κομμάτι.', 'Find an antiderivative F and work out $F(\\beta)-F(\\alpha)$ on each piece.'],
      ['Προσθέτουμε τα κομμάτια. Το εμβαδόν βγαίνει θετικό.', 'Add the pieces. The area comes out positive.'],
    ],
    slip: ['Ολοκληρώνουμε χωρίς να χωρίσουμε το διάστημα, οπότε θετικά και αρνητικά μέρη αλληλοαναιρούνται.', 'Integrating without splitting, so positive and negative parts cancel.'],
  },
  limit: {
    why: ['Πρώτα βλέπουμε τι μορφή έχει το όριο, γιατί αυτή δείχνει τη μέθοδο.', 'First see which form the limit has, because that shows the method.'],
    do: [
      ['Αντικαθιστούμε. Αν βγαίνει αριθμός, τελειώσαμε.', 'Substitute. If a number comes out, that is it.'],
      ['Στο $\\frac{0}{0}$: παραγοντοποίηση, συζυγής παράσταση ή De L’Hospital.', 'For $\\frac{0}{0}$: factor, multiply by the conjugate, or De L’Hospital.'],
      ['Στο άπειρο: κοινός παράγοντας η μεγαλύτερη δύναμη.', 'At infinity: take out the highest power.'],
      ['Σε $\\frac{\\alpha}{0}$ με $\\alpha \\ne 0$: εξετάζουμε το πρόσημο δεξιά και αριστερά.', 'For $\\frac{\\alpha}{0}$ with $\\alpha \\ne 0$: look at the sign on each side.'],
    ],
    slip: ['Στο $\\frac{\\alpha}{0}$ δίνεται απάντηση χωρίς τα πλευρικά όρια.', 'For $\\frac{\\alpha}{0}$ an answer is given without the one-sided limits.'],
  },
};
/** A step's method, if there is one: «result» and what could not be worked out have none. */
export const methodOf = (block: string): Method | undefined => (Object.hasOwn(METHOD, block) ? METHOD[block] : undefined);

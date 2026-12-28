import type { LessonChapter, LykeioGrade, LykeioTrack } from './types';

/** The words of a request for a part of a school book, taken apart. No catalogue here, so the teacher's screen can use it at once. */
export interface BookWords {
  grade?: LykeioGrade;
  /** What the subject is called, folded, and how it was said. */
  subject?: RegExp;
  name?: string;
  track?: LykeioTrack;
  /** «2.3», «5»; for Γ΄ maths «β2.3». */
  number?: string;
  /** true: a section was named («παράγραφος»), false: a chapter. */
  isSection?: boolean;
  topic: string[];
  /** Words that fit almost any unit («βασικά», «έννοιες»): they only break a tie. */
  weak: string[];
}

const fold = (s: string): string =>
  s.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').replace(/ς/g, 'σ').replace(/[΄'’´`]/g, '').replace(/(\d)[,-](?=\d)/g, '$1.').replace(/[^\p{L}\p{N}.·]+/gu, ' ').replace(/\.(?!\d)/g, ' ').replace(/\s+/g, ' ').trim();

const CLASS_EL = '(?:ταξη|ταξησ|ταξισ|λυκειου|λυκειο|γενικου)';
const CLASS_EN = '(?:grade|year|class|lyceum|lykeio|lykeiou|lyceum class|(?:year |class )?of (?:high school|lyceum|lykeio|upper school))';
const GRADES: Array<[LykeioGrade, RegExp]> = [
  ['A', new RegExp(`(?:^| )(?:(?:στην?|στη|τησ|τη|την|για την?) )?(?:πρωτησ|πρωτη|α|αλφα|a) (?:${CLASS_EL} ?)+|(?:^| )(?:the )?(?:first|1st|alpha|a|10th|tenth) ${CLASS_EN}|(?:^| )(?:year|grade|class) (?:1|10|a|one)(?= |$)`)],
  ['B', new RegExp(`(?:^| )(?:(?:στην?|στη|τησ|τη|την|για την?) )?(?:δευτερασ|δευτερησ|δευτερα|δευτερη|β|βητα|b) (?:${CLASS_EL} ?)+|(?:^| )(?:the )?(?:second|2nd|beta|b|11th|eleventh) ${CLASS_EN}|(?:^| )(?:year|grade|class) (?:2|11|b|two)(?= |$)`)],
  ['C', new RegExp(`(?:^| )(?:(?:στην?|στη|τησ|τη|την|για την?) )?(?:τριτησ|τριτη|γ|γαμμα|γαμα|τελευταια|τελευταιασ) (?:${CLASS_EL} ?)+|(?:^| )(?:the )?(?:third|3rd|gamma|g|c|last|final|12th|twelfth) ${CLASS_EN}|(?:^| )(?:year|grade|class) (?:3|12|g|c|three)(?= |$)`)],
];

const SUBJECTS: Array<[RegExp, RegExp, string]> = [
  [/(?:^| )(?:στην? |στη |τησ |την? |τη )?(?:φυσικησ|φυσικη)(?= |$)|\bphysics\b/, /^φυσικη/, 'Φυσική'],
  [/(?:^| )(?:στην? |στη |τησ |την? |τη )?(?:χημειασ|χημεια)(?= |$)|\bchemistry\b/, /^χημεια/, 'Χημεία'],
  [/(?:^| )(?:στην? |στη |τησ |την? |τη )?(?:βιολογιασ|βιολογια)(?= |$)|\bbiology\b/, /^βιολογια/, 'Βιολογία'],
  [/(?:^| )(?:στην? |στη |τησ |την? |τη )?(?:αλγεβρασ|αλγεβρα)(?= |$)|\balgebra\b/, /^αλγεβρα/, 'Άλγεβρα'],
  [/(?:^| )(?:στην? |στη |τησ |την? |τη )?(?:γεωμετριασ|γεωμετρια)(?= |$)|\bgeometry\b/, /^γεωμετρια/, 'Γεωμετρία'],
  [/(?:^| )(?:στα |των |τα )?(?:μαθηματικων|μαθηματικα)(?= |$)|\bmath(?:s|ematics)?\b/, /^(?:μαθηματικα|αλγεβρα|γεωμετρια)/, 'Μαθηματικά'],
  [/(?:^| )(?:στην? |στη |τησ |την? |τη |στο |του |το )?(?:πληροφορικησ|πληροφορικη|αεππ)(?= |$)|\b(?:computer science|informatics|computing|programming class)\b/, /^(?:πληροφορικη|εφαρμογεσ πληροφορικησ|αρχεσ τησ επιστημησ)/, 'Πληροφορική'],
  [/(?:^| )(?:στην? |στη |τησ |την? |τη |στο |του |το )?(?:οικονομιασ|οικονομια|αοθ)(?= |$)|\beconomics\b/, /^οικονομια/, 'Οικονομία'],
  [/(?:^| )(?:στα |των |τα )?(?:αρχαιων|αρχαια)(?: ελληνικ\S+)?(?= |$)|\bancient greek\b/, /^αρχαια/, 'Αρχαία Ελληνικά'],
  [/(?:^| )(?:στα |των |τα )?(?:λατινικων|λατινικα)(?= |$)|\blatin\b/, /^λατινικα/, 'Λατινικά'],
  [/(?:^| )(?:στην? |στη |τησ |την? |τη )?(?:ιστοριασ|ιστορια)(?= |$)|\bhistory\b/, /^ιστορια/, 'Ιστορία'],
  [/(?:^| )(?:στα |των |τα )?(?:θρησκευτικων|θρησκευτικα)(?= |$)/, /^θρησκευτικα/, 'Θρησκευτικά'],
  [/(?:^| )(?:στην? |στη |τησ |την? |τη )?(?:φιλοσοφιασ|φιλοσοφια)(?= |$)|\bphilosophy\b/, /^φιλοσοφια/, 'Φιλοσοφία'],
  [/(?:^| )(?:στην? |στη |τησ |την? |τη )?πολιτικη[σ]? παιδεια[σ]?(?= |$)/, /^πολιτικη παιδεια/, 'Πολιτική Παιδεία'],
];

const TRACKS: Array<[RegExp, LykeioTrack]> = [
  [/(?:^| )(?:(?:θετικων|θετικησ)(?: σπουδων| κατευθυνσησ)?|(?:τησ )?κατευθυνσησ|προσανατολισμου)(?= |$)|\b(?:science|advanced) (?:track|direction)\b/, 'science'],
  [/(?:^| )γενικησ(?: παιδειασ)?(?= |$)|\b(?:common core|general education)\b/, 'general'],
];

const ORDINALS: Record<string, string> = {
  πρωτο: '1', πρωτου: '1', πρωτη: '1', πρωτησ: '1', ενα: '1', δευτερο: '2', δευτερου: '2', δευτερη: '2', δευτερησ: '2', δυο: '2', τριτο: '3', τριτου: '3', τριτη: '3', τριτησ: '3', τρια: '3', τρεια: '3',
  τεταρτο: '4', τεταρτου: '4', τεταρτη: '4', τεσσερα: '4', πεμπτο: '5', πεμπτου: '5', πεμπτη: '5', πεντε: '5', εκτο: '6', εκτου: '6', εκτη: '6', εξι: '6', εβδομο: '7', εβδομου: '7', εβδομη: '7', εφτα: '7', επτα: '7',
  ογδοο: '8', ογδοου: '8', ογδοη: '8', οχτω: '8', οκτω: '8', ενατο: '9', ενατου: '9', ενατη: '9', εννια: '9', εννεα: '9', δεκατο: '10', δεκατου: '10', δεκατη: '10', δεκα: '10', εντεκα: '11', ενδεκα: '11', δωδεκα: '12', δεκατρια: '13',
  first: '1', one: '1', second: '2', two: '2', third: '3', three: '3', fourth: '4', four: '4', fifth: '5', five: '5', sixth: '6', six: '6', seventh: '7', seven: '7', eighth: '8', eight: '8', ninth: '9', nine: '9', tenth: '10', ten: '10',
};
const N = `(?:\\d+(?:\\.\\d+)*|${Object.keys(ORDINALS).join('|')})`;
const PLACE = '(κεφαλαιο|κεφαλαιου|ενοτητα|ενοτητασ|παραγραφο|παραγραφου|παραγραφοσ|υποενοτητα|υποενοτητασ|chapter|section|unit|paragraph)';
const AFTER = new RegExp(`(?:^| )${PLACE} (?:το |την? |number |νουμερο |αριθμοσ )?(?:([αβ]|b|a) ?)?(${N})(?:(?: (?:τελεια|κομμα|point) | )(${N}))?(?= |$)`);
const BEFORE = new RegExp(`(?:^| )(${N})[οηoσ]? ${PLACE}(?= |$)`);
const BARE = /(?:^| )([αβab]?)(\d+\.\d+)(?= |$)/;

/** What other people call a unit, as its book calls it. */
const ALSO: Array<[RegExp, string]> = [
  // The longer names first: «angular momentum» before «momentum».
  // Both laws are in «Επίλυση τριγώνου» of the Algebra book, and in no title.
  [/\b(?:the )?(?:law of (?:co)?sines?|(?:co)?sine (?:rule|law))\b/, 'επιλυση τριγωνου'], [/(?:^| )νομ(?:οσ|ο|ου|οι|ουσ|ων) (?:των |του )?(?:συν)?ημιτον(?:ων|ου)(?: και (?:των )?(?:συν)?ημιτονων)?(?= |$)/, ' επιλυση τριγωνου'],
  [/(?:\bthe )?\b(?:equilibrium|balance) (?:of|between|in|for) (?:the )?(?:market|supply and demand|demand and supply)\b|\b(?:market|supply(?: and)? demand|demand and supply) equilibrium\b|(?:προσφορα[σ]?(?: και)?(?: τη)? ζητηση[σ]?|ζητηση[σ]?(?: και)?(?: την?)? προσφορα[σ]?)(?: και)? ισορροπια[σ]?|\bequilibrium price\b|\b(?:the )?(?:price|market) mechanism\b/, 'προσδιορισμοσ τιμων'], [/\b(?:the )?law of (?=supply|demand)/, ''], [/(?<=\b(?:supply|demand)) curves?\b/, ''],
  [/(?:^| )(?:ισορροπια[σ]? (?:στην? |τησ |μεταξυ )?(?:αγορα[σ]?|προσφορα[σ]?(?: και)?(?: τησ?)? ζητησ\S+|ζητησ\S+(?: και)?(?: τησ)? προσφορα[σ]?)|τιμη[σ]? ισορροπιασ|μηχανισμο\S* (?:των )?τιμων)(?= |$)/, ' προσδιορισμοσ τιμων'],
  [/\b(?:mitosis|meiosis|cell division)\b/, 'κυτταρικη διαιρεση'], [/(?:^| )(?:μιτωση[σ]?|μιτωτικη(?: διαιρεση)?|μειωτικη(?: διαιρεση)?|μειωση (?:του )?κυτταρου)(?= |$)/, ' κυτταρικη διαιρεση'], [/\b(?:cell|plasma) membranes?\b/, 'πλασματικη μεμβρανη'], [/(?:^| )κυτταρικη[σ]? μεμβρανη[σ]?(?= |$)/, ' πλασματικη μεμβρανη'],
  [/\bdna replication\b/, 'αντιγραφη γενετικησ πληροφοριασ'], [/(?:^| )αντιγραφη[σ]? (?:του )?dna(?= |$)/, ' αντιγραφη γενετικησ πληροφοριασ'], [/\b(?:protein synthesis|genetic code)\b/, 'εκφραση γενετικησ πληροφοριασ'], [/(?:^| )(?:πρωτεινοσυνθεση[σ]?|γενετικ(?:οσ|ο|ου) κωδικα[σ]?|συνθεση πρωτεινων)(?= |$)/, ' εκφραση γενετικησ πληροφοριασ'],
  [/\bbiotechnology\b/, 'βιοτεχνολογιασ'], [/\bimmune system\b/, 'ανοσοβιολογικου συστηματοσ'], [/\bdigestive system\b/, 'πεπτικο συστημα'], [/\b(?:circulatory system|heart)\b/, 'κυκλοφορικο συστημα'], [/(?:^| )καρδια[σ]?(?= |$)/, ' κυκλοφορικο συστημα'], [/\bnervous system\b/, 'νευρικο συστημα'], [/\brespiratory system\b/, 'αναπνευστικο συστημα'],
  [/\bradioactiv(?:e|ity)(?: decay)?\b/, 'ραδιενεργοσ διασπαση'], [/\b(?:newton'?s? first law|first law of (?:motion|newton))\b/, 'πρωτοσ νομοσ νευτωνα'], [/\b(?:newton'?s? second law|second law of (?:motion|newton))\b/, 'δευτεροσ νομοσ νευτωνα'], [/\b(?:newton'?s? third law|third law of (?:motion|newton))\b/, 'τριτοσ νομοσ νευτωνα'],
  [/\bgravit(?:y|ation)\b|\bgravitational fields?\b/, 'βαρυτικο πεδιο'], [/(?:^| )παγκοσμια[σ]? ελξη[σ]?(?= |$)/, ' βαρυτικο πεδιο'], [/\b(?:work and energy|kinetic energy)\b/, 'κινητικησ ενεργειασ'], [/\bpotential energy\b/, 'δυναμικη ενεργεια'], [/\belectric potential\b/, 'διαφορα δυναμικου'], [/(?:^| )(?:ηλεκτρικο |το )?δυναμικο(?= $)/, ' διαφορα δυναμικου'], [/\bcapacitors?\b/, 'πυκνωτεσ'], [/\belectric currents?\b/, 'ηλεκτρικο ρευμα'],
  [/\binterference\b/, 'συμβολη κυματων'], [/\bkinetic theory(?: of gas(?:es)?)?\b/, 'κινητικη θεωρια αεριων'], [/\btorques?\b/, 'ροπη δυναμησ'], [/\brotation(?:al motion)?\b/, 'στροφικη κινηση'], [/\bangular momentum\b/, 'στροφορμη'], [/\bx ?rays?\b/, 'ακτινεσ χ'],
  [/\b(?:ionic|covalent|chemical) bonds?(?:ing)?\b/, 'χημικο δεσμο'], [/\bmoles?\b/, 'αριθμοσ avogadro'], [/(?:^| )μολ(?= |$)/, ' αριθμοσ avogadro'], [/\bhydrocarbons?\b/, 'υδρογονανθρακεσ'], [/\balkanes?\b/, 'αλκανια'], [/\balkenes?\b/, 'αλκενια'], [/\bpolymers?\b/, 'πολυμερη'],
  [/\bstraight lines?\b(?! motion)/, 'ευθεια στο επιπεδο'], [/\bparabolas?\b/, 'παραβολη'], [/\bellipses?\b/, 'ελλειψη'], [/\bhyperbolas?\b/, 'υπερβολη'], [/\bcongruent triangles?\b/, 'τριγωνα'], [/(?:^| )ισα τριγωνα(?= |$)/, ' τριγωνα'], [/\bsimilar triangles?\b/, 'ομοιοτητα'], [/(?:^| )ομοια τριγωνα(?= |$)/, ' ομοιοτητα'], [/\bpythagor(?:as|ean)(?: theorem)?\b/, 'μετρικεσ σχεσεισ'], [/\bparallel lines?\b/, 'παραλληλεσ ευθειεσ'], [/\barea of (?:a |the )?circle\b/, 'μετρηση κυκλου'],
  [/\bmonotonic(?:ity)?\b/, 'μονοτονια'], [/\bextrem(?:a|um|e values?)\b/, 'ακροτατα'], [/\b(?:convexity|concavity|inflection points?)\b/, 'κυρτοτητα'], [/\basymptotes?\b/, 'ασυμπτωτεσ'],
  [/\bfrench revolution\b/, 'γαλλικη επανασταση'], [/\bindustrial revolution\b/, 'βιομηχανικη επανασταση'], [/\bgreek (?:revolution|war of independence)\b/, 'ελληνικη επανασταση'], [/\bbyzanti(?:um|ne empire)\b/, 'βυζαντιου'], [/\b(?:production costs?|costs? of production)\b/, 'κοστοσ παραγωγησ'],
  [/\bbasics? of functions?\b|\bfunctions?\b/, 'συναρτησεισ'], [/\bderivatives?\b|\bdifferentiation\b/, 'διαφορικοσ λογισμοσ'], [/\bintegrals?\b|\bintegration\b/, 'ολοκληρωτικοσ λογισμοσ'], [/\blimits?\b/, 'οριο'],
  [/\bcollisions?\b/, 'κρουσεισ'], [/\boscillations?\b/, 'ταλαντωσεισ'], [/\bwaves?\b/, 'κυματα'], [/\bfluids?\b/, 'ρευστα'], [/\brigid bod(?:y|ies)\b/, 'στερεου σωματοσ'], [/\bmomentum\b/, 'ορμησ'], [/\bthermodynamics\b/, 'θερμοδυναμικη'],
  [/\b(?:straight|linear)[ -]?(?:line )?motion\b|\bmotion (?:in|on|along) a (?:straight )?line\b/, 'ευθυγραμμη κινηση'], [/\bmagnetic fields?\b/, 'μαγνητικο πεδιο'], [/\belectric fields?\b/, 'ηλεκτρικο πεδιο'], [/\b(?:electromagnetic )?induction\b/, 'ηλεκτρομαγνητικη επαγωγη'],
  [/\b(?:inclined? plane|friction)\b/, 'κεκλιμενο επιπεδο'], [/\bnewton'?s? laws?\b/, 'νομοσ νευτωνα'], [/\bcircular motion\b/, 'κυκλικη κινηση'], [/\bprojectiles?\b/, 'οριζοντια βολη'],
  [/\bequations?\b/, 'εξισωσεισ'], [/\binequalit(?:y|ies)\b/, 'ανισωσεισ'], [/\b(?:sequences?|progressions?)\b/, 'προοδοι'], [/\btrigonometry\b/, 'τριγωνομετρια'], [/\bpolynomials?\b/, 'πολυωνυμα'], [/\blogarithms?\b/, 'λογαριθμοι'], [/\bexponentials?\b/, 'εκθετικη'],
  [/\bvectors?\b/, 'διανυσματα'], [/\bconics?(?: sections)?\b/, 'κωνικεσ τομεσ'], [/\bprobabilit(?:y|ies)\b/, 'πιθανοτητεσ'], [/\btriangles?\b/, 'τριγωνα'], [/\bparallelograms?\b/, 'παραλληλογραμμα'], [/\babsolute values?\b/, 'απολυτη τιμη'], [/\bcircles?\b/, 'κυκλοσ'], [/\breal numbers?\b/, 'πραγματικοι αριθμοι'],
  [/\b(?:chemical )?equilibrium\b/, 'χημικη ισορροπια'], [/\bacids?(?: and bases?)?\b/, 'οξεα βασεισ'], [/\b(?:redox|oxidation)\b/, 'οξειδοαναγωγη'], [/\bthermochemistry\b/, 'θερμοχημεια'], [/\b(?:chemical )?kinetics\b/, 'χημικη κινητικη'], [/\borganic(?: chemistry)?\b/, 'οργανικη'], [/\bperiodic table\b/, 'περιοδικοσ πινακασ'], [/\bstoichiometry\b/, 'στοιχειομετρια'],
  [/\bphotosynthesis\b/, 'φωτοσυνθεση'], [/\brespiration\b/, 'κυτταρικη αναπνοη'], [/\benzymes?\b/, 'ενζυμα'], [/\belectrolysis\b/, 'ηλεκτρολυση'], [/\bgas(?:es)? laws?\b/, 'νομοι αεριων'], [/\bcontinuity\b/, 'συνεχεια συναρτησησ'], [/\brefugees?\b/, 'προσφυγικο ζητημα'],
  [/\bcells?\b/, 'κυτταρο'], [/\bgenetics\b|\bheredity\b/, 'κληρονομικοτητα'], [/\bmutations?\b/, 'μεταλλαξεισ'], [/\bevolution\b/, 'εξελιξη'], [/\becosystems?\b/, 'οικοσυστηματοσ'], [/\bviruses\b/, 'ιοι'], [/\bgenetic material\b|\bdna\b/, 'γενετικο υλικο'], [/\bimmun(?:e|ity)\b/, 'αμυνασ'],
  [/\bsupply(?: and)? demand\b|\bdemand(?: and)? supply\b/, 'προσδιορισμοσ τιμων'], [/(?:^| )(?:προσφορα[σ]?(?: και)? (?:τη )?ζητηση[σ]?|ζητηση[σ]?(?: και)? (?:την? )?προσφορα[σ]?)(?= |$)/, ' προσδιορισμοσ τιμων'], [/\bdemand\b/, 'ζητηση'], [/\bsupply\b/, 'προσφορα'], [/\bgdp\b/, 'ακαθαριστο εγχωριο προιον'], [/\binflation\b/, 'πληθωρισμοσ'], [/\barrays?\b/, 'πινακεσ'], [/\bloops?\b/, 'δομη επαναληψησ'], [/\bsubprogram(?:me)?s?\b|\bprocedures?\b/, 'υποπρογραμματα'], [/\balgorithms?\b/, 'αλγοριθμοι'],
  [/(?:^| )παραγωγ(?:οσ|οι|ουσ|ο|ων|ου)(?= |$)/, ' διαφορικοσ λογισμοσ'], [/(?:^| )ολοκληρωμα(?:τα|των|τοσ)?(?= |$)/, ' ολοκληρωτικοσ λογισμοσ'], [/(?:^| )αορισττ?(?:α|ο|ου|ων) ολοκληρωτικοσ λογισμοσ/, ' αοριστο ολοκληρωμα'], [/(?:^| )ορισμεν(?:α|ο|ου|ων) ολοκληρωτικοσ λογισμοσ/, ' ορισμενο ολοκληρωμα'],
  [/(?:^| )(?:οριων|ορια)(?= |$)/, ' οριο'], [/(?:^| )(?:(?:θεωρημα )?(?:του )?(?:bolzano|μπολζανο)|ενδιαμεσων τιμων)(?= |$)/, ' συνεχεια συναρτησησ'], [/(?:^| )(?:θεωρημα )?(?:του )?(?:rolle|ρολ)(?= |$)/, ' μεσησ τιμησ'], [/(?:^| )(?:θεωρημα )?(?:του )?(?:fermat|φερμα)(?= |$)/, ' τοπικα ακροτατα'], [/(?:^| )(?:μονοτονια|μονοτονιασ)(?= |$)/, ' μονοτονια'], [/(?:^| )πυθαγορειο(?: θεωρημα)?(?= |$)/, ' μετρικεσ σχεσεισ'], [/(?:^| )αεπ(?= |$)/, ' ακαθαριστο εγχωριο προιον'], [/(?:^| )νομ(?:οι|ουσ|ων|οσ) (?:του )?νευτωνα(?= |$)/, ' νομοσ νευτωνα'], [/(?:^| )μενδελ(?= |$)/, ' μενδελικη'], [/(?:^| )(?:στερεο|στερεα)(?= |$)/, ' στερεου σωματοσ'], [/(?:^| )ph(?= |$)/, ' οξεα βασεισ'],
];

/** Said around a request, and nothing about the unit itself. */
const TALK = new Set(
  ('λουμινα lumina παρακαλω σε μου μασ τουσ ο η το οι τα τον την τη του τησ των τουσ τισ στο στη στην στον στα στισ στουσ με για απο και ειναι ενα εναν μια μιαν να θα που πωσ τι οτι εδω εκει τωρα λιγο λιγη λιγα ολο ολη ολα αυτο αυτη αυτου αυτησ αυτα ' +
    'φερε φερεσ φερτε ανοιξε ανοιξουμε δειξε δειξεισ βαλε βαλεισ γραψε γραψεισ παμε πηγαινε τραβα τραβηξε βγαλε παρε φορτωσε φορτωσεισ κανε κανουμε ξεκινα ξεκιναμε ξεκινησε αρχιζουμε εμφανισε θελω θελουμε μπορεισ δωσε ετοιμασε φτιαξε ' +
    'βιβλιο βιβλιου βιβλια σχολικο σχολικου σελιδα σελιδασ σελιδεσ πινακα πινακασ διαφανεια κεφαλαιο κεφαλαιου κεφαλαια ενοτητα ενοτητασ παραγραφο παραγραφου παραγραφοσ μαθημα μαθηματοσ μαθηματα υλη υλησ ταξη ταξησ λυκειου λυκειο γενικου υποενοτητα ' +
    'σημειωσεισ σημειωση θεωρια θεωριασ περιληψη συντομα συντομεσ σχετικα πανω μεσα ασκησεισ ασκηση ασκησεων πειραμα ' +
    'please can could you we i us me the a an of to in on at for with from and is are it its this that now bring open show put pull load get give up out onto page pages book books textbook school board whiteboard slide chapter section unit paragraph lesson notes note theory about class grade year high lyceum lykeio some write start take exercises exercise do want would like let s go what have need says say λεει γραφει')
    .split(' ')
);
const WEAK = /^(?:βασικ|εννοι|στοιχει|γενικ|εισαγωγ|κυρι|ορισμ|αρχ(?:εσ|ων)$|πρωτ|basic|intro|concept|main|fundamental|definition|foundation)/;

const ENDING = /(?:ματων|ματοσ|ματα|ιασ|ιων|εων|εισ|εωσ|ουσ|οντασ|μα|ησ|ων|ον|οσ|ου|οι|ασ|εσ|ισ|υσ|α|ε|η|ι|ο|υ|σ)$/;
/** «1ου βαθμού» as it is said: «πρώτου βαθμού». */
export const countWords = (s: string): string =>
  s.replace(/(?<![\d.])([1-4])(?:ο|ου|η|ησ|οσ)(?= )/g, (_, n: string) => ['πρωτου', 'δευτερου', 'τριτου', 'τεταρτου'][Number(n) - 1]);

/** The part of a Greek word that stays the same in every case. */
export const stemOf = (w: string): string => {
  if (!/[α-ω]/.test(w)) return w.length > 5 ? w.replace(/(?:ies|es|s)$/, '') : w;
  const s = w.replace(ENDING, '');
  return s.length >= 3 ? s : w.slice(0, 3);
};

export function bookWords(text: string): BookWords {
  let t = ` ${fold(text).replace(/·/g, ' ')} `.replace(/\s+/g, ' ');
  const out: BookWords = { topic: [], weak: [] };
  const take = (re: RegExp): RegExpExecArray | null => {
    const m = re.exec(t);
    if (m) t = `${t.slice(0, m.index)} ${t.slice(m.index + m[0].length)}`.replace(/\s+/g, ' ');
    return m;
  };
  const digits = (s: string) => ORDINALS[s] ?? s;
  // «της Β», «στη Γάμμα», with no «λυκείου» after it.
  const bare1 = new RegExp('(?:^| )(?:στην?|στη|τησ|για την?|for|of) (?:(α|αλφα|alpha)|(β|βητα|beta)|(γ|γαμμα|γαμα|gamma))(?= |$)');
  // «στη δευτέρα λυκείου» before «δεύτερη παράγραφος», «της πρώτης τάξης» before «πρώτο κεφάλαιο».
  for (const [g, re] of GRADES) if (take(re)) { out.grade = g; break; }
  if (!out.grade) { const m = take(bare1); if (m) out.grade = m[1] ? 'A' : m[2] ? 'B' : 'C'; }
  const after = take(AFTER) ?? null;
  const before = after ? null : take(BEFORE);
  const bare = after || before ? null : take(BARE);
  if (after) {
    out.number = `${after[2] ? (/[βb]/.test(after[2]) ? 'β' : 'α') : ''}${digits(after[3])}${after[4] ? `.${digits(after[4])}` : ''}`;
    out.isSection = /^(?:παραγραφ|υποενοτ|section|paragraph)/.test(after[1]) || out.number.includes('.') ? true : /^(?:κεφαλ|chapter)/.test(after[1]) ? false : undefined;
  } else if (before) {
    out.number = digits(before[1]);
    out.isSection = /^(?:παραγραφ|υποενοτ|section|paragraph)/.test(before[2]) || out.number.includes('.') ? true : /^(?:κεφαλ|chapter)/.test(before[2]) ? false : undefined;
  } else if (bare) {
    out.number = `${bare[1] ? (/[βb]/.test(bare[1]) ? 'β' : 'α') : ''}${bare[2]}`;
    out.isSection = true;
  }
  for (const [re, track] of TRACKS) if (take(re)) { out.track = track; break; }
  for (const [said, title, name] of SUBJECTS) {
    // «οργανική χημεία», «πολιτική οικονομία»: there the subject's name is part of the unit's.
    if (name === 'Χημεία' && /οργανικη[σ]? χημεια/.test(t)) { out.subject = title; out.name = name; break; }
    if (take(said)) { out.subject = title; out.name = name; break; }
  }
  t = countWords(t);
  for (const [re, as] of ALSO) t = t.replace(new RegExp(re.source, 'g'), as);
  for (const w of t.replace(/\s+/g, ' ').trim().split(' ')) {
    if (!w || TALK.has(w) || /^[\d.]+$/.test(w) || (w.length < 3 && w !== 'ιοι')) continue;
    const list = WEAK.test(w) ? out.weak : out.topic;
    if (!list.includes(w)) list.push(w);
  }
  if (!out.topic.length && out.weak.length && !out.number) { out.topic = out.weak; out.weak = []; }
  return out;
}

/** «της Β», «η πρώτη», «το δεύτερο», «φυσική»: which of the places on offer was meant. Null when it is not an answer to that. */
export function answersChoice(text: string, choices: Array<Pick<LessonChapter, 'grade' | 'subject'>>): number | null {
  const said = fold(text).replace(/(?:^| )(?:λουμινα|lumina|παρακαλω|please|εννοω|i mean)(?= |$)/g, ' ').trim();
  if (!said || said.split(' ').length > 6) return null;
  const only = (keep: (c: Pick<LessonChapter, 'grade' | 'subject'>) => boolean): number | null => {
    const at = choices.map((c, i) => (keep(c) ? i : -1)).filter((i) => i >= 0);
    return at.length === 1 ? at[0] : null;
  };
  const w = bookWords(text);
  const alone = /^(?:(?:αυτο|αυτη|εκεινο|εκεινη) )?(?:(?:στην?|στη|τησ|για την?|την?|τη|η|το|του|απο την?|the|for|in) )*(?:(α|αλφα|a|alpha)|(β|βητα|b|beta)|(γ|γαμμα|γαμα|g|c|gamma))$/.exec(said);
  const grade = w.grade ?? (alone ? (alone[1] ? 'A' : alone[2] ? 'B' : 'C') : undefined);
  if (grade || w.subject) {
    if (w.topic.length) return null;
    return only((c) => (!grade || c.grade === grade) && (!w.subject || w.subject.test(fold(c.subject))));
  }
  const nth = /^(?:(?:το|την?|τη|η|the) )?(πρωτο|πρωτη|δευτερο|δευτερη|δευτερα|τριτο|τριτη|τεταρτο|τεταρτη|τελευταιο|τελευταια|first|second|third|fourth|last)(?: one)?$/.exec(said);
  if (!nth) return null;
  const n = /^(?:τελευται|last)/.test(nth[1]) ? choices.length : nth[1] === 'δευτερα' ? 2 : Number(ORDINALS[nth[1]]);
  // «η πρώτη» of three classes is the class too; both ways it is the same one when they start from Α΄.
  return n >= 1 && n <= choices.length ? n - 1 : null;
}

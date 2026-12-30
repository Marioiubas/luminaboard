import { KNOBS, sanitizeModel, type ModelKind, type ModelSpec } from '../../shared/diagram/models';
import { clean, leaves } from './exactWords';

/** «Σχεδίασε το ανθρώπινο μάτι», «ένα στάσιμο κύμα με 3 κοιλίες», «την αύξηση της ζήτησης»: read for certain or not at all. */
const w = (source: string) => new RegExp(`(?<![\\p{L}\\d])(?:${source})(?![\\p{L}\\d])`, 'gu');
const has = (t: string, source: string) => w(source).test(t);
const NUM = '(\\d+(?:\\.\\d+)?)', LINK = '(?: (?:σε|στα|στουσ|στισ|ιση με|ισο με|ισα με|=|of|to|at|be|is|equal to))?';

const EYE = '(?:ανθρωπινο(?:υ)? )?(?:ματι(?:ου)?|οφθαλμ(?:οσ|ο|ου))|(?:human )?eye|eyeball';
const SHORT = 'μυωπ(?:ια(?:σ)?|ικο(?:υ)?|ικοσ)|short sight(?:ed(?:ness)?)?|short-sight(?:ed(?:ness)?)?|near-?sighted(?:ness)?|myopi[ac]', LONG = 'υπερμετρωπ(?:ια(?:σ)?|ικο(?:υ)?)|πρεσβυωπια(?:σ)?|long sight(?:ed(?:ness)?)?|long-sight(?:ed(?:ness)?)?|far-?sighted(?:ness)?|hyperopia', SOUND = 'κανονικο|υγιεσ|φυσιολογικο|normal|healthy';
const PRISM = 'πρισμα(?:τοσ)?|prism', SPECTRUM = 'λευκο(?:υ)? φω(?:σ|τοσ)|φω(?:σ|τοσ)|φασμα(?:τοσ)?|χρωματα|ουρανιο τοξο|white light|light|spectrum|colou?rs|rainbow', SPLITS = 'αναλυση|διασπορα|αναλυει|αναλυεται|διασπα|dispersion|splits?|splitting|dispersing|disperses';
const STANDING = 'στασιμ(?:ο|ου|α) κυμα(?:τοσ|τα)?|standing waves?|stationary waves?';
const DEMAND = 'ζητηση(?:σ)?|demand', SUPPLY = 'προσφορα(?:σ)?|supply', BALANCE = '(?:ισορροπια(?:σ)?|equilibrium)(?: (?:τησ |στην |of the |in the )?(?:αγορα(?:σ)?|market))?';
const RISES = 'αυξηση(?:σ)?|αυξησε|αυξανεται|αυξανει|αυξηθηκε|αυξηθει|ανεβασε|μεγαλωσε|increases?|increased|rises?|rising|raise|higher|more', FALLS = 'μειωση(?:σ)?|μειωσε|μειωνεται|μειωνει|μειωθηκε|μειωθει|κατεβασε|μικρυνε|decreases?|decreased|falls?|falling|lower|less|drop';
const PLATES = '(?:επιπεδο(?:σ|υ)? )?πυκνωτ(?:ησ|η)|(?:επιπεδο(?:σ|υ)? )?πυκνωτησ|(?:(?:a )?parallel[- ]plate )?capacitor';
const HELIX = '(?:διπλη(?:σ)? )?ελικα(?:σ)?|(?:double )?helix', DNA = 'dna|ντι εν ει';

const WATER = '(?:κυκλ(?:οσ?|ου) (?:του )?(?:νερου|υδατοσ)|υδρολογικ(?:οσ?|ου) κυκλ(?:οσ?|ου)|(?:water|hydrologic(?:al)?) cycle|cycle of (?:the )?water)', CARBON = '(?:κυκλ(?:οσ?|ου) (?:του )?ανθρακα|carbon cycle|cycle of carbon)', NITROGEN = '(?:κυκλ(?:οσ?|ου) (?:του )?αζωτου|nitrogen cycle|cycle of nitrogen)';

const SYSTEM = '(?:συστημα(?:τοσ)?)', DIGESTIVE = `πεπτικ(?:ο|ου)(?: ${SYSTEM})?|πεπτικ(?:οσ|ο|ου) σωληνα(?:σ)?|(?:digestive|gastrointestinal) (?:system|tract)`;
const CIRCULATION = `(?:κυκλοφορικ(?:ο|ου)|καρδιαγγειακ(?:ο|ου))(?: ${SYSTEM})?|blood circulation|(?:(?:μεγαλη(?:σ)?|μικρη(?:σ)?|διπλη(?:σ)?)(?: και (?:την? |τησ )?(?:μεγαλη(?:σ)?|μικρη(?:σ)?))? )?κυκλοφορια(?:σ)? (?:του )?αιματοσ|(?:μεγαλη|μικρη) και (?:την? )?(?:μεγαλη|μικρη) κυκλοφορια|(?:ανθρωπινη(?:σ)?|την?|τησ) καρδια(?:σ)?|(?:human |the )heart|(?:double )?(?:blood )?circulation|(?:circulatory|cardiovascular) system`;
const RESPIRATORY = `αναπνευστικ(?:ο|ου)(?: ${SYSTEM})?|πνευμον(?:εσ|ων|ασ|ια)|respiratory (?:system|tract)|(?:human |the )?lungs`, NEURON = 'νευρων(?:ασ|α|εσ)|νευρικ(?:ο|ου) κυτταρ(?:ο|ου)|neurone?|nerve cell';
const PLANT = 'φυτικ(?:ο|ου) κυτταρ(?:ο|ου)|plant cell', ANIMAL = '(?:ζωικ(?:ο|ου)|ευκαρυωτικ(?:ο|ου)) κυτταρ(?:ο|ου)|(?:animal|eukaryotic) cell', VOLCANO = 'ηφαιστει(?:ο|ου)|volcano(?:es)?', CELL = 'κυτταρ(?:ο|ου)';
const NAMED = 'του|ανθρωπου|ανθρωπινο(?:υ)?|human|ανατομια|δομη|μερη|τμηματα|οργανα|οργανιδια|parts?|organs?|organelles?|structure|anatomy|ονοματα|ονομασιεσ|ονομασε|names?|label(?:led|s|led)?|διαγραμμα|diagram|τομη|cross|section|πωσ|how|λειτουργει|works?|λειτουργια|δουλευει|does|it|σωμα(?:τοσ)?|body|ολα|all|βασικα|main|κυρια';

const SLOPE = 'κεκλιμεν(?:ο|ου)(?: επιπεδ(?:ο|ου))?|πλαγι(?:ο|ου) επιπεδ(?:ο|ου)|inclined? planes?|inclines?|sloping planes?|ramps?|(?:on|down) an? slope';
const RUBS = 'τριβ(?:η|ησ|εσ)(?: ολισθησησ)?|(?:kinetic |sliding )?friction', SMOOTH = `λει(?:ο|ου|α)|smooth|frictionless|(?:χωρισ|διχωσ|καμια|without|no) (?:${RUBS})|αμελητεα (?:${RUBS})|negligible friction`, OFF = 'βγαλε|αφαιρεσε|σβησε|remove|take (?:out|away|off)|drop', ROUGH = `${RUBS}|τραχ(?:υ|ια|εοσ)|rough`;

const CHAIN = 'τροφικ(?:η|ησ|εσ) αλυσιδ(?:α|ασ|εσ)|food chains?', PYRAMID = '(?:τροφικη(?:σ)?|οικολογικη(?:σ)?|ενεργειακη(?:σ)?) πυραμιδα(?:σ)?|πυραμιδα(?:σ)? (?:τησ )?(?:ροησ )?ενεργειασ|(?:energy|ecological|trophic) pyramid|pyramid of energy';
const SUN = '(?:ηλι(?:οσ|ο|ου)|sun)', MOON = '(?:σεληνη(?:σ)?|φεγγαρι(?:ου)?|moon)', EARTH = '(?:γη(?:σ)?|earth)', PLANETS = '(?:πλανητ(?:εσ|ων|ουσ)|planets)';
const SOLAR = `ηλιακ(?:ο|ου) ${SYSTEM}|πλανητικ(?:ο|ου) ${SYSTEM}|solar system|${PLANETS}`, SEASONS = '(?:οι |τισ |των )?(?:4 |τεσσερισ )?εποχ(?:εσ|ων)(?: (?:του )?(?:χρονου|ετουσ))?|(?:the )?(?:4 |four )?seasons(?: of the year)?';
const PHASES = `φασ(?:εισ|εων)(?: (?:τησ |του |of the |of )?${MOON})?|phases(?: (?:of the |of )?${MOON})?|${MOON} phases`, ECLIPSE = '(?:εκλειψ(?:η|ησ|εισ)|eclipses?)', OF_SUN = `${SUN}|ηλιακ(?:η|ησ)|solar`, OF_MOON = `${MOON}|σεληνιακ(?:η|ησ)|lunar`;
const INSIDE = 'στρωμα(?:τα|των)?|στοιβαδεσ|εσωτερικο(?:υ)?|δομη(?:σ)?|τομη|φλοιο(?:σ|υ)?|μανδυα(?:σ)?|πυρηνα(?:σ)?|layers?|inside|interior|structure|crust|mantle|core|cross section', LAYERS = `(?:${INSIDE}) (?:τησ |of (?:the )?)?${EARTH}|${EARTH}(?:'?s)? (?:${INSIDE})`;

/** Words that belong to each picture and change nothing in it. */
const AROUND: Record<ModelKind, RegExp> = {
  eye: w('ανατομια|δομη|τομη|μερη|μερων|τμηματα|εσωτερικο|του|ανθρωπου|πωσ|βλεπει|βλεπουμε|εστιαζει|φωσ|ακτινεσ|εικονα|anatomy|structure|parts?|section|cross|inside|how|sees?|focus(?:es)?|labelled|labeled|person|εχει|ονομασε|ονομασια|name|αντικειμενο|object|μακρινο|distant|far|κοντινο|κοντα|near|ονοματα|names'),
  prism: w('πωσ|how|αναλυεται|περναει|περνα|μεσα|διαμεσου|γυαλινο|γυαλι|glass|through|passing|passes|going|εκτροπη|deviation|διαθλαση|refraction|το|δεσμη|ακτινα|ray|beam|into'),
  standing: w('χορδη(?:σ)?|string|σχοινι|rope|σταθερα|ακρα|ακλονητα|fixed|ends|both|τα|δυο|δεσμο(?:ι|υσ)|κοιλι(?:εσ|α|ασ)|nodes?|antinodes?|loops?|του|πανω|σωστα'),
  market: w('καμπυλ(?:η|εσ|ησ|ων)|curves?|διαγραμμα|graph|αγορα(?:σ)?|market|νομο(?:σ|υ)|law|μετατοπιση|shift|σημειο|point|τιμη(?:σ)?|ποσοτητα(?:σ)?|price|quantity|οταν|when|if|αν|αγαθο(?:υ)?|goods?|τι|γινεται|συμβαινει|αν|what|happens|καθωσ'),
  capacitor: w('οπλισμ(?:οι|ουσ|ων)|πλακ(?:εσ|ων)|plates?|ηλεκτρικο(?:υ)?|πεδιο(?:υ)?|ομογενεσ|ομογενουσ|electric|uniform|field|γραμμεσ|lines|δυναμικεσ|φορτια|φορτισμενο(?:σ|υ)?|charged|charges|between|αναμεσα|μεταξυ|πηγη|μπαταρια|συνδεδεμενο(?:σ|υ)?|battery|connected'),
  dna: w('μοριο(?:υ)?|molecule|δομη(?:σ)?|structure|(?:αζωτουχεσ |nitrogenous )?(?:βασ(?:εισ|εων)|bases?)|ονομασε|σημειωσε|γραψε|label(?:led|s)?|name|μερη|parts|names|ονοματα|ζευγη|pairs|αλυσιδ(?:εσ|ων)|κλωνουσ|strands?|συμπληρωματικ(?:εσ|ων)|complementary|μοντελο|model|watson|crick|δεσμ(?:ουσ|οι) υδρογονου|hydrogen bonds'),
  slope: w('σωμα(?:τοσ)?|κιβωτιο(?:υ)?|κουτι(?:ου)?|κυβο(?:σ|υ)?|block|box|body|crate|object|mass|μαζα(?:σ)?|δυναμ(?:εισ|εων|η)|forces?|διανυσματα|vectors?|βελη|arrows?|βαρ(?:οσ|ουσ)|βαρυτητα(?:σ)?|weight|gravity|καθετη(?:σ)?|αντιδραση(?:σ)?|δαπεδου|επιπεδο(?:υ)?|normal|reaction|ασκουνται|δεχεται|ενεργουν|acting|act|πανω|ολ(?:εσ|α|ων)|all|every|συνιστωσ(?:εσ|ων|α)|components?|αναλυ(?:σε|ση|σησ|μενο|μενη|μενεσ|εται|ε)|resolved|resolution|parallel|perpendicular|παραλληλη|ελευθερου|free|διαγραμμα|αξον(?:εσ|ων)|axes|γωνια(?:σ)?|κλιση(?:σ)?|angle|degrees?|γλιστρα(?:ει)?|ολισθαινει|κατεβαινει|slid(?:es|ing)|down|προσθεσε|add|ονοματα|ετικετεσ|label(?:led|s)?|names|τιμεσ|values|numbers|αριθμουσ|b|w|n|t|f|m|g|x|y|bx|by|wx|wy|φ|θ|μ|υ|β'),
  foodchain: w(`${NAMED}|οικοσυστημα(?:τοσ)?|ecosystem|φυση|nature|ενεργεια(?:σ)?|energy|ροη|flow|παραγωγ(?:ο|οσ|ουσ|οι)|producers?|καταναλωτ(?:εσ|ων)|consumers?|χερσαια|land|απλη|simple|βελη|arrows|ηλιο(?:σ)?|sun`),
  energypyramid: w(`${NAMED}|οικοσυστημα(?:τοσ)?|ecosystem|φυση|nature|ενεργεια(?:σ)?|energy|ροη|flow|παραγωγ(?:ουσ|οι|ων)|producers?|καταναλωτ(?:εσ|ων)|consumers?|τροφικ(?:α|ων)|trophic|στουσ|at|in|10%`),
  digestive: w(`${NAMED}|πεψη(?:σ)?|digestion`), circulation: w(`${NAMED}|καρδια(?:σ)?|heart|αιμα(?:τοσ)?|blood|κοιλοτητεσ|κολπ(?:ουσ|οι)|κοιλι(?:εσ|ων)|chambers?|atria|ventricles?|4|τεσσερισ|four|μεγαλη|μικρη|στο|στην|in|double|αγγεια|vessels`), respiratory: w(`${NAMED}|αναπνοη(?:σ)?|breathing|κυψελιδεσ|alveoli|βρογχ(?:ουσ|οι)|bronchi|διαφραγμα|diaphragm`),
  neuron: w(`${NAMED}|δενδριτεσ|dendrites|νευραξονα(?:σ)?|axon|μυελινη|myelin|νευρικη(?:σ)?|ωση(?:σ)?|impulse`), animalcell: w(NAMED), plantcell: w(NAMED), volcano: w(`${NAMED}|εκρηξη(?:σ)?|eruption|μαγμα|magma|λαβα|lava|κρατηρα(?:σ)?|crater|ενεργο(?:υ)?|active|εσωτερικο|inside|που|εκρηγνυται|erupts?|erupting`),
  solar: w(`${NAMED}|ηλιοσ|ηλιο|sun|γυρω|around|απο|τροχι(?:εσ|ων)|orbits?|σειρα|order|αποστασεισ|distances?|8|οκτω|οχτω|eight|μασ|our|πλανητεσ|πλανητων|planets`), seasons: w(`${NAMED}|γη(?:σ)?|earth|ηλιο(?:σ|υ)?|sun|γυρω|around|απο|αλλαζουν|change|γινονται|happen|δημιουργουνται|γιατι|why|εχουμε|we|have|do|αξονα(?:σ)?|axis|κλιση|tilt|τροχια|orbit|περιφορα|ηλιοστασια|ισημεριεσ|solstices|equinoxes`),
  moonphases: w(`${NAMED}|γη(?:σ)?|earth|γυρω|around|απο|ολεσ|8|οκτω|eight`), suneclipse: w(`${NAMED}|γινεται|happens|ολικη(?:σ)?|total|${SUN}|${MOON}|${EARTH}|σκια|παρασκια|umbra|penumbra|occurs`), mooneclipse: w(`${NAMED}|γινεται|happens|ολικη(?:σ)?|total|${SUN}|${MOON}|${EARTH}|σκια|παρασκια|umbra|penumbra|occurs`),
  earthlayers: w(`${NAMED}|${INSIDE}|στο|in|with|με|πλανητη|planet`),
  water: w('φυση|nature|διαγραμμα|βροχη|rain|σταδια|stages|steps|βηματα|ονοματα|names|label(?:led|s)?'), carbon: w('φυση|nature|διαγραμμα|διοξειδιο(?:υ)?|σταδια|stages|steps|ονοματα|names|label(?:led|s)?'), nitrogen: w('φυση|nature|διαγραμμα|εδαφοσ|soil|βακτηρια|bacteria|σταδια|stages|steps|ονοματα|names|label(?:led|s)?'),
};

/** What each measure is called when its number is said: «τάση 12 βολτ», «με 3 κοιλίες», «αντικείμενο στα 30 εκατοστά». */
const SAID: Record<ModelKind, Array<{ key: 'a' | 'b' | 'c'; re: RegExp; to?: (n: number, unit: string) => number }>> = {
  eye: [{ key: 'a', re: new RegExp(`(?:(?:(?:το |ενα )?αντικειμενο|αποσταση|(?:the |an )?object|distance)${LINK}(?: αποσταση)? )?${NUM} ?(εκατοστ(?:α|ων)|cm|centimet(?:er|re)s?|μετρ(?:α|ων|ο)|m|met(?:er|re)s?)(?: (?:μακρια|αποσταση|away))?`, 'u'), to: (n, u) => (/^(?:μετρ|m$|met)/.test(u) ? n * 100 : n) }],
  prism: [{ key: 'a', re: new RegExp(`(?:(?:γωνια(?: προσπτωσησ)?|angle(?: of incidence)?)${LINK} )${NUM}(?: ?(?:μοιρ(?:εσ|ων)|°|degrees?))?|${NUM} ?(?:μοιρ(?:εσ|ων)|°|degrees?)`, 'u') }],
  standing: [
    { key: 'a', re: new RegExp(`${NUM} (?:κοιλι(?:εσ|α|ων)|ατρακτουσ|antinodes?|loops?)|(?:αρμονικη|harmonic) ${NUM}`, 'u') },
    { key: 'a', re: new RegExp(`${NUM} (?:δεσμ(?:ουσ|οι|ων)|nodes?)`, 'u'), to: (n) => n - 1 },
    { key: 'b', re: new RegExp(`(?:(?:μηκοσ|μηκουσ|length)${LINK} )?${NUM} ?(?:μετρ(?:α|ων|ο)|m|met(?:er|re)s?)(?: (?:μηκοσ|long))?`, 'u') },
  ],
  market: [],
  capacitor: [
    { key: 'a', re: new RegExp(`(?:(?:(?:διαφορα δυναμικου|ταση(?:σ)?|voltage)${LINK} )?${NUM} ?(?:βολτ|v|volts?))|(?:ταση(?:σ)?|voltage)${LINK} ${NUM}`, 'u') },
    { key: 'b', re: new RegExp(`(?:(?:(?:αποσταση|distance|gap)(?: (?:των )?(?:οπλισμων|πλακων))?${LINK}|που απεχουν) )?${NUM} ?(χιλιοστ(?:α|ων)|mm|millimet(?:er|re)s?|εκατοστ(?:α|ων)|cm)(?! ?(?:τετραγωνικ|2|²|squared))(?: apart)?`, 'u'), to: (n, u) => (/^(?:εκατ|cm)/.test(u) ? n * 10 : n) },
    { key: 'c', re: new RegExp(`(?:(?:εμβαδο(?:ν|υ)?|επιφανεια(?:σ)?|area)(?: (?:των )?(?:οπλισμων|πλακων))?${LINK} )?${NUM} ?(?:(?:τετραγωνικα )?εκατοστα(?: τετραγωνικα)?|cm ?(?:2|²|squared))`, 'u') },
  ],
  dna: [{ key: 'a', re: new RegExp(`${NUM} (?:ζευγη|(?:base )?pairs)(?: (?:αζωτουχων )?βασεων)?`, 'u') }],
  slope: [
    { key: 'c', re: new RegExp(`(?:(?:συντελεστη(?:σ)? )?(?:${RUBS})|(?:συντελεστη(?:σ)?|coefficient(?: of (?:${RUBS}))?)|(?:${RUBS}) coefficient|μ|mu)(?:${LINK} | ?= ?)${NUM}(?! ?(?:n|νιουτον|newtons?|κιλ|kg|kilo|μοιρ|°|degree))`, 'u') },
    { key: 'a', re: new RegExp(`(?:(?:(?:γωνια(?:σ)?|κλιση(?:σ)?)(?: κλισησ)?|angle|incline|slope|φ|θ)(?:${LINK} | ?= ?))?${NUM}[ -]?(?:μοιρ(?:εσ|ων|α)|°|degrees?|deg)|(?:(?:γωνια(?:σ)?|κλιση(?:σ)?)(?: κλισησ)?|angle|φ|θ)(?:${LINK} | ?= ?)${NUM}`, 'u') },
    { key: 'b', re: new RegExp(`(?:(?:μαζα(?:σ)?|mass|m)(?:${LINK} | ?= ?))?${NUM} ?(?:κιλ(?:α|ων|ο|ου)|χιλιογραμμ(?:α|ων|ο)|kg|kilos?|kilograms?)`, 'u') },
    { key: 'b', re: new RegExp(`(?:βαρ(?:οσ|ουσ)|weight)(?:${LINK} | ?= ?)${NUM} ?(?:n|νιουτον|newtons?)`, 'u'), to: (n) => n / 10 },
  ],
  foodchain: [{ key: 'a', re: new RegExp(`${NUM} (?:οργανισμ(?:ουσ|οι|ων)|κρικ(?:ουσ|οι|ων)|επιπεδ(?:α|ων)|organisms?|links?|levels?)`, 'u') }],
  energypyramid: [
    { key: 'a', re: new RegExp(`${NUM} (?:(?:τροφικ(?:α|ων) )?επιπεδ(?:α|ων)|(?:trophic )?levels?)`, 'u') },
    // «20.000 kJ», "20,000 kJ": a mark between thousands, not a decimal.
    { key: 'b', re: new RegExp(`(?:(?:ενεργεια(?:σ)?|energy)${LINK} )?(\\d{1,3})[.,](\\d{3}) ?(?:kj|κιλοτζαουλ|κιλοτζουλ|kilojoules?)`, 'u'), to: (n, rest) => n * 1000 + Number(rest) },
    { key: 'b', re: new RegExp(`(?:(?:ενεργεια(?:σ)?|energy)${LINK} )?${NUM} ?(?:kj|κιλοτζαουλ|κιλοτζουλ|kilojoules?)`, 'u') },
  ],
  water: [], carbon: [], nitrogen: [], digestive: [], circulation: [], respiratory: [], neuron: [], animalcell: [], plantcell: [], volcano: [], solar: [], seasons: [], moonphases: [], suneclipse: [], mooneclipse: [], earthlayers: [],
};

const which = (t: string): ModelKind | null => {
  if (has(t, SLOPE)) return 'slope';
  if (has(t, PYRAMID)) return 'energypyramid';
  if (has(t, CHAIN)) return 'foodchain';
  if (has(t, WATER)) return 'water';
  if (has(t, CARBON)) return 'carbon';
  if (has(t, NITROGEN)) return 'nitrogen';
  if (has(t, DIGESTIVE)) return 'digestive';
  if (has(t, NEURON)) return 'neuron';
  if (has(t, CIRCULATION)) return 'circulation';
  if (has(t, RESPIRATORY)) return 'respiratory';
  // Two cells side by side are another picture.
  if (has(t, PLANT) || has(t, ANIMAL)) return has(t, PLANT) && has(t, ANIMAL) ? null : has(t, PLANT) ? 'plantcell' : 'animalcell';
  // «Το κύτταρο» with nothing else said is the animal one of the book; «κύτταρο μπαταρίας» has a word left over.
  if (has(t, CELL)) return 'animalcell';
  if (has(t, VOLCANO)) return 'volcano';
  // «Έκλειψη Ηλίου» or of the Moon: which one has to be said.
  if (has(t, ECLIPSE)) { const e = new RegExp(`(?:${OF_SUN}) ${ECLIPSE}|${ECLIPSE} (?:του |of the )?(?:${SUN})`, 'u'), m = new RegExp(`(?:${OF_MOON}) ${ECLIPSE}|${ECLIPSE} (?:τησ |του |of the )?(?:${MOON})`, 'u'); return e.test(t) === m.test(t) ? null : e.test(t) ? 'suneclipse' : 'mooneclipse'; }
  if (has(t, PHASES) && has(t, MOON)) return 'moonphases';
  if (has(t, LAYERS)) return 'earthlayers';
  if (has(t, SEASONS) && !has(t, 'μουσικη|vivaldi|βιβαλντι')) return 'seasons';
  if (has(t, SOLAR)) return 'solar';
  if (has(t, STANDING)) return 'standing';
  if (has(t, DNA) && !has(t, 'rna|αντιγραφη|μεταγραφη|replication|transcription')) return 'dna';
  if (has(t, 'διπλη(?:σ)? ελικα(?:σ)?|double helix')) return 'dna';
  if (has(t, PRISM) && (has(t, SPECTRUM) || has(t, SPLITS))) return 'prism';
  if (has(t, SPLITS) && has(t, '(?:λευκο(?:υ)? φω(?:σ|τοσ)|white light)')) return 'prism';
  if (has(t, PLATES)) return 'capacitor';
  if (has(t, DEMAND) && has(t, SUPPLY)) return 'market';
  if ((has(t, DEMAND) || has(t, SUPPLY)) && (has(t, RISES) || has(t, FALLS) || has(t, BALANCE))) return 'market';
  if (has(t, `(?:ισορροπια(?:σ)?|equilibrium)(?: (?:τησ|στην|of the|in the))? (?:αγορα(?:σ)?|market)|market equilibrium`)) return 'market';
  return has(t, EYE) || has(t, SHORT) || has(t, LONG) ? 'eye' : null;
};
const NAMES: Record<ModelKind, string> = { eye: EYE, prism: `${PRISM}|${SPECTRUM}|${SPLITS}`, standing: STANDING, market: `${DEMAND}|${SUPPLY}|${BALANCE}|market equilibrium`, capacitor: PLATES, dna: `${HELIX}|${DNA}`, slope: SLOPE, foodchain: CHAIN, energypyramid: PYRAMID, water: WATER, carbon: CARBON, nitrogen: NITROGEN, digestive: DIGESTIVE, circulation: CIRCULATION, respiratory: RESPIRATORY, neuron: NEURON, animalcell: `${ANIMAL}|${CELL}`, plantcell: PLANT, volcano: VOLCANO, solar: SOLAR, seasons: SEASONS, moonphases: PHASES, suneclipse: `${ECLIPSE}|${OF_SUN}`, mooneclipse: `${ECLIPSE}|${OF_MOON}`, earthlayers: LAYERS };

/** The numbers and states said about a picture, on top of what it has; null when a word of it is not understood. */
function told(s: ModelSpec, t: string, ...known: RegExp[]): ModelSpec | null {
  const next: ModelSpec = { ...s };
  for (const said of SAID[s.kind]) {
    // Whole words: the «τάση» of «απόσταση» is no voltage.
    const m = new RegExp(`(?<![\\p{L}\\d.])(?:${said.re.source})(?![\\p{L}\\d])`, 'u').exec(t);
    if (!m) continue;
    const n = Number(m[1] ?? m[2]), v = said.to ? said.to(n, m[2] ?? '') : n, knob = KNOBS[s.kind].of.find((k) => k.key === said.key)!;
    // The nearest it can show is another drawing than the one that was asked for.
    if (v < knob.least - 1e-9 || (v > knob.most + 1e-9 && !(s.kind === 'eye'))) return null;
    next[said.key] = Math.min(v, knob.most);
    t = t.replace(m[0], ' ');
  }
  if (s.kind === 'eye') {
    if (has(t, LONG)) { next.b = 16; t = t.replace(w(LONG), ' '); } else if (has(t, SHORT)) { next.b = 18; t = t.replace(w(SHORT), ' '); } else if (has(t, SOUND)) { next.b = 17; t = t.replace(w(SOUND), ' '); }
    if (has(t, 'κοντινο|near') && next.a === s.a) next.a = 25;
    if (has(t, 'μακρινο|distant|far') && next.a === s.a) next.a = KNOBS.eye.of[0].most;
  }
  // «Οι 4 εποχές», «οι 8 φάσεις», "the 8 planets": what the picture has anyway.
  if (s.kind === 'seasons') t = t.replace(w('4'), ' '); else if (s.kind === 'solar' || s.kind === 'moonphases') t = t.replace(w('8'), ' ');
  if (s.kind === 'slope') {
    const off = has(t, OFF) && has(t, RUBS);
    if (off || has(t, SMOOTH)) next.c = 0;
    else if (has(t, ROUGH) && !next.c) next.c = 0.2;
    // Taking away anything but the friction is not for here.
    if (!off && has(t, OFF)) return null;
    t = t.replace(w(SMOOTH), ' ').replace(w(ROUGH), ' ').replace(w(OFF), ' ');
  }
  if (s.kind === 'market') {
    // «όταν αυξάνεται η ζήτηση και μειώνεται η προσφορά»: each change goes with the nearest of the two.
    const things = [...t.matchAll(w(`${DEMAND}|${SUPPLY}`))], ways = [...t.matchAll(w(`${RISES}|${FALLS}`))];
    for (const way of ways) {
      if (!things.length) return null;
      // As many changes as things: in the order they were said.
      const thing = things.length === ways.length ? things[ways.indexOf(way)] : things.reduce((a, b) => (Math.abs(b.index - way.index) < Math.abs(a.index - way.index) ? b : a)), up = has(way[0], RISES), key = has(thing[0], DEMAND) ? 'a' : 'b';
      next[key] = s[key]! + (up ? 20 : -20);
    }
    if (ways.length > 1 && next.a === s.a) return null;
    if (ways.length > 1 && next.b === s.b) return null;
    t = t.replace(w(`${RISES}|${FALLS}`), ' ');
  }
  if (/\d/.test(t) || leaves(t.replace(w(NAMES[s.kind]), ' '), AROUND[s.kind], ...known).length) return null;
  return sanitizeModel({ ...next }, s.title);
}

export function modelFrom(t: string): ModelSpec | null {
  const kind = which(t);
  return kind && told(sanitizeModel({ kind })!, t);
}

const ASKS = w('κανε(?:ισ)?|αλλαξε(?:ισ)?|μετατρεψε(?:ισ)?|δειξε|βαλε|φερε|μετακινησε|θελω|τωρα|μπορεισ|αυτο|make|change|turn|show|put|set|move|it|this|now|into|be|αντι|instead|γινει|get|let');
/** «βάλε το αντικείμενο στα 30 εκατοστά», «κάνε το μυωπικό», «κάνε 5 κοιλίες», «αύξησε τη ζήτηση», «κάνε την τάση 40». */
export function changedModel(previous: ModelSpec, said: string): ModelSpec | null {
  const t = clean(said), kind = which(t);
  if (kind && kind !== previous.kind) return null;
  const next = told(previous, t, ASKS);
  return next && JSON.stringify(next) !== JSON.stringify(sanitizeModel({ ...previous }, previous.title)) ? next : null;
}

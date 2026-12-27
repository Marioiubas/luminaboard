import type { Belief } from './believed';
import { givens, level, numeral } from './formula';
import { near as number, type Sheet } from './common';
import { times } from './believedMore';
import type { Say } from './lines';

/**
 * Habits a teacher meets in every class, a third list next to believed.ts and believedMore.ts: the half that is left
 * out (the turning of a wheel, the pressure of the air, the resistance of the rod), the angle measured from the wrong
 * line, and the sentences that turn a right number into a wrong conclusion.
 */
const NOT = /(?<!\p{L})(?:δεν|οχι|ουτε|χωρις|ιδι\p{L}*|αμεταβλητ\p{L}*|σταθερ\p{L}*)(?!\p{L})/u;
const UP = String.raw`(?:αυξαν|αυξηθ|αυξησ|μεγαλων|μεγαλωσ|ανεβαιν)\p{L}*`, DOWN = String.raw`(?:μειων|μειωσ|ελαττων|μικραιν|πεφτ|κατεβαιν)\p{L}*`, r = (s: string) => new RegExp(s, 'u');
const X = String.raw`(?=$|[=;,:\s⇒→⇔]|\()`, F = String.raw`(?:^|(?<=[;,:\s⇒→⇔]))`;

export const CLASSROOM: ReadonlyArray<Belief> = [
  // Motion and forces.
  { when: /κινειται|κινουμεν|κινουνταν/, not: /ακινητ|αρχικα\s+ηρεμ|ισορροπει/, said: /(?:συνισταμενη|(?<!\p{L})σf|δυναμεις\s+(?:ειναι\s+)?(?:ισες|αντιθετες)|εξουδετερωνονται)[^.;]*?(?:σταματ|ακινητοποι|μενει\s+ακινητ|ειναι\s+ακινητ|ηρεμει)/u, unless: /(?<!\p{L})δεν(?!\p{L})|σταθερη\s+ταχυτητα|ομαλ/u, el: 'Όταν ΣF = 0, το σώμα **κρατά την ταχύτητά του**. Ένα σώμα που κινείται συνεχίζει ευθύγραμμα και ομαλά, δεν σταματά (πρώτος νόμος του Νεύτωνα).', en: 'When ΣF = 0 the body **keeps its velocity**. A moving body goes on in a straight line at the same speed, it does not stop (Newton’s first law).' },
  { when: /συγκρου|τραβ|σπρωχν|ελκ|χτυπ|δραση|αλληλεπιδρ/, said: /ασκει\s+(?:[^.;,]{0,25}\s)?(?:\S*πλασια|μεγαλυτερη|μικροτερη|πιο\s+μεγαλη)\s+δυναμη|δεχεται\s+(?:\S*πλασια|μεγαλυτερη|μικροτερη)\s+δυναμη/, not: /δορυφορ\p{L}*\s+(?:α|1)|αποσταση|τριβη|φορτι/u, unless: /(?<!\p{L})δεν(?!\p{L})|οχι|ισ[ηα]\s/u, el: 'Δράση και αντίδραση έχουν **ίσα** μέτρα, όποια μάζα και αν έχουν τα σώματα. Διαφέρουν οι επιταχύνσεις: $α=\\frac{F}{m}$.', en: 'Action and reaction are **equal** in size, whatever the masses. The accelerations differ: $a=\\frac{F}{m}$.' },
  { when: /γωνια[^.;]{0,30}(?:με|προς|πανω\s+απο)\s+τ\p{L}+\s+(?:θετικο\s+)?(?:οριζοντι|(?:ημι)?αξονα\s*(?:των\s+)?x|εδαφος|x)/u, not: /κατακορυφ\p{L}*\s+γωνια|κεκλιμ/u, wrote: r(String.raw`${F}(?:[FvBE]\d?_?x|v0x|[FvBE]_?x\d?)=(?:[FvBE]\d?|v0)\*?sin|${F}(?:[FvBE]\d?_?y|v0y|[FvBE]_?y\d?)=(?:[FvBE]\d?|v0)\*?cos`), el: 'Η γωνία είναι με τον **οριζόντιο** άξονα: $F_x=F\\,συνφ$ και $F_y=F\\,ημφ$.', en: 'The angle is with the **horizontal** axis: $F_x=F\\cosφ$ and $F_y=F\\sinφ$.' },
  { when: /γωνια[^.;]{0,30}(?:με|προς)\s+τ\p{L}+\s+κατακορυφ/u, not: /οριζοντι|κεκλιμ|νημα|εκκρεμ/, wrote: r(String.raw`${F}[FvB]\d?_?x=[FvB]\d?\*?cos|${F}[FvB]\d?_?y=[FvB]\d?\*?sin`), el: 'Η γωνία είναι με την **κατακόρυφο**: $F_y=F\\,συνφ$ και $F_x=F\\,ημφ$.', en: 'The angle is with the **vertical**: $F_y=F\\cosφ$ and $F_x=F\\sinφ$.' },
  { when: /πλαστικ|κολλ|συσσωματ|σφηνων/, not: /υψος|ελατηρι|εκκρεμ|νημα|επειτα|μετα\s+την\s+κρουση/, wrote: /\(1\/2\)\*?(?:m1?|[\d.]+)\*?(?:v1?|[\d.]+)\^2=\(1\/2\)\*?(?:\(?m1?\+(?:m2|M)\)?|\(?M\+m\)?|\(?[\d.+]+\)?)\*?[Vv]\p{L}*'?\^2/u, el: 'Στην πλαστική κρούση διατηρείται η **ορμή**, όχι η κινητική ενέργεια: $m_1υ_1=(m_1+m_2)V$.', en: 'In a perfectly inelastic collision **momentum** is kept, not kinetic energy: $m_1υ_1=(m_1+m_2)V$.' },
  { when: /πλαστικ|κολλ|συσσωματ|σφηνων/, not: /υψος|ελατηρι|εκκρεμ|νημα|επειτα/, said: /(?<!μηχανικη\s)ενεργεια\s+(?:του\s+συστηματος\s+)?(?:διατηρειται|μενει\s+(?:ιδια|σταθερη))/, unless: /(?<!\p{L})δεν(?!\p{L})|οχι|ορμη|ολικη|μετα/u, el: 'Στην πλαστική κρούση διατηρείται η **ορμή**. Ένα μέρος της κινητικής ενέργειας γίνεται πάντα θερμότητα.', en: 'In a perfectly inelastic collision **momentum** is kept. Part of the kinetic energy always becomes heat.' },
  { when: /ηρεμια|αρχικη\s+ταχυτητα\s+μηδεν|ξεκιν/, wrote: /(?:^|[;,:\s⇒→⇔])(?:s|x|Δx|S)_?\d?=a_?\d?\*?t_?\d?\^2(?!\/2|\*0\.5|\*\(1\/2\))/u, not: /φρεν|κυκλικ/, el: 'Στην ομαλά επιταχυνόμενη κίνηση από την ηρεμία $x=\\frac12αt^2$: λείπει το ½.', en: 'From rest with constant acceleration $x=\\frac12at^2$: the ½ is missing.' },
  // Rigid bodies.
  { when: /ραβδ[^.;]*(?:αξονα|αρθρ)[^.;]*(?:ακρ[οη]|αρθρ)|(?:ακρ[οη])[^.;]*(?:αρθρ|αξονα)[^.;]*ραβδ/u, not: /(?:μεσο|κεντρο)\s+(?:της|του)|κεντρο\s+μαζας\s+της(?!\s*\(?i)/, wrote: /(?:^|[;,:\s⇒→⇔])I\p{L}{0,3}=(?:\(1\/12\)\*?[Mm]\*?[LlℓdR]\^2|[Mm]\*?[Llℓ]\^2\/12)(?!\*?\+)(?![^;]*\+)/u, unless: /cm|κμ|κεντρο|steiner/, el: 'Το $\\frac1{12}ML^2$ είναι ως προς τον άξονα στο **μέσο** της ράβδου. Στο άκρο: $I=I_{cm}+M\\left(\\frac L2\\right)^2=\\frac13ML^2$.', en: '$\\frac1{12}ML^2$ is about the axis through the **middle** of the rod. About its end: $I=I_{cm}+M\\left(\\frac L2\\right)^2=\\frac13ML^2$.' },
  // Waves.
  { when: /συμβολ|πηγ|ηχει|μεγαφων|κυματ/, said: /(?:περιττο\s+(?:ακεραιο\s+)?πολλαπλασιο|ημιακεραιο\s+πολλαπλασιο|3λ\/2|5λ\/2|\(2[νκnk]\+1\)\s*λ\/2)[^.;]*?(?:ενισχυ|μεγιστο\s+πλατος|πλατος\s+2α)/u, unless: /(?<!\p{L})δεν(?!\p{L})|οχι|ελατηρι|αποσβεσ|αντι\s/u, el: 'Διαφορά δρόμων ίση με **περιττό** πολλαπλάσιο του $\\frac λ2$ δίνει **απόσβεση**. Ενίσχυση έχουμε για $Δr=Νλ$.', en: 'A path difference of an **odd** number of $\\frac λ2$ gives **cancellation**. Reinforcement needs $Δr=Nλ$.' },
  { when: /συμβολ|πηγ|ηχει|μεγαφων/, not: /αντιθεση\s+φασης/, said: /(?<!ημι)(?<!περιττο\s)ακεραιο\s+πολλαπλασιο\s+του\s+(?:μηκους\s+κυματος|λ(?!\s*\/))[^.;]*?(?:αποσβεσ|ακυρω|μενει\s+ακινητ)/u, unless: /(?<!\p{L})δεν(?!\p{L})|οχι|ενισχυ/u, el: 'Διαφορά δρόμων ίση με **ακέραιο** πολλαπλάσιο του λ δίνει **ενίσχυση**. Απόσβεση έχουμε για $Δr=(2Ν+1)\\frac λ2$.', en: 'A path difference of a **whole** number of λ gives **reinforcement**. Cancellation needs $Δr=(2N+1)\\frac λ2$.' },
  { when: /αλγεβρικ|προσημ|x\s*=\s*\+/, wrote: /(?:^|[;,:\s⇒→⇔])a=ω\^2\*?x(?=$|[=;,\s])/u, not: /μετρο|κυμα/, el: 'Στην ΑΑΤ η επιτάχυνση έχει **αντίθετο** πρόσημο από την απομάκρυνση: $α=-ω^2x$ και $ΣF=-Dx$.', en: 'In SHM the acceleration has the **opposite** sign of the displacement: $a=-ω^2x$ and $ΣF=-Dx$.' },
  { when: /διαθλα|διαθλαση|δεικτη/, wrote: /(?:n1|n_?α|nα)\*?sin\(?θ?_?(?:2|δ|b|β)\)?=(?:n2|n_?β|nβ)\*?sin\(?θ?_?(?:1|π|a|α)\)?/u, el: 'Νόμος του Snell: κάθε δείκτης διάθλασης πάει με τη γωνία του **δικού του** μέσου, $n_1ημθ_1=n_2ημθ_2$.', en: 'Snell’s law: each index goes with the angle in its **own** medium, $n_1\\sinθ_1=n_2\\sinθ_2$.' },
  // Electricity, magnetism.
  { when: /δυναμικο/, not: /ενταση\s+τ/, wrote: /(?:^|[;,:\s⇒→⇔])V[\dA-ZΓΔ]?=k\*?\|q\p{L}?\d?\|/u, el: 'Στο δυναμικό το φορτίο μπαίνει **με το πρόσημό του**: $V=k\\frac{q}{r}$, αρνητικό για αρνητικό φορτίο.', en: 'In the potential the charge goes in **with its sign**: $V=k\\frac{q}{r}$, negative for a negative charge.' },
  { when: /ευθυγραμμ/, not: /κυκλικ|δακτυλι|πλαισι|σπειρ/, wrote: /B\d?\p{L}?'?=μ0?\*?I\d?\/\(?2\*?[rdaxRα](?![\p{L}*]*π)/u, el: 'Το $\\frac{μ_0I}{2r}$ είναι για το κέντρο **κυκλικού** αγωγού. Για ευθύγραμμο: $B=\\frac{μ_0I}{2πr}$.', en: '$\\frac{μ_0I}{2r}$ is for the centre of a **loop**. For a straight wire: $B=\\frac{μ_0I}{2πr}$.' },
  { when: /κυκλικ\p{L}*\s+(?:\p{L}+\s+)?(?:αγωγ|βροχ|πλαισι)|δακτυλι/u, not: /ευθυγραμμ|τροχια/, wrote: /B\d?\p{L}?'?=μ0?\*?I\d?\/\(?2\*?π\*?[rRα]/u, el: 'Στο κέντρο **κυκλικού** αγωγού $B=\\frac{μ_0I}{2r}$, χωρίς π. Το π είναι στον ευθύγραμμο.', en: 'At the centre of a **loop** $B=\\frac{μ_0I}{2r}$, without π. The π belongs to the straight wire.' },
  { when: /επιπεδο[^.;]{0,30}γωνια[^.;]{0,40}(?:δυναμικ|γραμμ|πεδι|(?<!\p{L})b)|γωνια[^.;]{0,30}(?:με|και)\s+το\s+επιπεδο/u, not: /καθετη?\s+στο\s+επιπεδο|καθετο\s+(?:διανυσμα|στην\s+επιφανεια)/, wrote: /Φ\p{L}*\d?=B\d?\*?[ASΑ]\*?cos\(?(?:30|45|60|φ|θ)/u, unless: /90|60°?\s*,|συμπληρωμ|καθετ/, el: 'Στο $Φ=BA\\,συνα$ η γωνία είναι ανάμεσα στο πεδίο και την **κάθετη** στο επίπεδο. Αν δίνεται η γωνία με το επίπεδο, παίρνουμε τη συμπληρωματική της (ή το ημίτονο).', en: 'In $Φ=BA\\cosα$ the angle is between the field and the **normal** to the plane. When the angle with the plane is given, take its complement (or the sine).' },
  { when: /μαγνητικ/, not: /επαγωγ|ηλεκτρικ|αγωγ|ραβδ|πλαισι|κυκλοτρ|επιλογ|διπλασι|μεταβαλλ/, said: r(String.raw`(?:ταχυτητ|κινητικη)\p{L}*[^.;]{0,30}?(?:${UP}|${DOWN})|(?:${UP}|${DOWN})\s+(?:και\s+)?η\s+(?:ταχυτητα|κινητικη)`), unless: /(?<!\p{L})δεν(?!\p{L})|οχι|ακτιν|ουτε|κατευθυνση/u, el: 'Η δύναμη Lorentz είναι κάθετη στην ταχύτητα: δεν παράγει έργο. Το **μέτρο** της ταχύτητας και η κινητική ενέργεια μένουν σταθερά.', en: 'The magnetic force is at right angles to the velocity: it does no work. The **size** of the velocity and the kinetic energy stay the same.' },
  { when: /(?:αγωγ|ραβδ)[^.;]*(?:αντιστασ\p{L}*\s+r\s*=|εσωτερικη|αντιστασης?\s+[rR]_?(?:κλ|1)?\s*=)[^;]*(?:αντιστασ\p{L}*|αντιστατη\p{L}*)\s+r/u, wrote: /(?:^|[;,:\s⇒→⇔])I\p{L}*=E\p{L}*\/R(?=$|[=;,\s])/u, el: 'Ο αγωγός που κινείται έχει και αυτός αντίσταση: $I=\\frac{E}{R+r}$.', en: 'The moving rod has a resistance too: $I=\\frac{E}{R+r}$.' },
  // Gases and heat.
  { when: /αδιαβατ/, not: /ισοθερμ|κυκλ/, said: /θερμοκρασια[^.;]*(?:σταθερη|ιδια|δεν\s+(?:αλλαζ|μεταβαλλ))|(?<!\p{L})δ[τt]\s*=\s*0|(?<!\p{L})δu\s*=\s*0/u, unless: /αν\s|οχι|ισοθερμ/, el: 'Αδιαβατική σημαίνει **Q = 0**, όχι σταθερή θερμοκρασία. Στην εκτόνωση $ΔU=-W<0$ και το αέριο ψύχεται. Στη συμπίεση θερμαίνεται.', en: 'Adiabatic means **Q = 0**, not constant temperature. In an expansion $ΔU=-W<0$ and the gas cools. In a compression it warms.' },
  { when: /ισοθερμ/, not: /αδιαβατ|κυκλ/, said: /(?:θερμοκρασια[^.;]*(?:σταθερη|δεν\s+(?:αλλαζ|μεταβαλλ))|ισοθερμη)[^.;]*?(?:αρα|οποτε|δηλαδη)[^.;]*?(?:q\s*=\s*0|δεν\s+(?:ανταλλασσ|απορροφ|παιρνει|δινει)[^.;]*θερμοτητα)/, el: 'Στην ισόθερμη είναι **ΔU = 0**, όχι Q = 0: $Q=W$. Το αέριο ανταλλάσσει θερμότητα.', en: 'At constant temperature **ΔU = 0**, not Q = 0: $Q=W$. The gas does exchange heat.' },
  { when: /ισοχωρ|σταθερο\p{L}*\s+ογκο|ανενδοτ/u, not: /ισοβαρ|κυκλ/, said: /(?:αρα|οποτε)[^.;]*(?:q\s*=\s*w(?!\p{L})|δu\s*=\s*0)/u, el: 'Στην ισόχωρη είναι **W = 0**, άρα $Q=ΔU$.', en: 'At constant volume **W = 0**, so $Q=ΔU$.' },
  // Chemistry.
  { said: /(?:που\s+)?οξειδων(?:εται|ονται)\s*,?\s*(?:και\s+|αρα\s+|οποτε\s+)?(?:ειναι|δρα\s+ως|αποτελει|=|→)\s*(?:το\s+|ο\s+|η\s+|ως\s+)?οξειδωτικ|(?:που\s+)?αναγ(?:εται|ονται)\s*,?\s*(?:και\s+|αρα\s+|οποτε\s+)?(?:ειναι|δρα\s+ως|αποτελει|=|→)\s*(?:το\s+|ο\s+|η\s+|ως\s+)?αναγωγικ/, unless: /(?<!\p{L})δεν(?!\p{L})|οχι/u, el: 'Αυτό που **οξειδώνεται** δίνει ηλεκτρόνια, άρα είναι το **αναγωγικό**. Αυτό που ανάγεται είναι το οξειδωτικό.', en: 'What is **oxidised** gives electrons, so it is the **reducing** agent. What is reduced is the oxidising agent.' },
  { when: /ch3cooh|hcooh|(?<!\p{L})nh3|ασθεν|(?<!\p{L})hf(?!\p{L})/u, said: /(?:ισοδυναμ\p{L}*|ι\.?\s?σ\.?|εξουδετερω\p{L}*|πληρ\p{L}*)[^;]{0,60}?ph\s*(?:ειναι|=|θα\s+ειναι|γινεται)\s*(?:το\s+|ισο\s+με\s+)?7(?![.,]?\d)/u, unless: /(?<!\p{L})δεν(?!\p{L})|οχι|>|<|ισχυρ/u, el: 'Στο ισοδύναμο σημείο ασθενούς οξέος με ισχυρή βάση μένει το άλας, που είναι **βασικό** (pH > 7). Για ασθενή βάση με ισχυρό οξύ είναι όξινο (pH < 7). Το 7 ισχύει μόνο για ισχυρό με ισχυρό.', en: 'At the equivalence point of a weak acid with a strong base the salt is left, and it is **basic** (pH > 7). For a weak base with a strong acid it is acidic (pH < 7). It is 7 only for strong with strong.' },
  { when: /ακτιν|περιοδικ|μεγεθ|ιοντισμ|διαταχθ|καταταξ/, said: r(String.raw`(?:δεξια|κατα\s+μηκος\s+(?:της|μιας)\s+περιοδου)[^.]*?ακτινα\s+${UP}|(?:κατω|στην\s+ομαδα|στην\s+ιδια\s+ομαδα)[^.]*?ακτινα\s+${DOWN}`), unless: /αριστερ|δεν|οχι|προς\s+τα\s+πανω/, el: 'Σε μια περίοδο, προς τα **δεξιά** αυξάνεται το φορτίο του πυρήνα και η ακτίνα **μικραίνει**. Σε μια ομάδα, προς τα κάτω μεγαλώνει.', en: 'Along a period, to the **right** the nuclear charge grows and the radius gets **smaller**. Down a group it grows.' },
  { when: /ιοντισμ|ηλεκτραρνητ|περιοδικ/, said: r(String.raw`(?:δεξια|κατα\s+μηκος\s+(?:της|μιας)\s+περιοδου)[^.]*?(?:ιοντισμου|ηλεκτραρνητικοτητα)\s+${DOWN}|(?:κατω|στην\s+ομαδα)[^.]*?(?:ιοντισμου|ηλεκτραρνητικοτητα)\s+${UP}`), unless: /αριστερ|δεν|οχι|προς\s+τα\s+πανω/, el: 'Η ενέργεια ιοντισμού και η ηλεκτραρνητικότητα **αυξάνονται** προς τα δεξιά στην περίοδο και **μειώνονται** προς τα κάτω στην ομάδα.', en: 'Ionisation energy and electronegativity **grow** to the right along a period and **fall** down a group.' },
  { when: /hcl|hbr|h2o|(?<!\p{L})hi(?!\p{L})|προσθηκ|markovnikov/u, said: /(?<!\p{L})(?:h|υδρογονο)\s+(?:πηγαινει|παει|μπαινει|προστιθεται|συνδεεται)\s+(?:στον|στο)\s+(?:ανθρακα|c)[^.;]{0,20}\s(?:με|που\s+εχει)\s+τα\s+(?:λιγοτερα|λιγοστα)\s+υδρογονα|(?:αλογονο|(?<!\p{L})cl|(?<!\p{L})br|(?<!\p{L})oh)\s+(?:πηγαινει|παει|μπαινει|προστιθεται|συνδεεται)\s+(?:στον|στο)\s+(?:ανθρακα|c)[^.;]{0,20}\s(?:με|που\s+εχει)\s+τα\s+περισσοτερα\s+υδρογονα/u, unless: /(?<!\p{L})δεν(?!\p{L})|οχι|αντι/u, el: 'Κανόνας Markovnikov: το H πηγαίνει στον άνθρακα του διπλού δεσμού με τα **περισσότερα** υδρογόνα.', en: 'Markovnikov’s rule: H goes to the carbon of the double bond that has **more** hydrogens.' },
  { when: /καταλυτ/, not: /θερμοκρασι|πιεση|ογκο|προσθετουμε\s+(?:επιπλεον\s+)?\d|αυξησ|συγκεντρωσ/, said: r(String.raw`μετατοπιζεται|αποδοση[^.;]*${UP}|${UP}[^.;]*αποδοση|περισσοτερ\p{L}*\s+(?:προϊον|προιον|\p{L}{0,3}\d)|(?<!\p{L})kc[^.;]*${UP}|${UP}[^.;]*(?<!\p{L})kc`), unless: r(String.raw`${NOT.source}|πιο\s+γρηγορα\s+η\s+ισορροπια`), el: 'Ο καταλύτης επιταχύνει **εξίσου** και τις δύο φορές: η ισορροπία έρχεται πιο γρήγορα, αλλά η θέση της, η απόδοση και η $K_c$ δεν αλλάζουν.', en: 'A catalyst speeds up **both** directions equally: equilibrium comes sooner, but its position, the yield and $K_c$ do not change.' },
  { when: /δhf|σχηματισμου/, not: /δεσμ/, wrote: /ΔH\p{L}*=\(?(?:Σ\p{L}*)?\(?(?:ΔHf?|H)?\(?αντιδρ[^-]*\)?-\(?(?:Σ\p{L}*)?\(?(?:ΔHf?|H)?\(?προ[ιϊ]/u, el: 'Από ενθαλπίες σχηματισμού: $ΔH=ΣΔH_f(\\text{προϊόντων})-ΣΔH_f(\\text{αντιδρώντων})$.', en: 'From enthalpies of formation: $ΔH=ΣΔH_f(\\text{products})-ΣΔH_f(\\text{reactants})$.' },
  { when: /δεσμ/, not: /δhf|σχηματισμου/, wrote: /ΔH\p{L}*=\(?(?:Σ\p{L}*)?\(?(?:E\p{L}*)?\(?προ[ιϊ][^-]*\)?-\(?(?:Σ\p{L}*)?\(?(?:E\p{L}*)?\(?αντιδρ/u, el: 'Από ενέργειες δεσμών: ενέργεια δεσμών που **σπάνε** (αντιδρώντα) μείον εκείνων που **σχηματίζονται** (προϊόντα).', en: 'From bond energies: bonds **broken** (reactants) minus bonds **made** (products).' },
];

const ROOT: Record<string, number> = { μεθ: 1, αιθ: 2, προπ: 3, βουτ: 4, πεντ: 5, εξ: 6, επτ: 7, οκτ: 8 };
/** 5-μεθυλοεπτάνιο, 3-βουτένιο: the chain was numbered from the wrong end. */
function named(p: string): Say | null {
  for (const m of p.matchAll(/(?<![\d,-])(\d)-(?:(?:μεθυλο|αιθυλο|χλωρο|βρωμο|ιωδο)-?)?(μεθ|αιθ|προπ|βουτ|πεντ|εξ|επτ|οκτ)(ανιο|ενιο|ινιο|ανολη|ανονη)(?!\p{L})/gu)) {
    const k = Number(m[1]), n = ROOT[m[2]], group = /υλο|ωρο|ωμο|ωδο/.test(m[0]), plain = m[3] === 'ανιο';
    // With a group the number is of the group, and only in an alkane does it decide.
    if (group && !plain || !group && plain) continue;
    const best = m[3] === 'ενιο' || m[3] === 'ινιο' ? n - k : n + 1 - k;
    if (best >= 1 && k > best) return [`Αριθμούμε την αλυσίδα από το άκρο που δίνει τον **μικρότερο** αριθμό: ${best}, όχι ${k}.`, `The chain is numbered from the end that gives the **smaller** number: ${best}, not ${k}.`];
  }
  return null;
}

/** [exercise, cause, letters of the effect, power]: E' = 2E when the amplitude doubled. */
const FOLLOW: ReadonlyArray<readonly [RegExp, RegExp, RegExp, number, string, RegExp]> = [
  [/ταλαντ|αατ|ελατηρι/, /πλατος/, /^E\p{L}*$/u, 2, 'E=\\frac12DA^2', /ενεργεια/],
  [/αντισταση|αντιστατ|λαμπ|συσκευ/, /(?<!\p{L})ταση(?!\p{L})/u, /^P$/, 2, 'P=\\frac{V^2}{R}', /ισχυ[ςσ]/],
  [/κινητικ/, /ταχυτητα/, /^[KE]\p{L}*$/u, 2, 'K=\\frac12mυ^2', /ενεργεια/],
  [/κυκλικ|στροφη/, /ταχυτητα/, /^F\p{L}*$/u, 2, 'F=\\frac{mυ^2}{r}', /δυναμη/],
  [/φορτι|δορυφορ|(?<!\p{L})γης?(?!\p{L})|μαζ/u, /αποσταση/, /^[FgE]\p{L}?$/u, -2, 'F\\sim\\frac{1}{r^2}', /δυναμη|ενταση|ελξη/],
  [/πυκνωτ/, /(?<!\p{L})ταση(?!\p{L})/u, /^[UE]\p{L}*$/u, 2, 'U=\\frac12CV^2', /ενεργεια/],
  [/εκκρεμ/, /μηκος/, /^T$/, 0.5, 'T=2π\\sqrt{\\frac{l}{g}}', /περιοδο[ςσ]/],
  [/ελατηρι/, /μαζα/, /^T$/, 0.5, 'T=2π\\sqrt{\\frac{m}{k}}', /περιοδο[ςσ]/],
  [/κατακορυφα/, /ταχυτητα|(?:υ|v)[0ο]/, /^h/, 2, 'h=\\frac{υ_0^2}{2g}', /υψος/],
  [/φρεν|σταματ/, /ταχυτητα/, /^[sxd]$/, 2, 's=\\frac{υ^2}{2α}', /αποσταση|διαστημα/],
];
const WORDY = (a: string, b: string) => new RegExp(String.raw`(?:${a})[^.;]{0,40}`, 'u').test(b);

export function classroom({ q, raw, lines, put }: Sheet): void {
  const deg0 = [...q.matchAll(/(\d+)\s*(?:°|ο(?!\p{L})|μοιρ)/gu)].map((m) => Number(m[1]));
  const gs = givens(raw), all = lines.map((l) => l.s).join('\n'), of = (k: string) => gs.filter((g) => g.kind === k);
  for (const l of lines) for (const b of CLASSROOM) {
    if (b.when && !b.when.test(q) || b.not?.test(q) || b.unless?.test(l.p) || !(b.said?.test(l.p) || b.wrote?.test(l.s))) continue;
    put(l.i, [b.el, b.en]);
  }
  for (const l of lines) { const s = named(l.p.replace(/\s*-\s*/g, '-')); if (s && !/λαθος|οχι/.test(l.p)) put(l.i, s); }

  // A rolling body with only half of its kinetic energy.
  if (/κυλ(?:α|ι|ο)/.test(q) && !/χωρις\s+(?:να\s+)?(?:περιστρ|στρεφ)|κυλινδρ\p{L}*\s+(?:εμβολ|δοχει)|κινητικη\p{L}*\s+(?:ενεργεια\s+)?(?:λογω\s+)?μεταφορ/u.test(q) && !/I|ω|3\/4|7\/10|0\.7\b|0\.75|(?:F|T|ΣF|Στ)[^\n]*=/.test(all)) for (const l of lines) {
    if (/(?:^|[;,:\s⇒→⇔])K(?:ολ|τελ)?=\(1\/2\)\*?[mM]\*?v\p{L}*\^2(?!\*?\+)/u.test(l.s) && !/μεταφορ/.test(l.p) || /[mM]\*?g\*?[hH]=\(1\/2\)\*?[mM]\*?v\p{L}*\^2(?!\*?\+)/u.test(l.s)) put(l.i, ['Το σώμα **κυλίεται**: έχει και κινητική ενέργεια λόγω περιστροφής, $K=\\frac12mυ^2+\\frac12Iω^2$ με $υ=ωR$.', 'The body **rolls**: it has kinetic energy of turning as well, $K=\\frac12mυ^2+\\frac12Iω^2$ with $υ=ωR$.']);
  }

  // Lifted by a string: the weight belongs in ΣF.
  if (of('F').length === 1 && of('m').length === 1 && /κατακορυφ/.test(q) && /ανεβ|ανυψ|προς\s+τα\s+(?:πανω|επανω)|σηκων/.test(q) && !/οριζοντι|συνισταμεν|ελατηρι|(?<!\p{L})σf/u.test(q)) for (const l of lines) for (const c of l.cs) {
    const v = numeral(c.sides[c.sides.length - 1]);
    if (/^a\d?$/.test(c.name.trim()) && v && number(v.raw, of('F')[0].si / of('m')[0].si)) put(l.i, ['Στην κατακόρυφη κίνηση στη ΣF μπαίνει και το **βάρος**: $F-mg=mα$.', 'In a vertical motion the **weight** belongs in ΣF: $F-mg=ma$.']);
  }
  // The amplitude from the natural length.
  const whole = /(?:(?:συνολικη|ολικη)\s+επιμηκυνση|επιμηκυνση(?=[^.;\d]*γινει))[^.;]*?(\d+(?:[.,]\d+)?)\s*(cm|m)(?!\p{L})/u.exec(q);
  if (whole && /κατακορυφ|κρεμ/.test(q) && /ελατηρι/.test(q)) for (const l of lines) for (const c of l.cs) { const v = numeral(c.sides[c.sides.length - 1]); if (/^A$/.test(c.name.trim()) && v && number(v.si, Number(whole[1].replace(',', '.')) * (whole[2] === 'cm' ? 0.01 : 1))) put(l.i, ['Το πλάτος μετριέται από τη **θέση ισορροπίας**, όχι από το φυσικό μήκος: αφαιρέστε την αρχική επιμήκυνση $\\frac{mg}{k}$.', 'The amplitude is measured from the **equilibrium position**, not from the natural length: take away the first stretch $\\frac{mg}{k}$.']); }
  // From the air into n: the index of the air goes with the angle in the air.
  if (/απο\s+(?:τον\s+)?αερα/.test(q) && /διαθλα|γωνι/.test(q)) for (const l of lines) for (const m of l.s.matchAll(/(?:^|[;,:\s⇒])(√\d|\d\.\d+)\*sin\(?(\d+)°?\)?=(?:1\*)?sin/g)) if (deg0.includes(Number(m[2]))) put(l.i, ['Νόμος του Snell: κάθε δείκτης διάθλασης πάει με τη γωνία του **δικού του** μέσου, $n_1ημθ_1=n_2ημθ_2$.', 'Snell’s law: each index goes with the angle in its **own** medium, $n_1\\sinθ_1=n_2\\sinθ_2$.']);
  // A slanted rope that holds a rod, without its sine.
  if (/ραβδ|δοκ/.test(q) && /αρθρ/.test(q) && /νημα|σχοινι|συρμα/.test(q) && deg0.length === 1 && deg0[0] < 90 && /οριζοντι/.test(q) && !/sin|cos|T_?[xy]/.test(all)) for (const l of lines) if (/(?:^|[;,:\s⇒])T\*?(?:\d+(?:\.\d+)?|[Lld])=/.test(l.s)) put(l.i, ['Το νήμα είναι πλάγιο: στη ροπή μπαίνει μόνο η **κάθετη** συνιστώσα, $τ=T\\,ημφ\\cdot d$.', 'The rope is slanted: only the **perpendicular** part goes into the torque, $τ=T\\sinφ\\cdot d$.']);
  // «το μεθύλιο στη θέση 5» of a chain of 7.
  const chain = lines.map((l) => /(\d+)\s*(?:ατομα\s+)?ανθρακ/.exec(l.p)?.[1]).find(Boolean);
  if (chain && /iupac|ονομα/.test(q)) for (const l of lines) { const k = Number(/(?:μεθυλ|αιθυλ|διακλαδωση)[^.;\d]*(?:θεση|ανθρακα)\s*(\d)(?!\d)/.exec(l.p)?.[1] ?? NaN), n = Number(chain); if (k && n + 1 - k >= 1 && n + 1 - k < k && !/ενιο|ινιο|ολη|ονη|οξυ/.test(lines.map((z) => z.p).join(' '))) put(l.i, [`Αριθμούμε την αλυσίδα από το άκρο που δίνει τον **μικρότερο** αριθμό: ${n + 1 - k}, όχι ${k}.`, `The chain is numbered from the end that gives the **smaller** number: ${n + 1 - k}, not ${k}.`]); }

  // A force at an angle, and its work without the cosine.
  const deg = [...q.matchAll(/(\d+)\s*(?:°|ο(?!\p{L})|μοιρ)/gu)].map((m) => Number(m[1])).filter((d) => d > 0 && d < 90);
  if (deg.length === 1 && of('F').length === 1 && of('l').length === 1 && /γωνια/.test(q) && !/κεκλιμ|ροπη|ραβδ|αρθρ|γωνια[^.;]*κατακορυφ/.test(q)) for (const l of lines) for (const c of l.cs) {
    const v = numeral(c.sides[c.sides.length - 1]);
    if (/^W/.test(c.name) && !/^W(?:T|τρ|Tρ|w|B)/u.test(c.name) && v && number(v.raw, of('F')[0].si * of('l')[0].si) && !/cos|sin/.test(l.s)) put(l.i, ['Η δύναμη σχηματίζει γωνία με τη μετατόπιση: $W=F\\,s\\,συνφ$.', 'The force makes an angle with the displacement: $W=F\\,s\\cosφ$.']);
  }

  // The pressure of the air left out of the whole.
  if (/(?:ολικη|συνολικη|απολυτη)\s+πιεση/.test(q) && /ατμ|atm/.test(q) && of('p').length === 1) {
    let water = NaN;
    for (const l of lines) for (const c of l.cs) {
      const v = numeral(c.sides[c.sides.length - 1]);
      if (!v || !/^[Pp]/.test(c.name)) continue;
      const whole = /^[Pp]_?(?:ολ|συν|απ|tot)/u.test(c.name.trim());
      if (/ρ\*?g\*?h/.test(l.s) && !/\+/.test(l.s)) { if (whole) put(l.i, AIR); else water = v.si; } else if (whole && number(v.si, water)) put(l.i, AIR);
    }
  }

  // R of the wrong units: 8,314 with atmospheres, 0,082 with pascals. And M in grams in √(3RT/M).
  const atm = [...level(raw).matchAll(/(\d+(?:\.\d+)?)\s*atm/g)].map((m) => Number(m[1]));
  for (const l of lines) {
    if (/8\.31/.test(l.s) && atm.some((p) => new RegExp(String.raw`(?<!√)(?:^|[=(/*])${String(p).replace('.', '\\.')}\*`).test(l.s)) && !/10\^|101|1\.013|atm\s*=/.test(l.s)) put(l.i, UNITS);
    if (/0\.082/.test(l.s) && /\d(?:\.\d+)?\*10\^\(?[456]\)?/.test(l.s)) put(l.i, UNITS);
    const speed = /√\(?3\*(?:8\.3\d*)\*\d+(?:\.\d+)?\/(\d+(?:\.\d+)?)\)?/.exec(l.s);
    if (speed && Number(speed[1]) >= 1) put(l.i, ['Στο $υ_{εν}=\\sqrt{\\frac{3RT}{M}}$ η M μπαίνει σε **kg/mol**: 32 g/mol = 0,032 kg/mol.', 'In $υ=\\sqrt{\\frac{3RT}{M}}$ M goes in **kg/mol**: 32 g/mol = 0.032 kg/mol.']);
  }

  // «το πλάτος γίνει 2Α», and then E' = 2E.
  const cause = q.split(/[.;,]/).map((z) => ({ z, k: times(z) || Number(/γινει\s+(?:ισ[οη]\s+με\s+)?(\d)\s*\p{L}(?!\p{L})/u.exec(z)?.[1] ?? /αποσταση\s+(\d)\s*[rR](?!\p{L})/u.exec(z)?.[1] ?? /\sμε\s+(?:ταχυτητα\s+)?(\d)\s*[υv][0ο]/.exec(z)?.[1] ?? NaN) })).filter((z) => Number.isFinite(z.k) && z.k !== 1);
  if (cause.length === 1 && !WORDY('και\\s+(?:η|το|ο)\\s+\\p{L}+', cause[0].z)) for (const [when, what, letter, e, tex, word] of FOLLOW) if (when.test(q) && what.test(cause[0].z)) for (const l of lines) {
    const say: Say = [`Δεν είναι ανάλογα: $${tex}$. Δείτε με ποια **δύναμη** αλλάζει το ένα όταν αλλάζει το άλλο.`, `They are not proportional: $${tex}$. Look at the **power** with which one changes when the other does.`], want = cause[0].k ** e;
    for (const m of l.s.matchAll(/(?<![\p{L}\d*/])(\p{L}{1,3})(?:'|2|_2)=(?:(\d+(?:\.\d+)?)\*?\1(?:1)?|\1(?:1)?\/(\d+)|\(1\/(\d+)\)\*?\1(?:1)?)(?=$|[=;,.\s⇒])/gu)) { const k = m[2] ? Number(m[2]) : 1 / Number(m[3] ?? m[4]); if (letter.test(m[1]) && !number(k, want)) put(l.i, say); }
    // «άρα η δύναμη υποδιπλασιάζεται», F' = 800/2 = 400 N.
    for (const z of l.p.split(/[,;]|(?<!\p{L})(?:αρα|οποτε|επομενως|και)(?!\p{L})/u)) { const k = times(z); if (word.test(z) && !what.test(z) && Number.isFinite(k) && k !== 1 && !number(k, want) && number(k, cause[0].k ** Math.sign(e))) put(l.i, say); }
    for (const c of l.cs) { const v = numeral(c.sides[c.sides.length - 1]), g = gs.filter((z) => letter.test(z.kind)); if (v && g.length === 1 && letter.test(c.name.replace(/['2_]/g, '').trim()) && /['2]/.test(c.name) && number(v.si, g[0].si * cause[0].k ** Math.sign(e)) && !number(v.si, g[0].si * want)) put(l.i, say); }
  }

  // Le Chatelier with heat: an exothermic equilibrium goes back when it is heated.
  const dH = /(?:δh|δη)\p{L}*[°]?\s*=\s*([-+−]?)\s*\d/u.exec(q), exo = dH ? /[-−]/.test(dH[1]) : /εξωθερμ/.test(q) ? true : /ενδοθερμ/.test(q) ? false : null, heat = /(?:αυξησ|αυξαν|ανεβ|υψωσ)\p{L}*\s+(?:\p{L}+\s+)?(?:της\s+|τη\s+|η\s+)?θερμοκρασια|θερμαν|θερμοκρασια\s+(?:αυξαν|αυξηθ|ανεβ)/u.test(q), cold = /(?:μειωσ|μειων|ελαττωσ)\p{L}*\s+(?:\p{L}+\s+)?(?:της\s+|τη\s+)?θερμοκρασια|ψυ[ξχ]|θερμοκρασια\s+(?:μειω|ελαττω)/u.test(q);
  if (exo !== null && heat !== cold && /⇌|ισορροπ|⇄|<->|<=>/.test(q) && !/πιεση|ογκο|καταλυτ|προσθ|αφαιρ/.test(q)) {
    const right = exo === cold, say: Say = ['Αρχή Le Chatelier: η **αύξηση** της θερμοκρασίας ευνοεί την **ενδόθερμη** φορά, η μείωση την εξώθερμη. Μαζί αλλάζει και η $K_c$.', 'Le Chatelier: **raising** the temperature favours the **endothermic** direction, lowering it the exothermic one. $K_c$ changes with it.'];
    for (const l of lines) {
      if (/δεν|οχι|αν\s/.test(l.p) || /πιεση|ογκο|καταλυτ/.test(l.p)) continue;
      const to = /(?:προς\s+τα|στα|παει|μετατοπιζεται|ευνοειται)[^.;]*?(δεξια|αριστερα)/.exec(l.p)?.[1], k = new RegExp(String.raw`(?:(${UP})|(${DOWN}))\s+(?:και\s+)?η\s+(?:αποδοση|k_?c)|(?:αποδοση|k_?c)\s+(?:(${UP})|(${DOWN}))`, 'u').exec(l.p), grows = k ? Boolean(k[1] ?? k[3]) : null;
      if (to && /ισορροπ|μετατοπ|παει|ευνοει/.test(l.p) && (to === 'δεξια') !== right || grows !== null && grows !== right) put(l.i, say);
    }
  }
}
const AIR: Say = ['Λείπει η **ατμοσφαιρική** πίεση: $p_{ολ}=p_{ατμ}+ρgh$.', 'The pressure of the **air** is missing: $p=p_{atm}+ρgh$.'];
const UNITS: Say = ['Το R πάει με τις μονάδες του: με **atm και L** είναι 0,082, με **Pa και m³** είναι 8,314.', 'R goes with its units: with **atm and L** it is 0.082, with **Pa and m³** it is 8.314.'];

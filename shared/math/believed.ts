import { near, tight, type Sheet } from './common';
import { MORE_BELIEFS, scaled } from './believedMore';
import { givens, level, numeral } from './formula';

/**
 * What many students believe and few exercises allow: that a heavier flow of light has stronger photons, that static
 * friction is always at its limit, that points of one disc share their speed, that Q > K sends a reaction forwards.
 * Each rule needs the exercise to be of its kind and the line to say the thing itself.
 */
export interface Belief { when?: RegExp; not?: RegExp; /** In the line, plain and lower case. */ said?: RegExp; /** In the line, letters levelled and no blanks. */ wrote?: RegExp; unless?: RegExp; el: string; en: string }
const E = String.raw`(?=$|[=;,:\s⇒→⇔]|\()`, S = String.raw`(?:^|(?<![ΣΔ]\s?)[;,:\s⇒→⇔](?!(?<=[ΣΔ]\s)))`;
const w = (s: string) => new RegExp(S + s + E, 'u');
const V = String.raw`v\p{L}*\d?'?`;

const TABLE: ReadonlyArray<Belief> = [
  // Mechanics.
  { when: /διανυει|μεση\p{L}*\s+ταχυτητ|υπολοιπ|διαδρομ/u, not: /ομαλα\s+(?:επιταχυν|μεταβαλλ)|σταθερη\s+επιταχυνση/, wrote: new RegExp(String.raw`${S}v(?:μ|μεσ|m|μέση|μέσ)\p{L}*=\(v1\+v2\)/2`, 'u'), el: 'Η μέση ταχύτητα είναι όλο το διάστημα διά όλο τον χρόνο: $υ_μ=\\frac{s_{ολ}}{t_{ολ}}$. Δεν είναι ο μέσος όρος των ταχυτήτων.', en: 'The mean speed is the whole distance over the whole time: $υ_m=\\frac{s}{t}$. It is not the average of the speeds.' },
  { when: /οριζοντια/, not: /πλαγια|κατακορυφα\s+προς/, said: /(?:μεγαλυτερη|διπλασια|τριπλασια|μικροτερη)\s+(?:αρχικη\s+)?ταχυτητα[^.;]*(?:φτανει|πεφτει|κανει|χρονο)[^.;]*(?:μισο|λιγοτερο|πιο\s+γρηγορα|νωριτερα|διπλασιο|περισσοτερο|μικροτερο|μεγαλυτερο)/, el: 'Στην οριζόντια βολή ο χρόνος πτώσης εξαρτάται μόνο από το **ύψος**: $h=\\frac12gt^2$. Η αρχική ταχύτητα αλλάζει το βεληνεκές.', en: 'In a horizontal throw the time of fall depends on the **height** alone: $h=\\frac12gt^2$. The first speed changes the range.' },
  { when: /οριζοντια|βολ/, wrote: new RegExp(String.raw`${S}tan\(?[θφωα]\)?=v(?:x|0|o)/v(?:y|_y)`, 'u'), not: /με\s+την\s+κατακορυφ/, el: 'Για τη γωνία με την **οριζόντια**: $εφθ=\\frac{υ_y}{υ_x}$.', en: 'For the angle with the **horizontal**: $\\tan θ=\\frac{υ_y}{υ_x}$.' },
  { when: /(?:δισκ|τροχ|ραβδ|cd|πλατφορμ|καρουζελ)/, said: /(?:ιδιο|ιδια)[^.;]*(?:δισκο|τροχο|ραβδο|σωμα|πλατφορμα)[^.;]*(?:ιδια\s+(?:γραμμικη\s+)?ταχυτητα(?!\p{L}*\s+γωνιακ))|εχουν\s+(?:την\s+)?ιδια\s+(?:γραμμικη\s+)?ταχυτητα\s+υ/u, unless: /γωνιακ/, not: /κυλι|αλυσιδ|ιμαντ/, el: 'Τα σημεία ενός σώματος που στρέφεται έχουν την ίδια **γωνιακή** ταχύτητα. Η γραμμική είναι $υ=ωr$ και μεγαλώνει με την απόσταση από τον άξονα.', en: 'The points of a turning body share the **angular** speed. The linear one is $υ=ωr$ and grows with the distance from the axis.' },
  { when: /τριβη|(?<!\p{L})μ_?s|στατικ|ηρεμει|ηρεμια/u, not: /οριακα|μολις|ελαχιστ|μικροτερη|μεγιστη|μεγαλυτερη|ετοιμ/, said: /(?:ακινητ|ηρεμ|στατικη)[^.;]*(?:οριακη|μεγιστη|ορ(?!\p{L}))|(?:στατικη|τριβη)\s+(?:ειναι\s+)?(?:ιση\s+με\s+)?(?:την\s+)?(?:οριακη|μεγιστη)/u, unless: /δεν|<|>|μικροτερ|μεγαλυτερ|οριακα|μολις|ξεκιν|αρα\s+το|μεχρι|ελεγχ|συγκριν|πρωτα|αν\s|=\s*(?:μ|μs)/, el: 'Όσο το σώμα μένει ακίνητο, η στατική τριβή είναι **όση χρειάζεται** για ισορροπία, ίση με τη δύναμη που το σπρώχνει. Μόνο στο όριο φτάνει τη μέγιστη τιμή.', en: 'While the body stays at rest static friction is **as much as is needed** for balance, equal to the push. Only at the limit does it reach its greatest value.' },
  { when: /κατωτερο|χαμηλοτερο|κοιλη/, not: /ανωτερο|κυρτη/, wrote: new RegExp(String.raw`${S}(?:N|T|F)=(?:Fκ|Fκεν\p{L}*|m\*?v\^2/[RrLl])${E}`, 'u'), unless: /-|\+/, el: 'Κεντρομόλος είναι η **συνισταμένη**: στο κατώτερο σημείο $N-mg=\\frac{mυ^2}{R}$.', en: 'The centripetal force is the **resultant**: at the lowest point $N-mg=\\frac{mυ^2}{R}$.' },
  { when: /ελαστικ/, not: /πλαστικ/, wrote: new RegExp(String.raw`${S}v1'?=\(?\(m2-m1\)\)?/\(m[12]\+m[12]\)`, 'u'), el: 'Για το σώμα που κινείται πρώτο: $υ_1\'=\\frac{m_1-m_2}{m_1+m_2}υ_1$. Τα $m_1$ και $m_2$ μπήκαν ανάποδα.', en: 'For the body that moves first: $υ_1\'=\\frac{m_1-m_2}{m_1+m_2}υ_1$. The masses are the other way round.' },
  { when: /νημα|σχοιν|εκκρεμ/, not: /απο\s+οριζοντια\s+θεση/, wrote: new RegExp(String.raw`${S}[hH]\p{L}*=(?:[LlR]\*?cos\(?[θφα]\)?|\d[\d.]*\*?cos)${E}`, 'u'), el: 'Το $L\\,συνθ$ είναι η απόσταση από το σημείο στήριξης. Η υψομετρική διαφορά είναι $h=L-L\\,συνθ$.', en: '$L\\cos θ$ is the distance below the support. The height is $h=L-L\\cos θ$.' },
  { when: /τροχαλι/, not: /αβαρ|αμελητε|ιδανικ/, wrote: /T1=T2(?![\d*/+-])/u, unless: /αβαρ|χωρις\s+μαζα/, el: 'Η τροχαλία έχει μάζα, άρα για να στρέφεται επιταχυνόμενη χρειάζεται **διαφορετικές** τάσεις: $(T_1-T_2)R=Iα_{γων}$.', en: 'The pulley has mass, so to turn faster it needs **different** tensions: $(T_1-T_2)R=Iα$.' },
  { when: /χερια|συμπτυσσ|μαζευ|ροπη\s+αδρανειας[^.;]*(?:γινεται|μειων|μικραιν)/, wrote: /(?:\(1\/2\)\*?)I1\*?ω1\^2=(?:\(1\/2\)\*?)I2\*?ω2\^2/u, el: 'Χωρίς εξωτερικές ροπές διατηρείται η **στροφορμή**, $I_1ω_1=I_2ω_2$. Η κινητική ενέργεια αλλάζει, γιατί δουλεύουν οι μύες.', en: 'With no outside torque the **angular momentum** is kept, $I_1ω_1=I_2ω_2$. The kinetic energy changes: the muscles do work.' },
  { when: /διαφυγ/, wrote: new RegExp(String.raw`${S}v\p{L}*(?:\^2)?=√?\(?G\*?M\/R\p{L}?\)?${E}`, 'u'), el: 'Από την ενέργεια: $\\frac12mυ^2=\\frac{GMm}{R}$, άρα $υ_δ^2=\\frac{2GM}{R}$. Το $\\frac{GM}{R}$ είναι της κυκλικής τροχιάς.', en: 'From the energy: $\\frac12mυ^2=\\frac{GMm}{R}$, so $υ^2=\\frac{2GM}{R}$. $\\frac{GM}{R}$ belongs to a circular orbit.' },
  { when: /υψος\s+(?:h\s*)?(?:=|ισο\s+με)\s*(?:την\s+ακτινα|r)/, wrote: /(?<!\p{L})g\w?'?=G\*?M\p{L}?\/h\^2/u, el: 'Η απόσταση είναι από το **κέντρο**: $g=\\frac{GM}{(R+h)^2}$.', en: 'The distance is from the **centre**: $g=\\frac{GM}{(R+h)^2}$.' },
  // Oscillations and waves.
  { when: /ταλαντ|ααt|αατ|ελατηρι/, wrote: new RegExp(String.raw`${S}${V}=[±]?ω\*?\(A-x\)`, 'u'), el: 'Από την ενέργεια: $υ=ω\\sqrt{A^2-x^2}$, και όχι $ω(A-x)$.', en: 'From the energy: $υ=ω\\sqrt{A^2-x^2}$, not $ω(A-x)$.' },
  { when: /φυσικ\p{L}*\s+μηκ/u, said: /2\s*δ\s*l\s*=[^,;]*[,;]?\s*(?:αρα|οποτε|επομενως)\s+(?:το\s+)?(?:πλατος\s+)?(?:ειναι\s+)?(?:a|α)\s*=/, wrote: /A=2\*?Δl/u, el: 'Από τη μία ακραία θέση στην άλλη η απόσταση είναι $2A$. Το πλάτος μετριέται από τη θέση **ισορροπίας**.', en: 'From one end to the other the distance is $2A$. The amplitude is measured from the **equilibrium** position.' },
  // Heat and gases.
  { when: /αδιαβατικ/, not: /ισοθερμ|ισοβαρ|ισοχωρ/, wrote: w(String.raw`p1\*?V1=p2\*?V2|P1\*?V1=P2\*?V2`), el: 'Ο νόμος $p_1V_1=p_2V_2$ θέλει σταθερή θερμοκρασία. Στην αδιαβατική: $p_1V_1^{γ}=p_2V_2^{γ}$.', en: '$p_1V_1=p_2V_2$ needs a constant temperature. In an adiabatic change $p_1V_1^{γ}=p_2V_2^{γ}$.' },
  { when: /ενεργ\p{L}*\s+ταχυτητ|v?υ_?εν|αεριου|αεριο/u, said: /ενεργ\p{L}*\s+ταχυτητ\p{L}*[^.;]*(?:οσο|οπως|αναλογ\p{L}*)[^.;]*θερμοκρασ/u, unless: /ριζ|√/, el: 'Η ενεργός ταχύτητα πάει με τη **ρίζα** της απόλυτης θερμοκρασίας: $υ_{εν}=\\sqrt{\\frac{3kT}{m}}$.', en: 'The rms speed goes with the **root** of the absolute temperature: $υ_{rms}=\\sqrt{\\frac{3kT}{m}}$.' },
  // Electricity and magnetism.
  { when: /παραλληλ/, not: /σειρα[^.;]*παραλληλ/, wrote: new RegExp(String.raw`${S}R(?:12|παρ|p|π|1,2)=R1\+R2${E}`, 'u'), el: 'Οι R₁ και R₂ είναι **παράλληλα**: $\\frac{1}{R_{12}}=\\frac{1}{R_1}+\\frac{1}{R_2}$. Το άθροισμα είναι για σύνδεση σε σειρά.', en: 'R₁ and R₂ are in **parallel**: $\\frac{1}{R_{12}}=\\frac{1}{R_1}+\\frac{1}{R_2}$. The sum is for a series connection.' },
  { when: /γωνια[^.;]*(?:δυναμικες\s+γραμμες|πεδιο|ενταση|μαγνητικ)|(?:δυναμικες\s+γραμμες|πεδι\p{L}*)[^.;]*γωνια/u, not: /με\s+την\s+κατακορυφ|κεκλιμ/, wrote: /(?<!\p{L})F\p{L}*=B\*?(?:I\*?[LlLℓ]|[|]?q[|]?\*?v|v\*?[|]?q[|]?)\*?cos/u, el: 'Μετρά η γωνία του αγωγού (ή της ταχύτητας) με τις δυναμικές γραμμές, με **ημίτονο**: $F=BIL\\,ημφ$.', en: 'The angle with the field lines goes in with the **sine**: $F=BIL\\sin φ$.' },
  { when: /εναλλασσομεν|sin\(|ημ\s*\(?\s*\d*\s*π|πλατος/, wrote: /(?<!\p{L})[IV](?:εν|rms|ενεργ\p{L}*)=[IV](?:0|o|max|ο)(?:\/R)?(?![\p{L}\d/*√])/u, el: 'Το $V_0$ είναι πλάτος. Η ενεργός τιμή είναι $V_{εν}=\\frac{V_0}{\\sqrt2}$ και $I_{εν}=\\frac{V_{εν}}{R}$.', en: '$V_0$ is the peak. The effective value is $V_{rms}=\\frac{V_0}{\\sqrt2}$ and $I_{rms}=\\frac{V_{rms}}{R}$.' },
  { said: /ροη\p{L}*\s+μειων[^.;]*(?:αντιρροπ|αντιθετ)\p{L}*|ροη\p{L}*\s+(?:αυξαν|μεγαλων)[^.;]*(?<!αντι)(?:ομορροπ|ιδιας\s+φορας)/u, when: /επαγωγ|lenz|ροη/, el: 'Κανόνας Lenz: το επαγωγικό πεδίο αντιστέκεται στη **μεταβολή**. Όταν η ροή μειώνεται είναι ομόρροπο με το B, όταν αυξάνεται αντίρροπο.', en: 'Lenz: the induced field opposes the **change**. When the flux falls it points along B, when it grows, against it.' },
  { when: /ομορροπα\s+ρευματα|ρευματα\p{L}*\s+(?:ειναι\s+)?ομορροπα|ομορροπα/u, not: /εξω\s+απο/, said: /ομορροπα[^.;]*(?:και\s+)?(?:τα\s+)?(?:πεδια|εντασεις)[^.;]*(?:b1\s*\+\s*b2|προσθ)|b\p{L}*\s*=\s*b1\s*\+\s*b2/u, el: 'Ανάμεσα σε δύο ομόρροπα ρεύματα τα πεδία είναι **αντίρροπα** (κανόνας του δεξιού χεριού), άρα $B=|B_1-B_2|$.', en: 'Between two currents of the same direction the fields are **opposite** (right-hand rule), so $B=|B_1-B_2|$.' },
  { when: /μεσο/, said: /(?:αντιθετα|ετερωνυμα|αντιθετο\s+προσημο)[^.;]*(?:αντιθετες|αντιρροπ|e1\s*-\s*e2|αφαιρ)/, unless: /ομορροπ/, el: 'Ανάμεσα σε **ετερώνυμα** φορτία οι δύο εντάσεις έχουν την ίδια φορά (από το + προς το −), άρα προστίθενται.', en: 'Between charges of **opposite** sign the two fields point the same way (from + to −), so they add.' },
  // Light.
  { when: /φωτ|(?<!\p{L})λ(?!\p{L})/u, said: /(?:ενταση|φωτεινοτητα)[^.;]*(?:καθε\s+φωτονιο|ενεργεια\s+(?:του\s+|καθε\s+)?φωτονι|kmax|κινητικη)[^.;]*(?:διπλ|μεγαλ|αυξ|\d)/, unless: /δεν|ιδια|αμεταβλητ|σταθερ/, el: 'Η ένταση του φωτός αλλάζει τον **αριθμό** των φωτονίων, όχι την ενέργεια του καθενός ($E=hf$).', en: 'The intensity of light changes the **number** of photons, not the energy of each ($E=hf$).' },
  { when: /φωτονι|μηκ\p{L}*\s+κυματος/u, said: /(?:λ\d?|μηκος\s+κυματος)[^.;]*(?:διπλασι|μεγαλυτερ)[^.;]*(?:και\s+)?(?:η\s+)?ενεργεια[^.;]*(?:διπλασι|μεγαλυτερ)/, el: 'Η ενέργεια του φωτονίου είναι **αντιστρόφως** ανάλογη του μήκους κύματος: $E=\\frac{hc}{λ}$.', en: 'The energy of a photon goes **inversely** with the wavelength: $E=\\frac{hc}{λ}$.' },
  // Fluids.
  { when: /σωλην|φλεβ|αρτηρι|διαμετρ/, wrote: new RegExp(String.raw`${S}(?:δ|d|D|r|R)1\*?v1=(?:δ|d|D|r|R)2\*?v2${E}`, 'u'), el: 'Εξίσωση συνέχειας: $A_1υ_1=A_2υ_2$, και το εμβαδόν πάει με το **τετράγωνο** της διαμέτρου: $δ_1^2υ_1=δ_2^2υ_2$.', en: 'Continuity: $A_1υ_1=A_2υ_2$, and the area goes with the **square** of the diameter: $δ_1^2υ_1=δ_2^2υ_2$.' },
  { wrote: /[pP]1?\+ρ\*?v1?\^2(?:\+ρ\*?g\*?h\w?)?=[pP]\p{L}*2?\+ρ\*?v2?\^2/u, el: 'Στην εξίσωση Bernoulli ο όρος της ταχύτητας είναι $\\frac12ρυ^2$: λείπει το ½.', en: 'In Bernoulli’s equation the speed term is $\\frac12ρυ^2$: the ½ is missing.' },
  { when: /ολικη\s+πιεση|απολυτη\s+πιεση/, not: /υδροστατικ/, wrote: /(?<!\p{L})[pP](?:ολ)?=ρ\*?g\*?h(?![\p{L}+])(?!.*[pP]\p{L}*(?:=|\+)[^;]*(?:atm|ατμ))/u, unless: /υδροστ|νερου|υγρου/, el: 'Η **ολική** πίεση έχει και την ατμοσφαιρική: $p=p_{atm}+ρgh$.', en: 'The **total** pressure includes the atmosphere: $p=p_{atm}+ρgh$.' },
  // Chemistry.
  { when: /αραιων|προσθ\p{L}*[^.;]*νερ|νερο\s+μεχρι/u, wrote: /pH1\*?V1=pH2\*?V2|pH\*?V=pH'\*?V'/u, el: 'Στην αραίωση διατηρούνται τα **mol**: $c_1V_1=c_2V_2$. Το pH είναι λογάριθμος και δεν μπαίνει σε αυτή τη σχέση.', en: 'Dilution keeps the **moles**: $c_1V_1=c_2V_2$. pH is a logarithm and does not go in this relation.' },
  { when: /(?<!\p{L})k_?[ab]|ch3cooh|hcooh|ασθεν|nh3/u, not: /αλατ|naoh|hcl/, said: /ιοντιζ\p{L}*\s+(?:ολο|πληρως|ολοκληρο|100)|πληρης\s+ιοντισμος|πληρη\s+ιοντισμο/u, unless: /δεν|μερικ/, el: 'Αφού δίνεται σταθερά ιοντισμού, ο ηλεκτρολύτης είναι **ασθενής** και ιοντίζεται μερικώς: $[H_3O^+]=\\sqrt{K_a\\,c}$ με τις γνωστές προσεγγίσεις.', en: 'An ionisation constant is given, so the electrolyte is **weak** and ionises only in part: $[H_3O^+]=\\sqrt{K_a\\,c}$ with the usual approximations.' },
  { when: /ογκομετρ|ισοδυναμ|εξουδετερ/, not: /hcl[^.;]*naoh|naoh[^.;]*hcl|hno3|h2so4|hbr|hclo4/, said: /(?:πληρης\s+)?εξουδετερωση[^.;]*(?:ουδετερο|ph\s*=\s*7)|(?:ισοδυναμ|αλατι?)[^.;]*(?:διαλυμα\s+(?:ειναι\s+)?ουδετερο|ph\s*=\s*7(?![.,]))/, unless: /δεν|οχι/, el: 'Εξουδετέρωση δεν σημαίνει pH = 7. Το ιόν του **ασθενούς** ηλεκτρολύτη αντιδρά με το νερό: με ασθενές οξύ το ισοδύναμο σημείο είναι βασικό, με ασθενή βάση όξινο.', en: 'Neutralised does not mean pH = 7. The ion of the **weak** electrolyte reacts with water: the equivalence point is basic for a weak acid, acidic for a weak base.' },
  { said: /(?:ανηγμ\p{L}*|(?:αυξαν\p{L}*|αυξηση\p{L}*)\s+(?:του\s+|τον\s+|ο\s+)?(?:α\.?ο\.?|αριθμ\p{L}*\s+οξειδωσης)[^.;]*αναγ|(?:μειων\p{L}*|μειωση\p{L}*|ελαττων\p{L}*)\s+(?:του\s+|τον\s+|ο\s+)?(?:α\.?ο\.?|αριθμ\p{L}*\s+οξειδωσης)[^.;]*οξειδωνεται)/u, unless: /αναγωγικ|οξειδωτικ|δεν/, el: '**Αύξηση** του αριθμού οξείδωσης είναι οξείδωση, **μείωση** είναι αναγωγή.', en: 'A **rise** of the oxidation number is oxidation, a **fall** is reduction.' },
  { when: /kc|κc|ισορροπ/, said: /(?:μεγαλυτερ[^.;]*kc|q\p{L}?\s*>\s*k)[^.;]*(?<!\p{L})δεξια/u, unless: /δεν|αριστερα/, el: 'Όταν $Q_c>K_c$ υπάρχουν πολλά προϊόντα, και η αντίδραση πηγαίνει προς τα **αριστερά**.', en: 'When $Q_c>K_c$ there is too much product, and the reaction goes to the **left**.' },
  { when: /kc|κc|ισορροπ/, said: /q\p{L}?\s*<\s*k[^.;]*(?<!\p{L})αριστερα/u, unless: /δεν|δεξια/, el: 'Όταν $Q_c<K_c$ λείπουν προϊόντα, και η αντίδραση πηγαίνει προς τα **δεξιά**.', en: 'When $Q_c<K_c$ product is missing, and the reaction goes to the **right**.' },
  { said: /διπλασι[^.;]*(?:→|αρα|δινει)?[^.;]*ιδια\s+(?:υ|v|ταχυτητα)[^.;]*(?:1ης|πρωτης)\s+ταξης/, el: 'Όταν διπλασιάζεται η συγκέντρωση και η ταχύτητα μένει ίδια, η αντίδραση είναι **μηδενικής** τάξης ως προς αυτό το σώμα.', en: 'When the concentration doubles and the rate stays, the order in that substance is **zero**.' },
  { when: /αλκαν/, said: /νερο[^.;]*(?<![+\d])ν\s+mol\s+για\s+καθε\s+mol/, el: 'Ένα αλκάνιο $C_νH_{2ν+2}$ δίνει $ν+1$ mol νερό και ν mol CO₂.', en: 'An alkane $C_nH_{2n+2}$ gives $n+1$ mol of water and n mol of CO₂.' },
];

export function beliefs({ q, lines, put }: Sheet): void {
  for (const l of lines) { const s = scaled(q, l.p); if (s) put(l.i, [s[0], s[1]]); }
  for (const l of lines) for (const b of [...TABLE, ...MORE_BELIEFS]) {
    if (b.when && !b.when.test(q) || b.not?.test(q) || b.unless?.test(l.p) || !(b.said?.test(l.p) || b.wrote?.test(l.s))) continue;
    put(l.i, [b.el, b.en]);
  }
}

/** Numbers of the exercise in the wrong unit or the wrong place, seen by their values. */
export function misread({ q, raw, lines, put }: Sheet): void {
  const gs = givens(raw), of = (k: string) => gs.filter((g) => g.kind === k), at = tight(raw), num = (n: number) => String(n).replace('.', '\\.');
  const cold = [...raw.matchAll(/(-?\d+(?:[.,]\d+)?)\s*(?:°|ο|º)\s*[CΚ]/gu)].map((m) => m[1].replace(',', '.')), hours = gs.filter((g) => g.unit === 'km/h').map((g) => g.raw), minutes = [...raw.matchAll(/(?<![\d.,])(\d+)\s*(?:min|λεπτά|λεπτα)(?!\p{L})/gu)].map((m) => m[1]);
  const turns = Number(/(\d+)\s*(?:ομοιες\s+)?σπειρ/.exec(q)?.[1] ?? NaN), wave = /(?:sin|cos)2\*?π\*?[(\[]?(\d+(?:\.\d+)?)?\*?t/.exec(at), waved = /(?:sin|cos)\(?2\*?π\*?\((\d+(?:\.\d+)?)\*?t/.exec(at);
  const hole = /(\d+(?:[.,]\d+)?)\s*(cm|m)\s*(?:πανω\s+)?απο\s+(?:τον\s+πυθμενα|τη\s+βαση|τον\s+πατο)/u.exec(q), pure = /(?:καθαροτητ\p{L}*|περιεκτικοτητ\p{L}*)\s*(\d+(?:[.,]\d+)?)\s*%/u.exec(q), wv = /(\d+(?:[.,]\d+)?)\s*%\s*(?:κ\.?\s*ο|w\s*\/\s*v)/u.exec(q);
  for (const l of lines) {
    const say = (el: string, en: string) => put(l.i, [el, en]);
    // Wien, Stefan and the rest want kelvin.
    if (/wien|μελαν|stefan|ακτινοβολ/.test(q) && cold.some((c) => Number(c) > 0 && new RegExp(String.raw`[/*]${num(Number(c))}(?![\d.+])`).test(l.s)) && !/\+27[34]|-27[34]/.test(l.s)) say('Στους νόμους της ακτινοβολίας η θερμοκρασία μπαίνει σε **kelvin**: $T=θ+273$.', 'In the laws of radiation the temperature is in **kelvin**: $T=θ+273$.');
    // 90 km/h times seconds.
    if (hours.length && !/km\/h/.test(l.t) && !/3\.6/.test(l.s)) for (const v of hours) if (new RegExp(String.raw`=${num(v)}\*\d+(?:\.\d+)?=\d+(?:\.\d+)?m(?![\p{L}/])`, 'u').test(l.s) && !gs.some((g) => /^(?:h|min)$/.test(g.unit))) say(`Τα ${v} km/h πρέπει πρώτα να γίνουν m/s (διά 3,6), αφού ο χρόνος είναι σε s.`, `${v} km/h must first become m/s (divide by 3.6), because the time is in seconds.`);
    if (/kwh/.test(q + l.p) && minutes.some((m) => new RegExp(String.raw`\*${m}(?:min)?=[\d.]+kWh`).test(l.s) || new RegExp(String.raw`=${m}(?:min)?\*[\d.]+=[\d.]+kWh`).test(l.s))) say('Για να βγουν kWh ο χρόνος μπαίνει σε **ώρες**: διαιρέστε τα λεπτά με το 60.', 'To get kWh the time goes in **hours**: divide the minutes by 60.');
    // A thousand litres to the cubic metre.
    for (const m of level(l.t).matchAll(/(\d+(?:\.\d+)?)\s*(mL|L|cm\^2|cm\^3)\s*=\s*(\d+(?:\.\d+)?)\s*\*\s*10\s*\^\s*\(?\s*(-\d+)\s*\)?\s*(m\^3|m\^2|L)(?![\p{L}\d])/gu)) { const k: Record<string, number> = { 'L m^3': -3, 'mL m^3': -6, 'mL L': -3, 'cm^3 m^3': -6, 'cm^2 m^2': -4 }, e = k[`${m[2]} ${m[5]}`]; if (e !== undefined && !near(Number(m[3]) * 10 ** Number(m[4]), Number(m[1]) * 10 ** e, 1e-6)) say(`Η μετατροπή είναι $1\\text{ ${m[2].replace('^2', '}^2\\text{').replace('^3', '}^3\\text{')}}=10^{${e}}\\text{ ${m[5].replace('^2', '}^2\\text{').replace('^3', '}^3\\text{')}}$.`, `The conversion is $1\\text{ ${m[2].replace('^2', '}^2\\text{').replace('^3', '}^3\\text{')}}=10^{${e}}\\text{ ${m[5].replace('^2', '}^2\\text{').replace('^3', '}^3\\text{')}}$.`); }
    // ημ2π(2t − 5x): ω is 2π·2.
    const f = (waved ?? wave)?.[1], om = /(?<!\p{L})ω=(\d+(?:\.\d+)?)(?:rad|r\/s|$|[;,\s])/u.exec(l.s);
    if (f && om && near(Number(om[1]), Number(f), 1e-9)) say(`Μέσα στο ημίτονο το t πολλαπλασιάζεται με $2π\\cdot${f}$, άρα $ω=${2 * Number(f)}π$ rad/s. Το ${f} είναι η συχνότητα.`, `Inside the sine t is multiplied by $2π\\cdot${f}$, so $ω=${2 * Number(f)}π$ rad/s. ${f} is the frequency.`);
    // The coil and its turns.
    if (turns > 1 && !/σπειρα/.test(l.p) && /(?<!\p{L})E\p{L}*=\|?-?ΔΦ\|?\/Δ?t/u.test(l.s) && !lines.some((z) => z.i <= l.i && (/N\*?[|(ΔΦB]|Φολ/u.test(z.s) || new RegExp(String.raw`(?<![\d.])${turns}(?![\d.])`).test(z.s)))) say(`Το πηνίο έχει ${turns} σπείρες, και κάθε μία δίνει την ίδια τάση: $E=N\\frac{ΔΦ}{Δt}$.`, `The coil has ${turns} turns and each gives the same voltage: $E=N\\frac{ΔΦ}{Δt}$.`);
    // The hole and the free surface.
    if (hole && /τρυπα|οπη/.test(q)) { const d = Number(hole[1].replace(',', '.')) * (hole[2] === 'cm' ? 0.01 : 1), m = /(?<!\p{L})h=(\d+(?:\.\d+)?)(cm|m)?(?![\d*/+-])/u.exec(l.s); if (m && /torricelli|τορικελι|√\(?2/.test(l.p + l.s) && near(Number(m[1]) * (m[2] === 'cm' ? 0.01 : 1), d, 1e-6)) say('Στο θεώρημα Torricelli το h είναι το βάθος της τρύπας από την **ελεύθερη επιφάνεια**, όχι το ύψος της από τον πυθμένα.', 'In Torricelli’s theorem h is the depth of the hole below the **free surface**, not its height above the bottom.'); }
    if (pure && !/w\s*\/\s*[vw]|κ\s*\/\s*[οβ]|χρειαζ|απαιτ|ποσ\p{L}*\s+(?:k?g|γραμμαρια|μαζα)?\s*(?:του\s+|απο\s+το\s+)?(?:δειγμ|ορυκτ|μιγμ)/u.test(q)) { const p = Number(pure[1].replace(',', '.')) / 100; for (const g of of('m')) if (new RegExp(String.raw`=${num(g.raw)}/${num(+p.toFixed(4))}(?![\d.])`).test(l.s)) say('Η καθαρή ουσία είναι **μέρος** του δείγματος: πολλαπλασιάζουμε με το ποσοστό, δεν διαιρούμε.', 'The pure substance is **part** of the sample: multiply by the percentage, do not divide.'); }
    if (wv) { const m = /=(\d+(?:\.\d+)?)\*100\/(\d+(?:\.\d+)?)(?=$|[=;,\s])/.exec(l.s); if (m && near(Number(m[1]), Number(wv[1].replace(',', '.')), 1e-9) && gs.some((g) => /^m?L$/i.test(g.unit) && near(g.raw, Number(m[2]), 1e-9))) say('Η αναλογία μπήκε ανάποδα: στα 100 mL υπάρχουν τόσα g, στα περισσότερα mL υπάρχουν **περισσότερα**.', 'The proportion is the wrong way round: so many grams in 100 mL, and **more** in more mL.'); }
  }
}

const SUB = (t: string) => t.replace(/[₀-₉]/g, (c) => c.normalize('NFKC'));
/** The coefficients of an equation, used on numbers: n(H₂) = 0,2·2/3. And Kc, and an equation turned round. */
export function amounts({ q, raw, lines, put }: Sheet, shares: (t: string) => { left: Map<string, number>; right: Map<string, number> } | null, balanced: (t: string) => Map<string, number> | null): void {
  const own = shares(raw) ?? lines.map((l) => shares(l.t)).find(Boolean) ?? null, eq = balanced(raw) ?? lines.map((l) => balanced(l.t)).find(Boolean) ?? null, mol = new Map<string, number>();
  const asked = raw.split(/ΔH_?\{?\d?\}?\s*=|\(\d\)/u).map(shares).filter((z) => z !== null), same = (a: Map<string, number>, b: Map<string, number>) => a.size === b.size && [...a.keys()].every((k) => b.has(k));
  const turnedRound = (t: string) => { const m = shares(t); return m !== null && asked.some((g) => same(m.left, g.right) && same(m.right, g.left)); };
  for (const l of lines) {
    const say = (el: string, en: string) => put(l.i, [el, en]), t = SUB(l.t).replace(/\\(?:mathrm|text)\s*\{([^{}]*)\}/g, '$1').replace(/_\{?(\d+)\}?/g, '$1').replace(/[⁺⁻²³⁴]+/g, '').replace(/\^\{?[\d+-]+\}?(?=\s*\))/g, '').replace(/(?<=[A-Za-z\d])\d?[+-](?=\))/g, '');
    for (const m of t.matchAll(/(?<!\p{L})n_?\s*\(\s*([A-Z][A-Za-z\d()]*?)\s*\)\s*=\s*([^=;,]+(?:=[^=;,]+)*)/gu)) {
      const sides = m[2].split('=').map((z) => numeral(level(z)) ?? null), v = sides.map((z) => z?.raw).filter((z): z is number => z !== undefined).pop();
      if (v === undefined || !(v > 0)) continue;
      const mine = m[1], x = eq?.get(mine), first = m[2].split('=')[0];
      if (eq && x && !mol.has(mine)) for (const [other, n] of mol) {
        const y = eq.get(other);
        // Only a line that goes from the one to the other: the same number, times or over a small whole one.
        const lead = level(first).replace(/\s+/g, ''), nstr = String(+n.toPrecision(4)).replace('.', '\\.');
        if (!y || !new RegExp(String.raw`^(?:\(?\d+(?:/\d+)?\)?\*)?\(?${nstr}\)?(?:[*/]\(?\d+(?:/\d+)?\)?(?:/\d+)?)?(?:mol)?$`).test(lead)) continue;
        const right = n * x / y;
        if (!near(v, right, 0.02) && [n * y / x, n].some((z) => near(v, z, 0.02))) say(`Οι συντελεστές της αντίδρασης δίνουν ${x} mol ${mine} για κάθε ${y} mol ${other}: πολλαπλασιάστε με $\\frac{${x}}{${y}}$.`, `The coefficients give ${x} mol ${mine} for every ${y} mol ${other}: multiply by $\\frac{${x}}{${y}}$.`);
      }
      if (!mol.has(mine)) mol.set(mine, v);
    }
    // Kc with its powers, products above.
    const K = own ? /K_?\{?c\}?\s*=\s*(.+)$/u.exec(t.replace(/\\frac\s*\{((?:[^{}]|\{[^{}]*\})*)\}\s*\{((?:[^{}]|\{[^{}]*\})*)\}/g, '($1)/($2)').replace(/\$/g, '')) : null;
    if (own && K) {
      const [top, low] = K[1].split('=')[0].replace(/\]\s*\)?\s*\/\s*\(?\s*\[/, ']¦[').split('¦'), read = (s: string | undefined) => { const out = new Map<string, number>(); for (const z of (s ?? '').matchAll(/\[\s*([A-Z][A-Za-z\d()]*)\s*\]\s*(?:\^\s*\{?\(?\s*(\d)|([²³⁴]))?/gu)) out.set(z[1], Number((z[2] ?? z[3] ?? '1').normalize('NFKC'))); return out; };
      const [a, b] = [read(top), read(low)], src = K[1].split('=')[0], pow = (s: string): number => { const m = new RegExp(String.raw`\[\s*${s.replace(/[()]/g, '\\$&')}\s*\]\s*(?:\^\s*\{?\(?\s*(\d)|([²³⁴]))?`, 'u').exec(SUP(l.t, src)); return m ? Number((m[1] ?? m[2] ?? '1').normalize('NFKC')) : 0; };
      if (a.size && b.size && /\[/.test(src)) {
        const all = [...own.right, ...own.left], there = all.filter(([s]) => a.has(s) || b.has(s));
        if (there.length === all.length || there.length >= 2 && !/\(\s*(?:s|l)\s*\)/.test(raw)) {
          if ([...a.keys()].every((s) => own.left.has(s)) && [...b.keys()].every((s) => own.right.has(s))) say('Στη σταθερά ισορροπίας τα **προϊόντα** μπαίνουν στον αριθμητή.', 'In the equilibrium constant the **products** go above.');
          else if ([...a.keys()].every((s) => own.right.has(s)) && [...b.keys()].every((s) => own.left.has(s)) && there.some(([s, n]) => pow(s) !== n)) say('Κάθε συγκέντρωση υψώνεται στον **συντελεστή** της: $K_c=\\frac{[Γ]^γ[Δ]^δ}{[Α]^α[Β]^β}$.', 'Each concentration is raised to its **coefficient**: $K_c=\\frac{[C]^c[D]^d}{[A]^a[B]^b}$.');
        }
      }
    }
    // A reaction turned round keeps the size of ΔH and changes its sign.
    const back = turnedRound(l.t) || /αντιστρεφ/.test(l.p) && !shares(l.t) || !shares(l.t) && turnedRound(lines.find((z) => z.i === l.i - 1)?.t ?? ''), dh = /ΔH_?\{?\d?'?\}?\s*'?\s*=\s*([-+]?\s*\d+(?:[.,]\d+)?)\s*kJ/u.exec(SUB(l.t).replace(/[−–]/g, '-'));
    if (back && dh && !/αλλαζ|πολλαπλ|διπλασ/.test(l.p)) { const v = Number(dh[1].replace(/\s/g, '').replace(',', '.')), given = [...SUB(raw).replace(/[−–]/g, '-').matchAll(/ΔH_?\{?\d?\}?\s*=\s*([-+]?\s*\d+(?:[.,]\d+)?)/gu)].map((m) => Number(m[1].replace(/\s/g, '').replace(',', '.'))); if (given.includes(v) && !given.includes(-v)) say('Όταν μια αντίδραση αντιστρέφεται, η ΔH **αλλάζει πρόσημο**.', 'When a reaction is turned round, its ΔH **changes sign**.'); }
    // q = n·ΔH, where ΔH is for two moles.
    const heat = /(?<!\p{L})[qQ]\p{L}*\s*=\s*n\s*[·*]?\s*\|?\s*ΔH\s*\|?/u.exec(l.t), made = /(?:παραγ\p{L}*|καιγ\p{L}*|καυση|σχηματιζ\p{L}*|αντιδρ\p{L}*|διασπ\p{L}*)[^.;]*?\d+(?:[.,]\d+)?\s*(?:g|mol|l)\s+([a-z][a-z\d]*)/u.exec(q.replace(/[₀-₉]/g, (c) => c.normalize('NFKC')));
    if (heat && made && own) { const s = [...own.left, ...own.right].find(([z]) => z.toLowerCase() === made[1]); if (s && s[1] > 1 && /ΔH/.test(raw)) say(`Η ΔH που δίνεται είναι για ${s[1]} mol ${s[0]}, όπως γράφεται η αντίδραση: $q=\\frac{n}{${s[1]}}\\,ΔH$.`, `The given ΔH is for ${s[1]} mol of ${s[0]}, as the equation is written: $q=\\frac{n}{${s[1]}}\\,ΔH$.`); }
  }
}
/** The same place of the line with its raised numbers still in it. */
const SUP = (t: string, _src: string): string => SUB(t).replace(/\\(?:mathrm|text)\s*\{([^{}]*)\}/g, '$1').replace(/_\{?(\d+)\}?/g, '$1');

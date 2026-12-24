/** Άλγεβρα Β΄ Λυκείου (Γενικής Παιδείας), in the form of the exams inside the school: written by us, every answer worked out from the numbers in the question. */
import { S, choice, co, coPlus, formula, frac, list, nt, num, plus, set, type Maker, type Statement } from '../kit';
import { firstTheme, proofSingles, type Proof } from './theme1';

const T = String.raw;
const at = (p: string) => `2413/${p}`;
/** « + 3» typed without spaces, for the answers the app compares. */
const p0 = (v: number) => plus(v).replace(/ /g, '').replace('{,}', '.');
/** A multiple of π: 5π/6. */
const pi = (a: number, b: number) => { const f = frac(a, b); return f === '0' ? '0' : f === '1' ? T`\pi` : f === '-1' ? T`-\pi` : /frac/.test(f) ? f.replace(/\\frac\{(\d+)\}/, (_, k) => T`\frac{${k === '1' ? '' : k}\pi}`) : T`${f}\pi`; };

/* ---------- Θέμα 1 ---------- */

const PROOFS: Proof[] = [
  { id: 'proof-1', at: at('2.1'), ask: T`Να αποδείξετε ότι η συνάρτηση $f(x) = \alpha x + \beta$ είναι γνησίως αύξουσα στο $\mathbb{R}$ όταν $\alpha > 0$ και γνησίως φθίνουσα όταν $\alpha < 0$.`,
    criteria: [[T`Παίρνει $x_1, x_2 \in \mathbb{R}$ με $x_1 < x_2$`, 3], [T`Αν $\alpha > 0$: $\alpha x_1 < \alpha x_2$, άρα $\alpha x_1 + \beta < \alpha x_2 + \beta$, δηλαδή $f(x_1) < f(x_2)$`, 6], [T`Αν $\alpha < 0$: $\alpha x_1 > \alpha x_2$, άρα $f(x_1) > f(x_2)$`, 6]] },
  { id: 'proof-2', at: at('3.2'), ask: T`Να αποδείξετε ότι για κάθε γωνία $\omega$ ισχύει $\eta\mu^2\omega + \sigma\upsilon\nu^2\omega = 1$.`,
    criteria: [[T`Θεωρεί το σημείο $M(x, y)$ στο οποίο η τελική πλευρά της $\omega$ τέμνει τον τριγωνομετρικό κύκλο: $x = \sigma\upsilon\nu\omega$, $y = \eta\mu\omega$`, 5], [T`$(OM) = 1$, άρα $(OM)^2 = |x|^2 + |y|^2 = x^2 + y^2 = 1$`, 6], [T`Αντικαθιστά και καταλήγει στην ταυτότητα`, 4]] },
  { id: 'proof-3', at: at('3.2'), ask: T`Να αποδείξετε ότι, όταν ορίζονται η εφαπτομένη και η συνεφαπτομένη της γωνίας $\omega$, ισχύει $\varepsilon\varphi\omega = \frac{\eta\mu\omega}{\sigma\upsilon\nu\omega}$ και $\varepsilon\varphi\omega \cdot \sigma\varphi\omega = 1$.`,
    criteria: [[T`Με το σημείο $M(x, y)$ του τριγωνομετρικού κύκλου: $x = \sigma\upsilon\nu\omega$, $y = \eta\mu\omega$ και $\varepsilon\varphi\omega = \frac{y}{x}$, $\sigma\varphi\omega = \frac{x}{y}$`, 5], [T`$\varepsilon\varphi\omega = \frac{y}{x} = \frac{\eta\mu\omega}{\sigma\upsilon\nu\omega}$`, 5], [T`$\varepsilon\varphi\omega \cdot \sigma\varphi\omega = \frac{\eta\mu\omega}{\sigma\upsilon\nu\omega} \cdot \frac{\sigma\upsilon\nu\omega}{\eta\mu\omega} = 1$`, 5]] },
  { id: 'proof-4', at: at('3.2'), ask: T`Να αποδείξετε ότι $\eta\mu^4\omega + \sigma\upsilon\nu^4\omega = 1 - 2\eta\mu^2\omega\,\sigma\upsilon\nu^2\omega$.`,
    criteria: [[T`Γράφει $\eta\mu^4\omega + \sigma\upsilon\nu^4\omega = (\eta\mu^2\omega)^2 + (\sigma\upsilon\nu^2\omega)^2$`, 4], [T`$= (\eta\mu^2\omega + \sigma\upsilon\nu^2\omega)^2 - 2\eta\mu^2\omega\,\sigma\upsilon\nu^2\omega$`, 7], [T`Χρησιμοποιεί την $\eta\mu^2\omega + \sigma\upsilon\nu^2\omega = 1$ και καταλήγει`, 4]] },
  { id: 'proof-5', at: at('3.3'), ask: T`Με τη βοήθεια του τριγωνομετρικού κύκλου, να αποδείξετε ότι $\eta\mu(180^\circ - \omega) = \eta\mu\omega$ και $\sigma\upsilon\nu(180^\circ - \omega) = -\sigma\upsilon\nu\omega$.`,
    criteria: [[T`Οι τελικές πλευρές των γωνιών $\omega$ και $180^\circ - \omega$ τέμνουν τον τριγωνομετρικό κύκλο σε σημεία $M, M'$ συμμετρικά ως προς τον άξονα $y'y$`, 6], [T`Τα $M, M'$ έχουν ίδια τεταγμένη και αντίθετες τετμημένες`, 5], [T`Τεταγμένη είναι το ημίτονο και τετμημένη το συνημίτονο: καταλήγει στους τύπους`, 4]] },
  { id: 'proof-6', at: at('3.3'), ask: T`Με τη βοήθεια του τριγωνομετρικού κύκλου, να αποδείξετε ότι $\sigma\upsilon\nu(-\omega) = \sigma\upsilon\nu\omega$ και $\eta\mu(-\omega) = -\eta\mu\omega$.`,
    criteria: [[T`Οι τελικές πλευρές των γωνιών $\omega$ και $-\omega$ τέμνουν τον τριγωνομετρικό κύκλο σε σημεία $M, M'$ συμμετρικά ως προς τον άξονα $x'x$`, 6], [T`Τα $M, M'$ έχουν ίδια τετμημένη και αντίθετες τεταγμένες`, 5], [T`Τετμημένη είναι το συνημίτονο και τεταγμένη το ημίτονο: καταλήγει στους τύπους`, 4]] },
  { id: 'proof-7', at: at('4.2'), ask: T`Να αποδείξετε ότι το υπόλοιπο της διαίρεσης ενός πολυωνύμου $P(x)$ με το $x - \rho$ είναι $\upsilon = P(\rho)$.`,
    criteria: [[T`Γράφει την ταυτότητα της διαίρεσης: $P(x) = (x - \rho)\pi(x) + \upsilon(x)$`, 5], [T`Εξηγεί ότι το υπόλοιπο είναι σταθερό πολυώνυμο $\upsilon$, επειδή ο διαιρέτης είναι 1ου βαθμού`, 5], [T`Για $x = \rho$: $P(\rho) = 0 \cdot \pi(\rho) + \upsilon = \upsilon$`, 5]] },
  { id: 'proof-8', at: at('4.2'), ask: T`Να αποδείξετε ότι ένα πολυώνυμο $P(x)$ έχει παράγοντα το $x - \rho$ αν και μόνο αν το $\rho$ είναι ρίζα του $P(x)$.`,
    criteria: [[T`Αν το $x - \rho$ είναι παράγοντας: $P(x) = (x - \rho)\pi(x)$`, 4], [T`Για $x = \rho$: $P(\rho) = 0$, άρα το $\rho$ είναι ρίζα`, 4], [T`Αντίστροφα, αν $P(\rho) = 0$, το υπόλοιπο της διαίρεσης με το $x - \rho$ είναι $\upsilon = P(\rho) = 0$`, 4], [T`Άρα $P(x) = (x - \rho)\pi(x)$, δηλαδή το $x - \rho$ είναι παράγοντας`, 3]] },
  { id: 'proof-9', at: at('4.3'), ask: T`Δίνεται η πολυωνυμική εξίσωση $\alpha_{\nu}x^{\nu} + \alpha_{\nu-1}x^{\nu-1} + \dots + \alpha_1 x + \alpha_0 = 0$ με ακέραιους συντελεστές. Να αποδείξετε ότι, αν ο ακέραιος $\rho \neq 0$ είναι ρίζα της, τότε ο $\rho$ είναι διαιρέτης του σταθερού όρου $\alpha_0$.`,
    criteria: [[T`Αφού ο $\rho$ είναι ρίζα: $\alpha_{\nu}\rho^{\nu} + \dots + \alpha_1\rho + \alpha_0 = 0$`, 4], [T`Λύνει ως προς $\alpha_0$ και βγάζει κοινό παράγοντα: $\alpha_0 = \rho(-\alpha_{\nu}\rho^{\nu-1} - \dots - \alpha_1)$`, 6], [T`Η παρένθεση είναι ακέραιος, αφού $\rho$ και συντελεστές είναι ακέραιοι, άρα ο $\rho$ διαιρεί τον $\alpha_0$`, 5]] },
  { id: 'proof-10', at: at('5.2'), ask: T`Αν $\alpha > 0$ με $\alpha \neq 1$ και $\theta_1, \theta_2 > 0$, να αποδείξετε ότι $\log_{\alpha}(\theta_1\theta_2) = \log_{\alpha}\theta_1 + \log_{\alpha}\theta_2$.`,
    criteria: [[T`Θέτει $\log_{\alpha}\theta_1 = x_1$ και $\log_{\alpha}\theta_2 = x_2$, άρα $\alpha^{x_1} = \theta_1$ και $\alpha^{x_2} = \theta_2$`, 6], [T`Πολλαπλασιάζει: $\alpha^{x_1 + x_2} = \theta_1\theta_2$`, 5], [T`Από τον ορισμό: $\log_{\alpha}(\theta_1\theta_2) = x_1 + x_2 = \log_{\alpha}\theta_1 + \log_{\alpha}\theta_2$`, 4]] },
  { id: 'proof-11', at: at('5.2'), ask: T`Αν $\alpha > 0$ με $\alpha \neq 1$, $\theta > 0$ και $\kappa \in \mathbb{R}$, να αποδείξετε ότι $\log_{\alpha}\theta^{\kappa} = \kappa\log_{\alpha}\theta$.`,
    criteria: [[T`Θέτει $\log_{\alpha}\theta = x$, άρα $\alpha^x = \theta$`, 5], [T`Υψώνει στην $\kappa$: $\alpha^{\kappa x} = \theta^{\kappa}$`, 6], [T`Από τον ορισμό: $\log_{\alpha}\theta^{\kappa} = \kappa x = \kappa\log_{\alpha}\theta$`, 4]] },
];

export const ALGEBRA_B_TF: Statement[] = [
  S(at('1.1'), true, T`Αν δύο ευθείες είναι παράλληλες και δεν ταυτίζονται, το σύστημα των εξισώσεών τους είναι αδύνατο.`, 'Δεν έχουν κοινό σημείο.'),
  S(at('1.1'), false, T`Ένα γραμμικό σύστημα δύο εξισώσεων με δύο αγνώστους μπορεί να έχει ακριβώς δύο λύσεις.`, 'Έχει μία λύση, καμία ή άπειρες, όσα και τα κοινά σημεία δύο ευθειών.'),
  S(at('1.1'), true, T`Η εξίσωση $\alpha x + \beta y = \gamma$ με $\alpha \neq 0$ ή $\beta \neq 0$ παριστάνει ευθεία.`, 'Έτσι ορίζεται η γραμμική εξίσωση.'),
  S(at('1.1'), false, T`Το σύστημα $x + y = 2$ και $2x + 2y = 5$ έχει άπειρες λύσεις.`, T`Η πρώτη δίνει $2x + 2y = 4$, άρα το σύστημα είναι αδύνατο.`),
  S(at('2.1'), true, T`Αν μια συνάρτηση είναι γνησίως αύξουσα στο $\Delta$ και $x_1, x_2 \in \Delta$ με $f(x_1) < f(x_2)$, τότε $x_1 < x_2$.`, T`Αν ήταν $x_1 \ge x_2$, θα είχαμε $f(x_1) \ge f(x_2)$.`),
  S(at('2.1'), false, T`Η γραφική παράσταση μιας άρτιας συνάρτησης έχει κέντρο συμμετρίας την αρχή των αξόνων.`, T`Έχει άξονα συμμετρίας τον $y'y$. Κέντρο συμμετρίας το $O$ έχουν οι περιττές.`),
  S(at('2.1'), true, T`Αν μια περιττή συνάρτηση ορίζεται στο $0$, τότε $f(0) = 0$.`, T`$f(-0) = -f(0)$, άρα $2f(0) = 0$.`),
  S(at('2.1'), false, T`Κάθε συνάρτηση είναι ή άρτια ή περιττή.`, T`Π.χ. η $f(x) = x + 1$ δεν είναι ούτε άρτια ούτε περιττή.`),
  S(at('2.1'), true, T`Μια συνάρτηση γνησίως φθίνουσα στο $\mathbb{R}$ τέμνει τον άξονα $x'x$ το πολύ σε ένα σημείο.`, 'Διαφορετικές τετμημένες δίνουν διαφορετικές τιμές.'),
  S(at('2.2'), false, T`Η γραφική παράσταση της $g(x) = \varphi(x - 3)$ προκύπτει από της $\varphi$ με μετατόπιση $3$ μονάδες προς τα αριστερά.`, T`Προς τα δεξιά. Αριστερά μετακινεί η $\varphi(x + 3)$.`),
  S(at('2.2'), true, T`Η γραφική παράσταση της $g(x) = \varphi(x) - 2$ προκύπτει από της $\varphi$ με μετατόπιση $2$ μονάδες προς τα κάτω.`, T`Κάθε τεταγμένη μικραίνει κατά $2$.`),
  S(at('2.2'), true, T`Αν μια συνάρτηση $\varphi$ έχει μέγιστο το $5$, τότε η $g(x) = \varphi(x) + 1$ έχει μέγιστο το $6$.`, T`Όλες οι τιμές μεγαλώνουν κατά $1$.`),
  S(at('2.2'), false, T`Αν η $\varphi$ είναι άρτια, τότε και η $g(x) = \varphi(x - 1)$ είναι πάντα άρτια.`, T`Π.χ. $\varphi(x) = x^2$: η $(x - 1)^2$ έχει άξονα συμμετρίας την $x = 1$.`),
  S(at('3.1'), true, T`Για κάθε γωνία $\omega$ ισχύει $-1 \le \sigma\upsilon\nu\omega \le 1$.`, 'Είναι τετμημένη σημείου του τριγωνομετρικού κύκλου.'),
  S(at('3.1'), false, T`Υπάρχει γωνία $\omega$ με $\eta\mu\omega = 1{,}2$.`, T`Το ημίτονο δεν ξεπερνά το $1$.`),
  S(at('3.1'), false, T`Αν μια γωνία $\omega$ έχει την τελική πλευρά της στο 2ο τεταρτημόριο, τότε $\varepsilon\varphi\omega > 0$.`, 'Εκεί το ημίτονο είναι θετικό και το συνημίτονο αρνητικό, άρα η εφαπτομένη είναι αρνητική.'),
  S(at('3.1'), true, T`$\eta\mu(360^\circ\kappa + \omega) = \eta\mu\omega$ για κάθε ακέραιο $\kappa$.`, 'Οι δύο γωνίες έχουν την ίδια τελική πλευρά.'),
  S(at('3.2'), false, T`Υπάρχει γωνία $\omega$ με $\eta\mu\omega = 1$ και $\sigma\upsilon\nu\omega = 1$.`, T`Θα ήταν $\eta\mu^2\omega + \sigma\upsilon\nu^2\omega = 2$.`),
  S(at('3.2'), true, T`$\eta\mu^2 35^\circ + \sigma\upsilon\nu^2 35^\circ = 1$`, 'Ισχύει για κάθε γωνία.'),
  S(at('3.2'), false, T`Για κάθε γωνία $\omega$ ισχύει $\eta\mu\omega = \sqrt{1 - \sigma\upsilon\nu^2\omega}$.`, T`Μπορεί να είναι και αρνητικό: $\eta\mu\omega = \pm\sqrt{1 - \sigma\upsilon\nu^2\omega}$.`),
  S(at('3.2'), true, T`Όταν ορίζεται η $\varepsilon\varphi\omega$, ισχύει $\sigma\upsilon\nu^2\omega = \frac{1}{1 + \varepsilon\varphi^2\omega}$.`, 'Είναι ταυτότητα του βιβλίου.'),
  S(at('3.3'), true, T`$\eta\mu(90^\circ - \omega) = \sigma\upsilon\nu\omega$`, 'Συμπληρωματικές γωνίες: το ημίτονο της μιας είναι συνημίτονο της άλλης.'),
  S(at('3.3'), false, T`$\sigma\upsilon\nu(180^\circ + \omega) = \sigma\upsilon\nu\omega$`, T`Τα σημεία είναι συμμετρικά ως προς το $O$: $\sigma\upsilon\nu(180^\circ + \omega) = -\sigma\upsilon\nu\omega$.`),
  S(at('3.3'), true, T`$\varepsilon\varphi(180^\circ + \omega) = \varepsilon\varphi\omega$, όταν ορίζεται.`, 'Αλλάζουν πρόσημο και το ημίτονο και το συνημίτονο.'),
  S(at('3.3'), false, T`$\eta\mu(-30^\circ) = \frac{1}{2}$`, T`$\eta\mu(-30^\circ) = -\eta\mu 30^\circ = -\frac{1}{2}$.`),
  S(at('3.4'), true, T`Η συνάρτηση $f(x) = \sigma\upsilon\nu x$ είναι άρτια.`, T`$\sigma\upsilon\nu(-x) = \sigma\upsilon\nu x$.`),
  S(at('3.4'), false, T`Η συνάρτηση $f(x) = \eta\mu x$ είναι γνησίως αύξουσα στο $[0, \pi]$.`, T`Είναι γνησίως αύξουσα στο $\left[0, \frac{\pi}{2}\right]$ και γνησίως φθίνουσα στο $\left[\frac{\pi}{2}, \pi\right]$.`),
  S(at('3.4'), false, T`Η περίοδος της $f(x) = \eta\mu(2x)$ είναι $4\pi$.`, T`$\frac{2\pi}{2} = \pi$.`),
  S(at('3.4'), true, T`Η συνάρτηση $f(x) = \varepsilon\varphi x$ έχει περίοδο $\pi$.`, T`$\varepsilon\varphi(x + \pi) = \varepsilon\varphi x$.`),
  S(at('3.5'), true, T`Οι λύσεις της $\sigma\upsilon\nu x = \sigma\upsilon\nu\theta$ είναι $x = 2\kappa\pi \pm \theta$, $\kappa \in \mathbb{Z}$.`, 'Τα δύο σημεία του κύκλου με την ίδια τετμημένη.'),
  S(at('3.5'), false, T`Οι λύσεις της $\eta\mu x = \eta\mu\theta$ είναι μόνο οι $x = 2\kappa\pi + \theta$, $\kappa \in \mathbb{Z}$.`, T`Είναι και οι $x = 2\kappa\pi + \pi - \theta$.`),
  S(at('3.5'), false, T`Η εξίσωση $\sigma\upsilon\nu x = 2$ έχει άπειρες λύσεις.`, T`Είναι αδύνατη, γιατί $\sigma\upsilon\nu x \le 1$.`),
  S(at('3.5'), true, T`Οι λύσεις της $\varepsilon\varphi x = 1$ είναι $x = \kappa\pi + \frac{\pi}{4}$, $\kappa \in \mathbb{Z}$.`, T`$\varepsilon\varphi\frac{\pi}{4} = 1$ και η περίοδος είναι $\pi$.`),
  S(at('4.1'), false, T`Το μηδενικό πολυώνυμο έχει βαθμό $0$.`, 'Για το μηδενικό πολυώνυμο δεν ορίζεται βαθμός.'),
  S(at('4.1'), true, T`Ο βαθμός του γινομένου δύο μη μηδενικών πολυωνύμων είναι ίσος με το άθροισμα των βαθμών τους.`, 'Το γινόμενο των μεγιστοβάθμιων όρων δεν μηδενίζεται.'),
  S(at('4.1'), false, T`Το άθροισμα δύο πολυωνύμων 3ου βαθμού είναι πάντα πολυώνυμο 3ου βαθμού.`, T`Π.χ. $x^3 + (-x^3 + x) = x$.`),
  S(at('4.1'), true, T`Αν το $\rho$ είναι ρίζα του $P(x)$, τότε $P(\rho) = 0$.`, 'Είναι ο ορισμός της ρίζας.'),
  S(at('4.2'), false, T`Αν διαιρέσουμε ένα πολυώνυμο με το $x^2 + 1$, το υπόλοιπο μπορεί να είναι 2ου βαθμού.`, 'Το υπόλοιπο είναι μηδέν ή έχει βαθμό μικρότερο από τον διαιρέτη.'),
  S(at('4.2'), true, T`Το υπόλοιπο της διαίρεσης του $P(x)$ με το $x + 2$ είναι $P(-2)$.`, T`$x + 2 = x - (-2)$.`),
  S(at('4.2'), true, T`Αν $P(3) = 0$, τότε το $x - 3$ είναι παράγοντας του $P(x)$.`, 'Το υπόλοιπο της διαίρεσης είναι μηδέν.'),
  S(at('4.2'), false, T`Το υπόλοιπο της διαίρεσης του $x^3 - 1$ με το $x - 2$ είναι $0$.`, T`$P(2) = 8 - 1 = 7$.`),
  S(at('4.3'), true, T`Οι πιθανές ακέραιες ρίζες της $x^3 - 4x + 3 = 0$ είναι οι $\pm 1, \pm 3$.`, T`Οι διαιρέτες του σταθερού όρου $3$.`),
  S(at('4.3'), false, T`Κάθε διαιρέτης του σταθερού όρου ενός πολυωνύμου με ακέραιους συντελεστές είναι ρίζα του.`, 'Είναι μόνο πιθανή ρίζα· πρέπει να τη δοκιμάσουμε.'),
  S(at('4.3'), false, T`Η εξίσωση $x^3 = x$ έχει μοναδική λύση την $x = 1$.`, T`$x(x - 1)(x + 1) = 0$: λύσεις $-1, 0, 1$.`),
  S(at('4.3'), true, T`Η ανίσωση $(x - 1)(x^2 + 1) > 0$ έχει λύσεις τα $x > 1$.`, T`$x^2 + 1 > 0$ για κάθε $x$.`),
  S(at('4.4'), false, T`Όταν υψώνουμε και τα δύο μέλη μιας εξίσωσης στο τετράγωνο, οι λύσεις μένουν πάντα οι ίδιες.`, T`Μπορεί να εμφανιστούν και άλλες. Π.χ. $x = -1 \Rightarrow x^2 = 1$. Γι' αυτό κάνουμε επαλήθευση.`),
  S(at('4.4'), true, T`Η εξίσωση $\sqrt{x} = -2$ είναι αδύνατη.`, 'Η τετραγωνική ρίζα δεν είναι ποτέ αρνητική.'),
  S(at('4.4'), true, T`Για $B(x) \neq 0$ ισχύει $\frac{A(x)}{B(x)} > 0 \Leftrightarrow A(x) \cdot B(x) > 0$.`, 'Πηλίκο και γινόμενο έχουν το ίδιο πρόσημο.'),
  S(at('4.4'), false, T`Η εξίσωση $\frac{x^2 - 1}{x - 1} = 0$ έχει λύσεις τις $x = 1$ και $x = -1$.`, T`Για $x = 1$ μηδενίζεται ο παρονομαστής. Λύση είναι μόνο η $-1$.`),
  S(at('5.1'), true, T`Για κάθε $x \in \mathbb{R}$ ισχύει $2^x > 0$.`, T`Το σύνολο τιμών της εκθετικής είναι το $(0, +\infty)$.`),
  S(at('5.1'), false, T`Η συνάρτηση $f(x) = \left(\frac{1}{3}\right)^x$ είναι γνησίως αύξουσα.`, T`Η βάση είναι ανάμεσα στο $0$ και στο $1$, άρα είναι γνησίως φθίνουσα.`),
  S(at('5.1'), true, T`Η γραφική παράσταση της $f(x) = \alpha^x$, με $0 < \alpha \neq 1$, περνά από το σημείο $(0, 1)$.`, T`$\alpha^0 = 1$.`),
  S(at('5.1'), false, T`$\left(\frac{1}{2}\right)^x > \left(\frac{1}{2}\right)^3 \Leftrightarrow x > 3$`, T`Η συνάρτηση είναι γνησίως φθίνουσα, άρα $x < 3$.`),
  S(at('5.2'), false, T`Για $\theta_1, \theta_2 > 0$ ισχύει $\log(\theta_1 + \theta_2) = \log\theta_1 + \log\theta_2$.`, T`Το άθροισμα λογαρίθμων είναι ο λογάριθμος του γινομένου: $\log(\theta_1\theta_2)$.`),
  S(at('5.2'), true, T`$\ln e^5 = 5$`, T`Ο εκθέτης στον οποίο υψώνουμε το $e$ για να βρούμε $e^5$.`),
  S(at('5.2'), true, T`$10^{\log 7} = 7$`, T`Από τον ορισμό: $\alpha^{\log_{\alpha}\theta} = \theta$.`),
  S(at('5.2'), false, T`$\frac{\log 8}{\log 2} = \log 4$`, T`$\log 8 = 3\log 2$, άρα το πηλίκο είναι $3$. Ισχύει $\log 8 - \log 2 = \log 4$.`),
  S(at('5.3'), false, T`Το πεδίο ορισμού της $f(x) = \ln x$ είναι το $[0, +\infty)$.`, T`Το $\ln 0$ δεν ορίζεται: $(0, +\infty)$.`),
  S(at('5.3'), true, T`Αν $0 < x < 1$, τότε $\log x < 0$.`, T`Η $\log x$ είναι γνησίως αύξουσα και $\log 1 = 0$.`),
  S(at('5.3'), true, T`Οι γραφικές παραστάσεις των $y = \ln x$ και $y = e^x$ είναι συμμετρικές ως προς την ευθεία $y = x$.`, T`$\ln x = y \Leftrightarrow e^y = x$.`),
  S(at('5.3'), false, T`Οι συναρτήσεις $f(x) = \ln x^2$ και $g(x) = 2\ln x$ έχουν το ίδιο πεδίο ορισμού.`, T`Η $f$ ορίζεται για κάθε $x \neq 0$, η $g$ μόνο για $x > 0$.`),
];

/* ---------- Θέμα 2: application ---------- */

const system2: Maker = {
  id: 'algB-2-system', marks: 25, at: [at('1.1')],
  make: (r) => {
    const x = r.pick([-2, -1, 1, 2, 3, 4]), y = r.pick([-3, -1, 1, 2, 5].filter((v) => v !== x)), a = r.int(2, 4), b = r.pick([1, 3]), k = r.pick([2, 3]);
    const c1 = a * x + b * y, c2 = x - 2 * y, l = r.int(2, 5);
    return {
      stem: T`Δίνεται το σύστημα $\begin{cases} ${co(a, 'x')} + ${co(b, 'y')} = ${c1} \\ x - 2y = ${c2} \end{cases}$`,
      items: [
        num({ at: at('1.1'), marks: 7, ask: T`Να λύσετε το σύστημα. Ποια είναι η τιμή του $x$;`, label: 'x =', v: x, how: T`Από τη δεύτερη $x = 2y${plus(c2)}$ και αντικαθιστούμε στην πρώτη.`, slips: [[y, T`Αυτή είναι η τιμή του $y$.`]] }),
        num({ at: at('1.1'), marks: 5, ask: T`Ποια είναι η τιμή του $y$;`, label: 'y =', v: y, slips: [[x, T`Αυτή είναι η τιμή του $x$.`], [c1 - a * c2, T`Μένει η διαίρεση με τον συντελεστή του $y$, το $${2 * a + b}$.`], [(c1 - a * c2) / (b - 2 * a), T`Από τη δεύτερη εξίσωση βγαίνει $x = 2y${plus(c2)}$: το $-2y$ περνά στο άλλο μέλος ως $+2y$.`]] }),
        num({ at: at('1.1'), marks: 6, ask: T`Η ευθεία $x + ${k}y = \mu$ περνά από το κοινό σημείο των δύο ευθειών του συστήματος. Να βρείτε το $\mu$.`, label: 'μ =', v: x + k * y, how: T`Βάζουμε τη λύση στην εξίσωση.`, slips: [[k * x + y, T`Το $${k}$ πολλαπλασιάζει το $y$, όχι το $x$.`], [x + y, T`Λείπει ο συντελεστής $${k}$ του $y$.`], [x - k * y, T`Οι δύο όροι προστίθενται: $\mu = x + ${k}y$.`]] }),
        num({ at: at('1.1'), marks: 7, ask: T`Για ποια τιμή του $\lambda$ το σύστημα $\begin{cases} x - 2y = ${c2} \\ ${l}x + \lambda y = ${l * c2 + 1} \end{cases}$ είναι αδύνατο;`, label: 'λ =', v: -2 * l, how: T`Πολλαπλασιάζουμε την πρώτη με $${l}$: $${l}x - ${2 * l}y = ${l * c2}$. Για $\lambda = -${2 * l}$ οι ευθείες είναι παράλληλες.`, slips: [[2 * l, T`Ο συντελεστής του $y$ στην πρώτη εξίσωση είναι $-2$, με μείον: $\lambda = ${l} \cdot (-2)$.`], [-2, T`Ο συντελεστής του $x$ πολλαπλασιάστηκε με $${l}$. Για να είναι παράλληλες οι ευθείες, πρέπει να πολλαπλασιαστεί με $${l}$ και του $y$.`], [-l / 2, T`Οι συντελεστές πρέπει να είναι ανάλογοι: $\frac{${l}}{1} = \frac{\lambda}{-2}$.`]] }),
      ],
    };
  },
};
const mono2: Maker = {
  id: 'algB-2-monotone', marks: 25, at: [at('2.1')],
  make: (r) => {
    const a = r.pick([-3, -2, 1, 2, 3]), b = r.pick([-4, -1, 2, 5]), k = r.int(2, 5), c = r.int(1, 4), d = r.int(5, 9);
    return {
      stem: T`Δίνονται οι συναρτήσεις $f(x) = (x${plus(-a)})^2${plus(b)}$ και $g(x) = x^3 + ${k}x$ με πεδίο ορισμού το $\mathbb{R}$.`,
      items: [
        num({ at: at('2.1'), marks: 6, ask: T`Ποια είναι η ελάχιστη τιμή της $f$;`, v: b, how: T`$(x${plus(-a)})^2 \ge 0$, άρα $f(x) \ge ${b} = f(${a})$.`, slips: [[a, T`Αυτή είναι η τιμή του $x$ για την οποία η $f$ γίνεται ελάχιστη. Ζητείται η ίδια η ελάχιστη τιμή.`], [a * a + b, T`Αυτή είναι η τιμή $f(0)$. Η $f$ γίνεται ελάχιστη όταν μηδενίζεται το τετράγωνο.`]] }),
        choice(r, { at: at('2.1'), marks: 6, ask: T`Ποιο ισχύει για τη συνάρτηση $g$;`, options: ['Είναι περιττή.', 'Είναι άρτια.', 'Δεν είναι ούτε άρτια ούτε περιττή.', 'Είναι και άρτια και περιττή.'], how: T`$g(-x) = -x^3 - ${k}x = -g(x)$ για κάθε $x \in \mathbb{R}$.` }),
        num({ at: at('2.1'), marks: 6, ask: T`Να υπολογίσετε το άθροισμα $g(-${d}) + g(${d}) + g(${c})$.`, v: c ** 3 + k * c, how: T`$g(-${d}) = -g(${d})$.`, slips: [[c ** 3 + k * c + 2 * (d ** 3 + k * d), T`Η $g$ είναι περιττή: οι $g(-${d})$ και $g(${d})$ είναι αντίθετες και το άθροισμά τους είναι 0.`], [3 * c + k * c, T`Το $${c}^3$ σημαίνει $${c} \cdot ${c} \cdot ${c}$, όχι $3 \cdot ${c}$.`]] }),
        set({ at: at('2.1'), marks: 7, ask: T`Η $g$ είναι γνησίως αύξουσα. Να λύσετε την ανίσωση $g(2x - ${c}) < g(x + ${d})$.`, v: [[-Infinity, c + d, false, false]], how: T`$2x - ${c} < x + ${d}$.`, slips: [[[[c + d, Infinity, false, false]], T`Η $g$ είναι γνησίως αύξουσα, άρα η φορά δεν αλλάζει: $2x - ${c} < x + ${d}$.`], [[[-Infinity, d - c, false, false]], T`Το $-${c}$ περνά στο άλλο μέλος ως $+${c}$.`], [[[-Infinity, (c + d) / 3, false, false]], T`Το $x$ του δεύτερου μέλους περνά στο πρώτο με μείον: $2x - x = x$.`]] }),
      ],
    };
  },
};
const shift2: Maker = {
  id: 'algB-2-shift', marks: 25, at: [at('2.2')],
  make: (r) => {
    const a = r.int(1, 4), b = r.int(1, 5), up = r.pick([1, -1]), right = r.pick([1, -1]), h = right * a, v = up * b, x0 = h + r.pick([2, 3]);
    const say = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
    return {
      stem: T`Μετατοπίζουμε την παραβολή $y = 2x^2$ οριζόντια κατά ${say(a, 'μονάδα', 'μονάδες')} προς τα ${right > 0 ? 'δεξιά' : 'αριστερά'} και κατακόρυφα κατά ${say(b, 'μονάδα', 'μονάδες')} προς τα ${up > 0 ? 'πάνω' : 'κάτω'}. Έτσι προκύπτει η γραφική παράσταση μιας συνάρτησης $f$.`,
      items: [
        formula({ at: at('2.2'), marks: 8, ask: T`Να βρείτε τον τύπο της $f$.`, label: 'f(x) =', src: `2*(x${p0(-h)})^2${p0(v)}`, tex: `2(x${plus(-h)})^2${plus(v)}`, slips: [[`2*(x-(${-h}))^2+(${v})`, T`Στην οριζόντια μετατόπιση το πρόσημο είναι αντίθετο από ό,τι περιμένουμε: δεξιά κατά $\kappa$ δίνει $x - \kappa$, αριστερά κατά $\kappa$ δίνει $x + \kappa$.`], [`(x-(${h}))^2+(${v})`, T`Λείπει ο συντελεστής 2: η μετατόπιση δεν αλλάζει το σχήμα της $y = 2x^2$.`], [`2*(x-(${h}))^2-(${v})`, 'Στην κατακόρυφη μετατόπιση προσθέτουμε όταν πηγαίνουμε προς τα πάνω και αφαιρούμε όταν πηγαίνουμε προς τα κάτω.'], [`2*(x-(${v}))^2+(${h})`, 'Μπερδεύτηκαν οι δύο μετατοπίσεις: η οριζόντια μπαίνει μέσα στο τετράγωνο και η κατακόρυφη έξω.']] }),
        num({ at: at('2.2'), marks: 5, ask: T`Ποια είναι η ελάχιστη τιμή της $f$;`, v, how: T`Η κορυφή πήγε από το $(0, 0)$ στο $(${h}, ${v})$.`, slips: [[h, T`Αυτή είναι η τιμή του $x$ στην κορυφή. Η ελάχιστη τιμή είναι η τεταγμένη της κορυφής.`]] }),
        num({ at: at('2.2'), marks: 5, ask: T`Ποιος είναι ο άξονας συμμετρίας της $C_f$; Συμπληρώστε την εξίσωσή του.`, label: 'x =', v: h, slips: [[v, T`Αυτή είναι η ελάχιστη τιμή της $f$. Ο άξονας συμμετρίας είναι κατακόρυφος και περνά από την τετμημένη της κορυφής.`], [-h, T`Η παραβολή μετακινήθηκε προς τα ${right > 0 ? 'δεξιά' : 'αριστερά'}, άρα και ο άξονας συμμετρίας της: το τετράγωνο μηδενίζεται για $x = ${h}$.`]] }),
        num({ at: at('2.2'), marks: 7, ask: T`Να υπολογίσετε την τιμή $f(${x0})$.`, v: 2 * (x0 - h) ** 2 + v, slips: [[(x0 - h) ** 2 + v, 'Λείπει ο συντελεστής 2 μπροστά από το τετράγωνο.'], [4 * (x0 - h) ** 2 + v, 'Πρώτα υψώνουμε την παρένθεση στο τετράγωνο και μετά πολλαπλασιάζουμε με το 2.'], [2 * (x0 + h) ** 2 + v, T`Ελέγξτε το πρόσημο μέσα στην παρένθεση: $f(x) = 2(x${plus(-h)})^2${plus(v)}$.`]] }),
      ],
    };
  },
};
const triangle2: Maker = {
  id: 'algB-2-angles', marks: 25, at: [at('3.1')],
  make: (r) => {
    const [p, q, h] = r.pick([[3, 4, 5], [6, 8, 10], [5, 12, 13], [8, 15, 17]] as Array<[number, number, number]>);
    const [deg, num1, den] = r.pick([[60, 1, 3], [135, 3, 4], [150, 5, 6], [240, 4, 3], [210, 7, 6], [300, 5, 3]] as Array<[number, number, number]>);
    const turn = r.pick([1, 2]), [w, f, val, tex] = r.pick([[30, T`\eta\mu`, 0.5, T`\frac{1}{2}`], [60, T`\sigma\upsilon\nu`, 0.5, T`\frac{1}{2}`], [45, T`\varepsilon\varphi`, 1, '1'], [60, T`\eta\mu`, Math.sqrt(3) / 2, T`\frac{\sqrt{3}}{2}`]] as Array<[number, string, number, string]>);
    return {
      stem: T`Ένα ορθογώνιο τρίγωνο $AB\Gamma$ με $\hat{A} = 90^\circ$ έχει κάθετες πλευρές $A\Gamma = ${p}$ και $AB = ${q}$.`,
      items: [
        num({ at: at('3.1'), marks: 6, ask: T`Να υπολογίσετε το $\eta\mu B$.`, v: p / h, tex: frac(p, h), how: T`Η υποτείνουσα είναι $\sqrt{${p}^2 + ${q}^2} = ${h}$ και απέναντι από τη $B$ είναι η $A\Gamma$.`, slips: [[q / h, T`Αυτό είναι το $\sigma\upsilon\nu B$: η $AB$ είναι προσκείμενη στη γωνία $B$.`], [p / q, T`Αυτή είναι η $\varepsilon\varphi B$. Στο ημίτονο διαιρούμε με την υποτείνουσα.`], [h / p, 'Το κλάσμα βγήκε ανάποδα: απέναντι κάθετη προς υποτείνουσα.']] }),
        num({ at: at('3.1'), marks: 6, ask: T`Να υπολογίσετε την $\varepsilon\varphi\Gamma$.`, v: q / p, tex: frac(q, p), how: 'Απέναντι κάθετη προς προσκείμενη κάθετη.', slips: [[p / q, T`Το κλάσμα βγήκε ανάποδα: απέναντι από τη $\Gamma$ είναι η $AB$.`], [q / h, T`Αυτό είναι το $\eta\mu\Gamma$. Στην εφαπτομένη διαιρούμε με την προσκείμενη κάθετη, όχι με την υποτείνουσα.`], [p / h, T`Αυτό είναι το $\sigma\upsilon\nu\Gamma$. Ζητείται η εφαπτομένη.`]] }),
        num({ at: at('3.1'), marks: 6, ask: T`Να εκφράσετε τη γωνία $${deg}^\circ$ σε ακτίνια (rad), με τη βοήθεια του $\pi$.`, v: (num1 * Math.PI) / den, tex: pi(num1, den), how: T`$\frac{\alpha}{\pi} = \frac{${deg}}{180}$.`, slips: [[num1 / den, T`Λείπει το $\pi$: οι $180^\circ$ είναι $\pi$ ακτίνια.`], [(num1 * Math.PI) / (2 * den), T`Διαιρέσατε με τις $360^\circ$. Το $\pi$ αντιστοιχεί στις $180^\circ$.`], [(den * Math.PI) / num1, T`Το κλάσμα βγήκε ανάποδα: $\frac{\alpha}{\pi} = \frac{${deg}}{180}$.`]] }),
        num({ at: at('3.1'), marks: 7, ask: T`Να υπολογίσετε τον αριθμό $${f}${360 * turn + w}^\circ$.`, v: val, tex, how: T`$${360 * turn + w}^\circ = ${turn} \cdot 360^\circ + ${w}^\circ$.`, slips: [...((w === 45 ? [[Math.SQRT1_2, T`Αυτό είναι το ημίτονο και το συνημίτονο των $45^\circ$. Η εφαπτομένη είναι το πηλίκο τους.`]] : [[Math.sqrt(1 - val * val), `Αυτό είναι το ${w === 60 && val === 0.5 ? 'ημίτονο' : 'συνημίτονο'} των $${w}^\\circ$. Ζητείται το ${w === 60 && val === 0.5 ? 'συνημίτονο' : 'ημίτονο'}.`]]) as Array<[number, string]>)] }),
      ],
    };
  },
};
const identity2: Maker = {
  id: 'algB-2-identity', marks: 25, at: [at('3.2')],
  make: (r) => {
    const [p, q, h] = r.pick([[3, 4, 5], [4, 3, 5], [5, 12, 13], [12, 5, 13], [8, 15, 17]] as Array<[number, number, number]>);
    const [sin, cos, where] = r.pick([[1, -1, T`90^\circ < \omega < 180^\circ`], [-1, -1, T`180^\circ < \omega < 270^\circ`], [-1, 1, T`270^\circ < \omega < 360^\circ`]] as Array<[number, number, string]>);
    const s = sin * p, c = cos * q;
    return {
      stem: T`Για τη γωνία $\omega$ ισχύει $\eta\mu\omega = ${frac(s, h)}$ και $${where}$.`,
      items: [
        num({ at: at('3.2'), marks: 8, ask: T`Να υπολογίσετε το $\sigma\upsilon\nu\omega$.`, v: c / h, tex: frac(c, h), how: T`$\sigma\upsilon\nu^2\omega = 1 - \eta\mu^2\omega = ${frac(q * q, h * h)}$ και το συνημίτονο είναι ${cos > 0 ? 'θετικό' : 'αρνητικό'} σε αυτό το τεταρτημόριο.`, slips: [[-c / h, `Σε αυτό το τεταρτημόριο το συνημίτονο είναι ${cos > 0 ? 'θετικό' : 'αρνητικό'}.`], [(q * q) / (h * h), T`Αυτό είναι το $\sigma\upsilon\nu^2\omega$: μένει η ρίζα και το πρόσημο.`], [(h - s) / h, T`Αυτό είναι το $1 - \eta\mu\omega$. Η σχέση ισχύει για τα τετράγωνα: $\eta\mu^2\omega + \sigma\upsilon\nu^2\omega = 1$.`]] }),
        num({ at: at('3.2'), marks: 5, ask: T`Να υπολογίσετε την $\varepsilon\varphi\omega$.`, v: s / c, tex: frac(s, c), slips: [[c / s, T`Αυτή είναι η $\sigma\varphi\omega$: $\varepsilon\varphi\omega = \frac{\eta\mu\omega}{\sigma\upsilon\nu\omega}$.`], [-s / c, `Το ημίτονο και το συνημίτονο έχουν εδώ ${sin === cos ? 'ίδιο πρόσημο, άρα η εφαπτομένη είναι θετική' : 'αντίθετα πρόσημα, άρα η εφαπτομένη είναι αρνητική'}.`]] }),
        num({ at: at('3.2'), marks: 5, ask: T`Να υπολογίσετε τη $\sigma\varphi\omega$.`, v: c / s, tex: frac(c, s), slips: [[s / c, T`Αυτή είναι η $\varepsilon\varphi\omega$: $\sigma\varphi\omega = \frac{\sigma\upsilon\nu\omega}{\eta\mu\omega}$.`], [-c / s, `Το ημίτονο και το συνημίτονο έχουν εδώ ${sin === cos ? 'ίδιο πρόσημο, άρα η συνεφαπτομένη είναι θετική' : 'αντίθετα πρόσημα, άρα η συνεφαπτομένη είναι αρνητική'}.`]] }),
        num({ at: at('3.2'), marks: 7, ask: T`Να υπολογίσετε την τιμή της παράστασης $(\eta\mu\omega + \sigma\upsilon\nu\omega)^2 - 1$.`, v: (2 * s * c) / (h * h), tex: frac(2 * s * c, h * h), how: T`Είναι ίση με $2\eta\mu\omega\,\sigma\upsilon\nu\omega$.`, slips: [[0, T`Στο τετράγωνο του αθροίσματος υπάρχει και ο όρος $2\eta\mu\omega\,\sigma\upsilon\nu\omega$, που δεν μηδενίζεται.`], [(s * c) / (h * h), T`Λείπει το 2 από το διπλάσιο γινόμενο: $2\eta\mu\omega\,\sigma\upsilon\nu\omega$.`], [(s + c) ** 2 / (h * h), T`Αυτό είναι το $(\eta\mu\omega + \sigma\upsilon\nu\omega)^2$: μένει να αφαιρεθεί το 1.`]] }),
      ],
    };
  },
};
const reduce2: Maker = {
  id: 'algB-2-reduce', marks: 25, at: [at('3.3')],
  make: (r) => {
    const half: [number, string] = [0.5, T`\frac{1}{2}`], r2: [number, string] = [Math.SQRT1_2, T`\frac{\sqrt{2}}{2}`], r3: [number, string] = [Math.sqrt(3) / 2, T`\frac{\sqrt{3}}{2}`];
    const minus = ([v, t]: [number, string]): [number, string] => [-v, `-${t}`];
    const [a, va, ha] = r.pick([[150, half, T`\eta\mu(180^\circ - 30^\circ) = \eta\mu 30^\circ`], [120, r3, T`\eta\mu(180^\circ - 60^\circ) = \eta\mu 60^\circ`], [225, minus(r2), T`\eta\mu(180^\circ + 45^\circ) = -\eta\mu 45^\circ`]] as Array<[number, [number, string], string]>);
    const [b, vb, hb] = r.pick([[135, minus(r2), T`\sigma\upsilon\nu(180^\circ - 45^\circ) = -\sigma\upsilon\nu 45^\circ`], [240, minus(half), T`\sigma\upsilon\nu(180^\circ + 60^\circ) = -\sigma\upsilon\nu 60^\circ`], [330, r3, T`\sigma\upsilon\nu(360^\circ - 30^\circ) = \sigma\upsilon\nu 30^\circ`]] as Array<[number, [number, string], string]>);
    const k = r.pick([2, 3, 4]);
    return {
      items: [
        num({ at: at('3.3'), marks: 6, ask: T`Να υπολογίσετε το $\eta\mu ${a}^\circ$.`, v: va[0], tex: va[1], how: T`$${ha}$.`, slips: [[-va[0], a < 180 ? 'Στο 2ο τεταρτημόριο το ημίτονο είναι θετικό.' : 'Στο 3ο τεταρτημόριο το ημίτονο είναι αρνητικό.'], [Math.sqrt(1 - va[0] ** 2), T`Αυτό είναι το $\sigma\upsilon\nu ${180 - a}^\circ$. Στις γωνίες $180^\circ - \omega$ το ημίτονο μένει ημίτονο.`]] }),
        num({ at: at('3.3'), marks: 6, ask: T`Να υπολογίσετε το $\sigma\upsilon\nu ${b}^\circ$.`, v: vb[0], tex: vb[1], how: T`$${hb}$.`, slips: [[-vb[0], b < 270 ? `Στο ${b < 180 ? '2ο' : '3ο'} τεταρτημόριο το συνημίτονο είναι αρνητικό.` : 'Στο 4ο τεταρτημόριο το συνημίτονο είναι θετικό.'], [Math.sign(vb[0]) * Math.sqrt(1 - vb[0] ** 2), T`Βάλατε το ημίτονο των $${b < 270 ? b - 180 : 360 - b}^\circ$. Το συνημίτονο μένει συνημίτονο όταν ξεκινάμε από τις $180^\circ$ ή τις $360^\circ$.`]] }),
        num({ at: at('3.3'), marks: 6, ask: T`Να υπολογίσετε την τιμή της παράστασης $\eta\mu^2(180^\circ - \omega) + \eta\mu^2(90^\circ - \omega)$.`, v: 1, how: T`$\eta\mu^2\omega + \sigma\upsilon\nu^2\omega$.` }),
        choice(r, { at: at('3.3'), marks: 7, ask: T`Η παράσταση $${k}\eta\mu(\pi - x) + \sigma\upsilon\nu\left(\frac{\pi}{2} - x\right) + \eta\mu(-x)$ είναι ίση με:`, options: [T`$${k}\eta\mu x$`, T`$${k + 2}\eta\mu x$`, T`$-${k}\eta\mu x$`, T`$${k - 1}\eta\mu x + \sigma\upsilon\nu x$`], how: T`$${k}\eta\mu x + \eta\mu x - \eta\mu x$.` }),
      ],
    };
  },
};
const wave2: Maker = {
  id: 'algB-2-wave', marks: 25, at: [at('3.4')],
  make: (r) => {
    const a = r.int(2, 5), w = r.pick([2, 3, 4]), down = r.pick([1, 2]);
    return {
      stem: T`Δίνονται οι συναρτήσεις $f(x) = ${a}\eta\mu(${w}x)$ και $g(x) = ${down === 1 ? '' : down}\sigma\upsilon\nu x + ${a}$, με $x \in \mathbb{R}$.`,
      items: [
        num({ at: at('3.4'), marks: 6, ask: T`Ποια είναι η μέγιστη τιμή της $f$;`, v: a, slips: [[1, T`Το 1 είναι η μέγιστη τιμή του $\eta\mu(${w}x)$: πολλαπλασιάζεται ακόμη με το $${a}$.`], [w, T`Το $${w}$ καθορίζει την περίοδο. Τη μέγιστη τιμή τη δίνει ο συντελεστής μπροστά από το ημίτονο.`]] }),
        num({ at: at('3.4'), marks: 7, ask: T`Ποια είναι η περίοδος της $f$;`, label: 'T =', v: (2 * Math.PI) / w, tex: pi(2, w), how: T`$\frac{2\pi}{${w}}$.`, slips: [[2 * Math.PI, T`Αυτή είναι η περίοδος του $\eta\mu x$. Εδώ διαιρούμε με τον συντελεστή του $x$.`], [2 * Math.PI * w, T`Πολλαπλασιάσατε με το $${w}$: η περίοδος είναι $T = \frac{2\pi}{\omega}$.`], [Math.PI / w, T`Στον τύπο μπαίνει ολόκληρος ο κύκλος: $T = \frac{2\pi}{\omega}$.`]] }),
        num({ at: at('3.4'), marks: 6, ask: T`Ποια είναι η ελάχιστη τιμή της $g$;`, v: a - down, how: T`$\sigma\upsilon\nu x \ge -1$.`, slips: [[a + down, T`Αυτή είναι η μέγιστη τιμή της, όταν $\sigma\upsilon\nu x = 1$.`], [-down, T`Λείπει το $+${a}$, που ανεβάζει όλη την καμπύλη.`], [a, T`Αυτή είναι η τιμή της όταν $\sigma\upsilon\nu x = 0$. Το συνημίτονο φτάνει ως το $-1$.`]] }),
        choice(r, { at: at('3.4'), marks: 6, ask: T`Σε ποιο από τα διαστήματα είναι η $g$ γνησίως φθίνουσα;`, options: [T`$[0, \pi]$`, T`$[\pi, 2\pi]$`, T`$\left[\frac{\pi}{2}, \frac{3\pi}{2}\right]$`, T`$\left[-\frac{\pi}{2}, \frac{\pi}{2}\right]$`], how: T`Όπως και η $\sigma\upsilon\nu x$: από το $1$ στο $-1$.` }),
      ],
    };
  },
};
/** Values with a known angle: [value in TeX, first solution, second solution in [0, 2π)], as twelfths of π. */
const SIN: Array<[string, number, number]> = [[T`\frac{1}{2}`, 2, 10], [T`\frac{\sqrt{2}}{2}`, 3, 9], [T`\frac{\sqrt{3}}{2}`, 4, 8], [T`-\frac{1}{2}`, 14, 22], [T`-\frac{\sqrt{3}}{2}`, 16, 20]];
const COS: Array<[string, number, number]> = [[T`\frac{1}{2}`, 4, 20], [T`\frac{\sqrt{2}}{2}`, 3, 21], [T`\frac{\sqrt{3}}{2}`, 2, 22], [T`-\frac{1}{2}`, 8, 16], [T`-\frac{\sqrt{2}}{2}`, 9, 15]];
const twelfth = (k: number) => (k * Math.PI) / 12;
const trigEq2: Maker = {
  id: 'algB-2-equation', marks: 25, at: [at('3.5')],
  make: (r) => {
    const [s, s1, s2] = r.pick(SIN), [c, c1, c2] = r.pick(COS), up = r.pick([[4, T`\sqrt{3}`], [3, '1'], [2, T`\frac{\sqrt{3}}{3}`]] as Array<[number, string]>);
    return {
      items: [
        num({ at: at('3.5'), marks: 5, ask: T`Να λύσετε την εξίσωση $\eta\mu x = ${s}$ στο διάστημα $[0, 2\pi)$. Ποια είναι η μικρότερη λύση;`, label: 'x =', v: twelfth(s1), tex: pi(s1, 12), slips: [[twelfth(s2), 'Αυτή είναι η μεγαλύτερη λύση.'], ...((s1 > 12 ? [[twelfth(s2 - 24), T`Αυτή είναι λύση, αλλά έξω από το $[0, 2\pi)$: προσθέτουμε $2\pi$ και βρίσκουμε τη μία από τις δύο.`], [twelfth(s1 - 12), T`Αυτή η γωνία έχει θετικό ημίτονο. Αρνητικό γίνεται στο 3ο και στο 4ο τεταρτημόριο.`]] : [[twelfth(6 - s1), T`Αυτή η γωνία έχει συνημίτονο $${s}$. Εδώ ζητείται το ημίτονο.`]]) as Array<[number, string]>)] }),
        num({ at: at('3.5'), marks: 5, ask: 'Ποια είναι η μεγαλύτερη λύση της;', label: 'x =', v: twelfth(s2), tex: pi(s2, 12), how: T`Οι λύσεις είναι $2\kappa\pi + \theta$ ή $2\kappa\pi + \pi - \theta$.`, slips: [[twelfth(s1), 'Αυτή είναι η μικρότερη λύση.'], ...((s1 > 12 ? [[twelfth(s2 - 24), T`Αυτή είναι λύση, αλλά έξω από το $[0, 2\pi)$: προσθέτουμε $2\pi$.`]] : [[twelfth(24 - s1), T`Η γωνία $2\pi - \theta$ έχει ίδιο συνημίτονο αλλά αντίθετο ημίτονο. Η δεύτερη λύση είναι $\pi - \theta$.`], [twelfth(12 + s1), T`Η γωνία $\pi + \theta$ έχει αντίθετο ημίτονο. Η δεύτερη λύση είναι $\pi - \theta$.`]]) as Array<[number, string]>)] }),
        num({ at: at('3.5'), marks: 5, ask: T`Να λύσετε την εξίσωση $\sigma\upsilon\nu x = ${c}$ στο διάστημα $[0, 2\pi)$. Ποια είναι η μικρότερη λύση;`, label: 'x =', v: twelfth(c1), tex: pi(c1, 12), slips: [[twelfth(c2), 'Αυτή είναι η μεγαλύτερη λύση.'], ...((c1 > 6 ? [[twelfth(12 - c1), T`Αυτή η γωνία έχει θετικό συνημίτονο. Αρνητικό γίνεται στο 2ο και στο 3ο τεταρτημόριο.`]] : [[twelfth(6 - c1), T`Αυτή η γωνία έχει ημίτονο $${c}$. Εδώ ζητείται το συνημίτονο.`]]) as Array<[number, string]>)] }),
        num({ at: at('3.5'), marks: 5, ask: 'Ποια είναι η μεγαλύτερη λύση της;', label: 'x =', v: twelfth(c2), tex: pi(c2, 12), how: T`Οι λύσεις είναι $2\kappa\pi \pm \theta$.`, slips: [[twelfth(c1), 'Αυτή είναι η μικρότερη λύση.'], [twelfth(12 - c1), T`Η γωνία $\pi - \theta$ έχει ίδιο ημίτονο αλλά αντίθετο συνημίτονο. Η δεύτερη λύση είναι $2\pi - \theta$.`], [twelfth(-c1), T`Αυτή είναι λύση, αλλά έξω από το $[0, 2\pi)$: προσθέτουμε $2\pi$.`]] }),
        choice(r, { at: at('3.5'), marks: 5, ask: T`Ποιες είναι όλες οι λύσεις της εξίσωσης $\varepsilon\varphi x = ${up[1]}$; ($\kappa \in \mathbb{Z}$)`, options: [T`$x = \kappa\pi + ${pi(up[0], 12)}$`, T`$x = 2\kappa\pi + ${pi(up[0], 12)}$`, T`$x = 2\kappa\pi \pm ${pi(up[0], 12)}$`, T`$x = \kappa\pi - ${pi(up[0], 12)}$`], how: T`Η εφαπτομένη έχει περίοδο $\pi$.` }),
      ],
    };
  },
};
const poly2: Maker = {
  id: 'algB-2-polynomial', marks: 25, at: [at('4.1')],
  make: (r) => {
    const k = r.int(2, 5), rho = r.pick([1, -1, 2]), b = r.pick([-3, -2, 2, 3]), c = -(rho ** 3 + b * rho), x0 = r.pick([3, -2]);
    return {
      stem: T`Δίνονται τα πολυώνυμα $P(x) = (\lambda^2 - ${k * k})x^3 + (\lambda - ${k})x^2 + ${2 * k}$ με $\lambda \in \mathbb{R}$ και $Q(x) = x^3${coPlus(b, 'x')} + \mu$ με $\mu \in \mathbb{R}$.`,
      items: [
        num({ at: at('4.1'), marks: 6, ask: T`Για ποια τιμή του $\lambda$ το $P(x)$ είναι σταθερό πολυώνυμο;`, label: 'λ =', v: k, how: T`Πρέπει $\lambda^2 - ${k * k} = 0$ και $\lambda - ${k} = 0$.`, slips: [[-k, T`Για $\lambda = -${k}$ μηδενίζεται μόνο ο συντελεστής του $x^3$: το $P(x)$ γίνεται 2ου βαθμού.`], [k * k, T`Αυτή είναι η τιμή του $\lambda^2$: μένει να βρεθεί το $\lambda$.`]] }),
        num({ at: at('4.1'), marks: 6, ask: T`Για ποια τιμή του $\lambda$ το $P(x)$ είναι 2ου βαθμού;`, label: 'λ =', v: -k, how: T`Μηδενίζεται ο συντελεστής του $x^3$ αλλά όχι του $x^2$.`, slips: [[k, T`Για $\lambda = ${k}$ μηδενίζεται και ο συντελεστής του $x^2$: το $P(x)$ γίνεται σταθερό.`], [k * k, T`Αυτή είναι η τιμή του $\lambda^2$: μένει να βρεθεί το $\lambda$.`]] }),
        num({ at: at('4.1'), marks: 6, ask: T`Το $${rho}$ είναι ρίζα του $Q(x)$. Να βρείτε το $\mu$.`, label: 'μ =', v: c, how: T`$Q(${rho}) = ${rho ** 3 + b * rho} + \mu = 0$.`, slips: [[-c, T`Αυτή είναι η τιμή των άλλων δύο όρων για $x = ${rho}$. Για να μηδενιστεί το $Q(${rho})$, το $\mu$ είναι ο αντίθετος αριθμός.`]] }),
        num({ at: at('4.1'), marks: 7, ask: T`Για αυτή την τιμή του $\mu$, να υπολογίσετε την τιμή $Q(${x0})$.`, v: x0 ** 3 + b * x0 + c, slips: [[x0 ** 3 + b * x0, T`Λείπει το $\mu$.`], [x0 ** 3 + b * x0 - c, T`Το $\mu$ μπήκε με αντίθετο πρόσημο: είναι $\mu = ${c}$.`], [3 * x0 + b * x0 + c, T`Το $x^3$ σημαίνει $x \cdot x \cdot x$, όχι $3x$.`], ...((x0 < 0 ? [[-(x0 ** 3) + b * x0 + c, T`Ο κύβος αρνητικού αριθμού είναι αρνητικός: $(${x0})^3 = ${x0 ** 3}$.`]] : []) as Array<[number, string]>)] }),
      ],
    };
  },
};
const divide2: Maker = {
  id: 'algB-2-division', marks: 25, at: [at('4.2')],
  make: (r) => {
    const rho = r.pick([1, 2, -1, -2, 3]), q1 = r.pick([-3, -1, 1, 2]), q0 = r.pick([-4, -2, 1, 3]), u = r.pick([-5, -3, 2, 4, 7]);
    const b = q1 - rho, c = q0 - rho * q1, d = u - rho * q0;
    return {
      stem: T`Δίνεται το πολυώνυμο $P(x) = x^3${coPlus(b, 'x^2')}${coPlus(c, 'x')}${plus(d)}$.`,
      items: [
        formula({ at: at('4.2'), marks: 9, ask: T`Να κάνετε τη διαίρεση $P(x) : (x${plus(-rho)})$. Ποιο είναι το πηλίκο;`, label: 'π(x) =', src: `x^2${p0(q1)}*x${p0(q0)}`, tex: `x^2${coPlus(q1, 'x')}${plus(q0)}`, how: T`Με το σχήμα Horner για $\rho = ${rho}$: συντελεστές $1, ${q1}, ${q0}$.`, slips: [[`x^2+(${b - rho})*x+(${c - rho * (b - rho)})`, T`Στο σχήμα Horner μπήκε το $${-rho}$. Ο διαιρέτης $x${plus(-rho)}$ μηδενίζεται για $x = ${rho}$.`], [`x^3+(${q1})*x^2+(${q0})*x+(${u})`, 'Το πηλίκο έχει βαθμό κατά ένα μικρότερο από το πολυώνυμο, και ο τελευταίος αριθμός του σχήματος Horner είναι το υπόλοιπο.'], [`x^2+(${b})*x+(${c})`, T`Αυτοί είναι οι συντελεστές του $P(x)$. Στο σχήμα Horner προσθέτουμε σε καθέναν το γινόμενο με το $${rho}$.`]] }),
        num({ at: at('4.2'), marks: 6, ask: 'Ποιο είναι το υπόλοιπο;', label: 'υ =', v: u, how: T`$\upsilon = P(${rho})$.`, slips: [[-(rho ** 3) + b * rho * rho - c * rho + d, T`Αυτή είναι η τιμή $P(${-rho})$. Το υπόλοιπο της διαίρεσης με το $x${plus(-rho)}$ είναι το $P(${rho})$.`], [d, T`Αυτός είναι ο σταθερός όρος, δηλαδή το $P(0)$. Το υπόλοιπο είναι το $P(${rho})$.`]] }),
        num({ at: at('4.2'), marks: 5, ask: T`Ποιον αριθμό πρέπει να αφαιρέσουμε από το $P(x)$ ώστε το πολυώνυμο που προκύπτει να έχει παράγοντα το $x${plus(-rho)}$;`, v: u, how: 'Το υπόλοιπο πρέπει να γίνει μηδέν.', slips: [[-u, 'Τόσο πρέπει να προσθέσουμε. Ζητείται ο αριθμός που αφαιρούμε, δηλαδή το ίδιο το υπόλοιπο.'], [d, T`Αν αφαιρέσουμε τον σταθερό όρο, παράγοντας γίνεται το $x$. Εδώ αφαιρούμε το $P(${rho})$.`]] }),
        num({ at: at('4.2'), marks: 5, ask: T`Ποιο είναι το υπόλοιπο της διαίρεσης του $P(x)$ με το $x$;`, v: d, how: T`$P(0)$.`, slips: [[u, T`Αυτό είναι το υπόλοιπο της διαίρεσης με το $x${plus(-rho)}$. Το $x$ μηδενίζεται για $x = 0$.`], [0, T`Το $x$ δεν είναι παράγοντας του $P(x)$, αφού υπάρχει σταθερός όρος.`], [1 + b + c + d, T`Αυτή είναι η τιμή $P(1)$. Το $x$ μηδενίζεται για $x = 0$.`]] }),
      ],
    };
  },
};
const cubic2: Maker = {
  id: 'algB-2-cubic', marks: 25, at: [at('4.3')],
  make: (r) => {
    const [a, b, c] = r.pick([[-2, 1, 3], [-1, 1, 2], [-3, -1, 2], [-1, 2, 3], [-2, -1, 1], [-3, 1, 2], [1, 2, 3], [-2, 1, 4]] as Array<[number, number, number]>);
    const s = a + b + c, q = a * b + b * c + a * c, p = a * b * c, one = Math.abs(a) === 1 ? a : b;
    const rest = [a, b, c].filter((x) => x !== one);
    return {
      stem: T`Δίνεται το πολυώνυμο $P(x) = x^3${coPlus(-s, 'x^2')}${coPlus(q, 'x')}${plus(-p)}$.`,
      items: [
        num({ at: at('4.3'), marks: 4, ask: T`Να υπολογίσετε την τιμή $P(${one})$.`, v: 0, how: T`Το $${one}$ είναι διαιρέτης του σταθερού όρου και ρίζα.`, slips: [[(-one - a) * (-one - b) * (-one - c), T`Αυτή είναι η τιμή $P(${-one})$.`]] }),
        formula({ at: at('4.3'), marks: 7, ask: T`Γράφουμε $P(x) = (x${plus(-one)}) \cdot \pi(x)$. Να βρείτε το $\pi(x)$.`, label: 'π(x) =', src: `x^2${p0(-(rest[0] + rest[1]))}*x${p0(rest[0] * rest[1])}`.replace('x^2*x', 'x^2'), tex: `x^2${coPlus(-(rest[0] + rest[1]), 'x')}${plus(rest[0] * rest[1])}`, slips: [[`x^2+(${rest[0] + rest[1]})*x+(${rest[0] * rest[1]})`, T`Το πρόσημο του όρου με $x$ είναι αντίθετο: στο σχήμα Horner ο αριθμός είναι $\rho = ${one}$.`], [`x^2+(${-s})*x+(${q})`, T`Αυτοί είναι οι συντελεστές του $P(x)$. Στο σχήμα Horner προσθέτουμε σε καθέναν το γινόμενο με το $${one}$.`]] }),
        list({ at: at('4.3'), marks: 6, ask: T`Να λύσετε την εξίσωση $P(x) = 0$. Γράψτε όλες τις λύσεις, από τη μικρότερη στη μεγαλύτερη.`, v: [a, b, c] }),
        set({ at: at('4.3'), marks: 8, ask: T`Να λύσετε την ανίσωση $P(x) > 0$.`, v: [[a, b, false, false], [c, Infinity, false, false]], how: 'Πίνακας προσήμων των τριών παραγόντων.', slips: [[[[-Infinity, a, false, false], [b, c, false, false]], T`Εκεί είναι $P(x) < 0$. Για $x > ${c}$ και οι τρεις παράγοντες είναι θετικοί: από εκεί ξεκινούν τα πρόσημα.`], [[[c, Infinity, false, false]], T`Λείπει το $(${a}, ${b})$: εκεί δύο παράγοντες είναι αρνητικοί, άρα το γινόμενο είναι θετικό.`]] }),
      ],
    };
  },
};
const reduced2: Maker = {
  id: 'algB-2-reduced', marks: 25, at: [at('4.4')],
  make: (r) => {
    const x = r.int(4, 8), k = r.pick([2, 3]), c = k * k - x + 0, other = (() => { const b = x - k; return 2 * b + 1 - x; })(), b = x - k;
    const m = r.int(1, 3), l = m + r.int(2, 4), y = r.pick([2, 3, 4]), z = r.pick([-1, -2]);
    // y and z are the roots of t² − (y+z)t + yz = 0, written as t − (y+z) = −yz/t
    return {
      items: [
        num({ at: at('4.4'), marks: 9, ask: T`Να λύσετε την εξίσωση $\sqrt{x${plus(c)}} = x - ${b}$.`, label: 'x =', v: x, how: T`Υψώνουμε στο τετράγωνο: βρίσκουμε $x = ${x}$ και $x = ${other}$. Η $${other}$ απορρίπτεται, γιατί κάνει το δεύτερο μέλος αρνητικό.`, slips: [[other, T`Αυτή η ρίζα απορρίπτεται: για $x = ${other}$ το $x - ${b}$ είναι αρνητικό, ενώ η ρίζα δεν γίνεται αρνητική.`]] }),
        list({ at: at('4.4'), marks: 8, ask: T`Να λύσετε την εξίσωση $x${plus(-(y + z))} = \frac{${-y * z}}{x}$. Γράψτε τις λύσεις από τη μικρότερη στη μεγαλύτερη.`, v: [z, y], how: T`Για $x \neq 0$: $x^2${coPlus(-(y + z), 'x')}${plus(y * z)} = 0$.` }),
        set({ at: at('4.4'), marks: 8, ask: T`Να λύσετε την ανίσωση $\frac{x - ${l}}{x - ${m}} \le 0$.`, v: [[m, l, false, true]], how: T`$(x - ${l})(x - ${m}) \le 0$ με $x \neq ${m}$.`, slips: [[[[m, l, true, true]], T`Το $${m}$ μηδενίζει τον παρονομαστή, άρα εξαιρείται.`], [[[-Infinity, m, false, false], [l, Infinity, true, false]], T`Έξω από τις ρίζες το κλάσμα είναι θετικό. Το $\le 0$ ισχύει ανάμεσά τους.`], [[[-Infinity, l, false, true]], T`Δεν διώχνουμε τον παρονομαστή, γιατί το πρόσημό του αλλάζει. Λύνουμε την $(x - ${l})(x - ${m}) \le 0$ με $x \neq ${m}$.`]] }),
      ],
    };
  },
};
const exp2: Maker = {
  id: 'algB-2-exponential', marks: 25, at: [at('5.1')],
  make: (r) => {
    const b = r.pick([2, 3]), k = r.int(2, 4), c = r.int(1, 3), m = r.pick([1, 2]), n = m + r.pick([1, 2]), A = b ** m, B = b ** n;
    return {
      items: [
        num({ at: at('5.1'), marks: 6, ask: T`Να λύσετε την εξίσωση $${b}^{x - ${c}} = ${b ** k}$.`, label: 'x =', v: k + c, how: T`$${b}^{x - ${c}} = ${b}^{${k}}$.`, slips: [[k, T`Αυτή είναι η τιμή του εκθέτη $x - ${c}$. Για το $x$ προσθέτουμε ακόμη το $${c}$.`], [k - c, T`Το $-${c}$ περνά στο άλλο μέλος ως $+${c}$.`], [b ** k + c, T`Ο εκθέτης δεν είναι ίσος με το $${b ** k}$: γράφουμε πρώτα $${b ** k} = ${b}^{${k}}$.`]] }),
        set({ at: at('5.1'), marks: 6, ask: T`Να λύσετε την ανίσωση $\left(\frac{1}{${b}}\right)^x > \frac{1}{${b ** k}}$.`, v: [[-Infinity, k, false, false]], how: T`Βάση μικρότερη από $1$: η φορά αλλάζει.`, slips: [[[[k, Infinity, false, false]], T`Η βάση $\frac{1}{${b}}$ είναι μικρότερη από 1, οπότε στους εκθέτες η φορά της ανίσωσης αλλάζει.`], [[[-Infinity, -k, false, false]], T`Με βάση το $\frac{1}{${b}}$ ο εκθέτης είναι θετικός: $\frac{1}{${b ** k}} = \left(\frac{1}{${b}}\right)^{${k}}$.`]] }),
        list({ at: at('5.1'), marks: 8, ask: T`Να λύσετε την εξίσωση $${b * b}^x - ${A + B} \cdot ${b}^x + ${A * B} = 0$. Γράψτε τις λύσεις από τη μικρότερη στη μεγαλύτερη.`, v: [m, n], how: T`Θέτουμε $y = ${b}^x$: $y^2 - ${A + B}y + ${A * B} = 0$, άρα $y = ${A}$ ή $y = ${B}$.` }),
        num({ at: at('5.1'), marks: 5, ask: T`Η γραφική παράσταση της $f(x) = \alpha^x$, με $0 < \alpha \neq 1$, περνά από το σημείο $(2, ${(b + 2) ** 2})$. Να βρείτε το $\alpha$.`, label: 'α =', v: b + 2, how: T`$\alpha^2 = ${(b + 2) ** 2}$ και $\alpha > 0$.`, slips: [[(b + 2) ** 2, T`Αυτό είναι το $\alpha^2$: μένει η ρίζα.`], [(b + 2) ** 2 / 2, T`Ο αριθμός 2 είναι εκθέτης, όχι συντελεστής: $\alpha^2 = ${(b + 2) ** 2}$.`], [-(b + 2), T`Η βάση $\alpha$ μιας εκθετικής συνάρτησης είναι θετική.`]] }),
      ],
    };
  },
};
const logs2: Maker = {
  id: 'algB-2-logarithm', marks: 25, at: [at('5.2')],
  make: (r) => {
    const k = r.int(2, 4), a = r.pick([2, 3]), m = r.int(3, 4), [p, q] = r.pick([[25, 4], [50, 2], [20, 5]] as Array<[number, number]>), e = r.pick([2, 3]), l = r.pick([2, 3, 4]);
    return {
      items: [
        num({ at: at('5.2'), marks: 5, ask: T`Να υπολογίσετε τον $\log 0{,}${'0'.repeat(k - 1)}1$.`, v: -k, how: T`$10^{-${k}}$.`, slips: [[k, T`Ο λογάριθμος αριθμού μικρότερου από 1 είναι αρνητικός: ο εκθέτης είναι $-${k}$.`], [-(k - 1), T`Μετρήστε όλα τα δεκαδικά ψηφία μαζί με το 1: ο αριθμός είναι $10^{-${k}}$.`]] }),
        num({ at: at('5.2'), marks: 5, ask: T`Να υπολογίσετε τον $\log_{${a}} ${a ** m}$.`, v: m, how: T`$${a}^{${m}} = ${a ** m}$.`, slips: [[a ** (m - 1), T`Διαιρέσατε το $${a ** m}$ με το $${a}$. Ζητείται ο εκθέτης: σε ποια δύναμη το $${a}$ δίνει $${a ** m}$;`]] }),
        num({ at: at('5.2'), marks: 7, ask: T`Να υπολογίσετε την παράσταση $\log ${p} + \log ${q} - \ln e^{${l}}$.`, v: 2 - l, how: T`$\log(${p} \cdot ${q}) - ${l} = \log 100 - ${l}$.`, slips: [[2 + l, T`Ο τελευταίος όρος αφαιρείται: $2 - ${l}$.`], [2, T`Αυτό είναι το $\log 100$. Μένει να αφαιρεθεί το $\ln e^{${l}} = ${l}$.`], [100 - l, T`Από το γινόμενο $${p} \cdot ${q} = 100$ παίρνουμε ακόμη τον λογάριθμο: $\log 100 = 2$.`], [Math.log10(p + q) - l, T`Το άθροισμα λογαρίθμων είναι ο λογάριθμος του γινομένου: $\log(${p} \cdot ${q})$.`]] }),
        num({ at: at('5.2'), marks: 8, ask: T`Να βρείτε τον αριθμό $x > 0$ για τον οποίο $\log x = ${e}\log 2 + \log 5$.`, label: 'x =', v: 2 ** e * 5, how: T`$\log(2^{${e}} \cdot 5)$.`, slips: [[2 * e * 5, T`Ο συντελεστής γίνεται εκθέτης: $${e}\log 2 = \log 2^{${e}}$, όχι $\log(${e} \cdot 2)$.`], [2 ** e + 5, 'Το άθροισμα λογαρίθμων είναι ο λογάριθμος του γινομένου, όχι του αθροίσματος.'], [Math.log10(2 ** e * 5), T`Αυτός είναι ο $\log x$. Ζητείται το ίδιο το $x$.`]] }),
      ],
    };
  },
};
const logFn2: Maker = {
  id: 'algB-2-logfunction', marks: 25, at: [at('5.3')],
  make: (r) => {
    const a = r.int(1, 5), k = r.int(1, 2), x = r.int(2, 5), d = r.int(1, 4), prod = x * (x + d);
    return {
      stem: T`Δίνεται η συνάρτηση $f(x) = \log(x - ${a})$.`,
      items: [
        set({ at: at('5.3'), marks: 6, ask: T`Να βρείτε το πεδίο ορισμού της.`, v: [[a, Infinity, false, false]], how: T`Πρέπει $x - ${a} > 0$.`, slips: [[[[a, Infinity, true, false]], T`Για $x = ${a}$ θα είχαμε $\log 0$, που δεν ορίζεται.`], [[[0, Infinity, false, false]], T`Θετικό πρέπει να είναι όλο το $x - ${a}$, όχι μόνο το $x$.`], [[[-a, Infinity, false, false]], T`Το $-${a}$ περνά στο άλλο μέλος ως $+${a}$.`], [[[-Infinity, a, false, false], [a, Infinity, false, false]], T`Δεν αρκεί να είναι $x - ${a} \neq 0$: ο λογάριθμος ορίζεται μόνο για θετικούς αριθμούς.`]] }),
        num({ at: at('5.3'), marks: 6, ask: T`Να λύσετε την εξίσωση $f(x) = ${k}$.`, label: 'x =', v: 10 ** k + a, how: T`$x - ${a} = 10^{${k}}$.`, slips: [[10 ** k, T`Αυτή είναι η τιμή του $x - ${a}$. Για το $x$ προσθέτουμε ακόμη το $${a}$.`], [10 ** k - a, T`Το $-${a}$ περνά στο άλλο μέλος ως $+${a}$.`], [k + a, T`Ο λογάριθμος δεν φεύγει έτσι: από $\log(x - ${a}) = ${k}$ βγαίνει $x - ${a} = 10^{${k}}$.`], [Math.E ** k + a, T`Ο $\log$ έχει βάση το 10, όχι το $e$.`]] }),
        set({ at: at('5.3'), marks: 6, ask: T`Να λύσετε την ανίσωση $f(x) < 0$.`, v: [[a, a + 1, false, false]], how: T`$\log(x - ${a}) < \log 1$, δηλαδή $0 < x - ${a} < 1$.`, slips: [[[[0, 1, false, false]], T`Αυτό είναι το διάστημα του $x - ${a}$. Μένει να προστεθεί το $${a}$.`], [[[-Infinity, a + 1, false, false]], T`Πρέπει να ισχύει και $x > ${a}$, για να ορίζεται ο λογάριθμος.`], [[[-Infinity, a, false, false]], T`Για $x < ${a}$ ο λογάριθμος δεν ορίζεται. Γίνεται αρνητικός όταν $0 < x - ${a} < 1$.`], [[[a + 1, Infinity, false, false]], T`Εκεί είναι $x - ${a} > 1$, άρα $f(x) > 0$.`]] }),
        num({ at: at('5.3'), marks: 7, ask: T`Να λύσετε την εξίσωση $\log x + \log(x + ${d}) = \log ${prod}$.`, label: 'x =', v: x, how: T`$x^2 + ${co(d, 'x')} - ${prod} = 0$. Η ρίζα $-${x + d}$ απορρίπτεται, γιατί πρέπει $x > 0$.`, slips: [[-(x + d), T`Αυτή η ρίζα απορρίπτεται: ο $\log x$ ορίζεται μόνο για $x > 0$.`], [(prod - d) / 2, T`Το άθροισμα λογαρίθμων είναι ο λογάριθμος του γινομένου: $x(x + ${d}) = ${prod}$, όχι $x + (x + ${d}) = ${prod}$.`]] }),
      ],
    };
  },
};

/* ---------- Θέμα 3: combination ---------- */

const params3: Maker = {
  id: 'algB-3-parameters', marks: 25, at: [at('4.2'), at('4.3')],
  make: (r) => {
    const a = 1, [b, c] = r.pick([[2, -3], [3, -2], [-1, 4], [-2, 4], [2, -1], [3, -1]] as Array<[number, number]>), lead = r.pick([1, 2]);
    // P = lead (x−1)(x−b)(x−c)
    const A = -lead * (a + b + c), B = lead * (a * b + b * c + a * c), C = -lead * a * b * c, v = r.pick([-1, 2, 3].filter((x) => x !== b && x !== c)), at0 = lead * (v - a) * (v - b) * (v - c);
    const xs = [a, b, c].sort((p, q) => p - q);
    return {
      stem: T`Δίνεται το πολυώνυμο $P(x) = ${co(lead, 'x^3')} + \alpha x^2 + \beta x${plus(C)}$ με $\alpha, \beta \in \mathbb{R}$. Το $x - 1$ είναι παράγοντάς του και το υπόλοιπο της διαίρεσής του με το $x${plus(-v)}$ είναι $${at0}$.`,
      items: [
        num({ at: at('4.2'), marks: 6, ask: T`Να βρείτε το $\alpha$.`, label: 'α =', v: A, how: T`$P(1) = 0$ και $P(${v}) = ${at0}$: δύο εξισώσεις με αγνώστους $\alpha, \beta$.`, slips: [[B, T`Αυτή είναι η τιμή του $\beta$.`]] }),
        num({ at: at('4.2'), marks: 5, ask: T`Να βρείτε το $\beta$.`, label: 'β =', v: B, slips: [[A, T`Αυτή είναι η τιμή του $\alpha$.`]] }),
        list({ at: at('4.3'), marks: 7, ask: T`Να λύσετε την εξίσωση $P(x) = 0$. Γράψτε όλες τις λύσεις, από τη μικρότερη στη μεγαλύτερη.`, v: xs, how: T`$P(x) = ${lead === 1 ? '' : lead}(x - 1)(x${plus(-b)})(x${plus(-c)})$.` }),
        set({ at: at('4.3'), marks: 7, ask: T`Για ποιες τιμές του $x$ η γραφική παράσταση της $P(x)$ βρίσκεται κάτω από τον άξονα $x'x$;`, v: [[-Infinity, xs[0], false, false], [xs[1], xs[2], false, false]], how: T`Λύνουμε την $P(x) < 0$ με πίνακα προσήμων.`, slips: [[[[xs[0], xs[1], false, false], [xs[2], Infinity, false, false]], T`Εκεί η γραφική παράσταση βρίσκεται πάνω από τον άξονα, δηλαδή $P(x) > 0$.`], [[[xs[1], xs[2], false, false]], T`Λείπει το $(-\infty, ${xs[0]})$: εκεί και οι τρεις παράγοντες είναι αρνητικοί.`]] }),
      ],
    };
  },
};
const quadTrig3: Maker = {
  id: 'algB-3-trig', marks: 25, at: [at('3.2'), at('3.3'), at('3.5')],
  make: (r) => {
    // 2t² − (1+2k)t + k = 0 has roots 1/2 and k, where |k| > 1 gives nothing more; t is a sine or a cosine.
    const k = r.pick([1, -1, 2, -3, 3]), cos = r.pick([true, false]);
    const mid = -(1 + 2 * k), f = cos ? T`\sigma\upsilon\nu` : T`\eta\mu`, g = cos ? T`\eta\mu` : T`\sigma\upsilon\nu`;
    const half = cos ? [4, 20] : [2, 10], more = k === 1 ? [cos ? 0 : 6] : k === -1 ? [cos ? 12 : 18] : [];
    const all = [...half, ...more].sort((p, q) => p - q);
    return {
      stem: T`Δίνεται η παράσταση $A(x) = ${2 + k} - 2${g}^2x${coPlus(mid, T`${f} x`)}$, με $x \in [0, 2\pi)$.`,
      items: [
        choice(r, { at: at('3.2'), marks: 7, ask: T`Η $A(x)$ γράφεται:`, options: [T`$2${f}^2x${coPlus(mid, T`${f} x`)}${plus(k)}$`, T`$2${f}^2x${coPlus(mid, T`${f} x`)}${plus(k + 2)}$`, T`$-2${f}^2x${coPlus(mid, T`${f} x`)}${plus(k)}$`, T`$2${f}^2x${coPlus(-mid, T`${f} x`)}${plus(k)}$`], how: T`$${g}^2x = 1 - ${f}^2x$.` }),
        num({ at: at('3.5'), marks: 5, ask: T`Πόσες λύσεις έχει η εξίσωση $A(x) = 0$ στο $[0, 2\pi)$;`, v: all.length, how: T`Με $t = ${f} x$ βρίσκουμε $t = \frac{1}{2}$ ή $t = ${k}$.${Math.abs(k) > 1 ? T` Η $${f} x = ${k}$ είναι αδύνατη.` : ''}`, slips: [[4, Math.abs(k) > 1 ? T`Η $${f} x = ${k}$ δεν έχει λύσεις, γιατί το ${cos ? 'συνημίτονο' : 'ημίτονο'} παίρνει τιμές μόνο από $-1$ ως 1.` : T`Η $${f} x = ${k}$ έχει μία μόνο λύση στο $[0, 2\pi)$, όχι δύο.`], ...((Math.abs(k) === 1 ? [[2, T`Δύο λύσεις δίνει μόνο η $${f} x = \frac{1}{2}$. Υπάρχει και η λύση της $${f} x = ${k}$.`]] : [[1, T`Η $${f} x = \frac{1}{2}$ έχει δύο λύσεις στο $[0, 2\pi)$, όχι μία.`]]) as Array<[number, string]>)] }),
        num({ at: at('3.5'), marks: 4, ask: 'Ποια είναι η μικρότερη λύση της;', label: 'x =', v: twelfth(all[0]), tex: pi(all[0], 12), slips: [[twelfth(all.at(-1)!), 'Αυτή είναι η μεγαλύτερη λύση.'], [twelfth(cos ? 2 : 4), cos ? T`Αυτή η γωνία έχει ημίτονο $\frac{1}{2}$. Εδώ ζητείται το συνημίτονο.` : T`Αυτή η γωνία έχει συνημίτονο $\frac{1}{2}$. Εδώ ζητείται το ημίτονο.`], ...((cos && k === 1 ? [[twelfth(4), T`Αυτή είναι λύση, αλλά υπάρχει και μικρότερη, από την $\sigma\upsilon\nu x = 1$.`]] : []) as Array<[number, string]>)] }),
        num({ at: at('3.5'), marks: 4, ask: 'Ποια είναι η μεγαλύτερη λύση της;', label: 'x =', v: twelfth(all.at(-1)!), tex: pi(all.at(-1)!, 12), slips: [[twelfth(all[0]), 'Αυτή είναι η μικρότερη λύση.'], [twelfth(cos ? 8 : 22), cos ? T`Η γωνία $\pi - \theta$ έχει αντίθετο συνημίτονο. Η δεύτερη λύση της $\sigma\upsilon\nu x = \frac{1}{2}$ είναι $2\pi - \theta$.` : T`Η γωνία $2\pi - \theta$ έχει αντίθετο ημίτονο. Η δεύτερη λύση της $\eta\mu x = \frac{1}{2}$ είναι $\pi - \theta$.`], ...((!cos && k === -1 ? [[twelfth(10), T`Αυτή είναι λύση, αλλά υπάρχει και μεγαλύτερη, από την $\eta\mu x = -1$.`]] : []) as Array<[number, string]>)] }),
        num({ at: at('3.3'), marks: 5, ask: T`Να υπολογίσετε την τιμή $A\left(\pi + ${cos ? pi(1, 3) : pi(1, 6)}\right)$.`, v: 0.5 - mid / 2 + k, tex: nt(0.5 - mid / 2 + k), how: T`$${f}\left(\pi + ${cos ? pi(1, 3) : pi(1, 6)}\right) = -\frac{1}{2}$.`, slips: [[0, T`Αυτή θα ήταν η τιμή αν το ${cos ? 'συνημίτονο' : 'ημίτονο'} ήταν $\frac{1}{2}$. Στη γωνία $\pi + \theta$ αλλάζει πρόσημο.`], [-0.5 - mid / 2 + k, T`Το τετράγωνο του $-\frac{1}{2}$ είναι θετικό: $2 \cdot \frac{1}{4} = \frac{1}{2}$.`]] }),
      ],
    };
  },
};
const base3: Maker = {
  id: 'algB-3-base', marks: 25, at: [at('5.1'), at('4.4')],
  make: (r) => {
    const m = r.pick([1, 2, 3]), q = r.pick([2, 3]), l = q === 2 ? 2 * 4 + m : 3 * 3 + m, base = (l - m) / q, k = r.pick([2, 3]);
    return {
      stem: T`Δίνεται η συνάρτηση $f(x) = \left(\frac{\lambda - ${m}}{${q}}\right)^x$ με παράμετρο $\lambda \in \mathbb{R}$.`,
      items: [
        set({ at: at('5.1'), marks: 7, ask: T`Για ποιες τιμές του $\lambda$ είναι η $f$ γνησίως αύξουσα;`, v: [[m + q, Infinity, false, false]], how: T`Πρέπει $\frac{\lambda - ${m}}{${q}} > 1$.`, slips: [[[[m, m + q, false, false]], 'Τότε η βάση είναι μικρότερη από 1 και η συνάρτηση είναι γνησίως φθίνουσα.'], [[[m, Infinity, false, false]], 'Τότε η βάση είναι απλώς θετική. Για να είναι η συνάρτηση γνησίως αύξουσα, η βάση πρέπει να είναι μεγαλύτερη από 1.'], [[[m + 1, Infinity, false, false]], T`Όταν φεύγει ο παρονομαστής, το 1 πολλαπλασιάζεται και αυτό με το $${q}$: $\lambda - ${m} > ${q}$.`]] }),
        set({ at: at('5.1'), marks: 6, ask: T`Για ποιες τιμές του $\lambda$ είναι η $f$ γνησίως φθίνουσα;`, v: [[m, m + q, false, false]], how: T`Πρέπει $0 < \frac{\lambda - ${m}}{${q}} < 1$.`, slips: [[[[m, m + 1, false, false]], T`Όταν φεύγει ο παρονομαστής, το 1 πολλαπλασιάζεται και αυτό με το $${q}$: $0 < \lambda - ${m} < ${q}$.`], [[[-Infinity, m + q, false, false]], T`Η βάση πρέπει να είναι και θετική: $\lambda > ${m}$.`], [[[m + q, Infinity, false, false]], 'Τότε η βάση είναι μεγαλύτερη από 1 και η συνάρτηση είναι γνησίως αύξουσα.']] }),
        num({ at: at('5.1'), marks: 6, ask: T`Για $\lambda = ${l}$, να λύσετε την εξίσωση $f(x) + f(x + 1) = ${(base + 1) * base ** k}$.`, label: 'x =', v: k, how: T`$${base}^x + ${base} \cdot ${base}^x = ${base + 1} \cdot ${base}^x$, άρα $${base}^x = ${base ** k}$.`, slips: [[base ** k, T`Αυτή είναι η τιμή του $${base}^x$. Ζητείται ο εκθέτης.`]] }),
        set({ at: [at('5.1'), at('4.4')], marks: 6, ask: T`Για $\lambda = ${l}$, να λύσετε την ανίσωση $\frac{f(x) - ${base}}{f(x) + 1} \le 0$.`, v: [[-Infinity, 1, false, true]], how: T`$f(x) + 1 > 0$ για κάθε $x$, άρα αρκεί $${base}^x \le ${base}$.`, slips: [[[[0, 1, false, true]], T`Ο εκθέτης $x$ μπορεί να είναι και αρνητικός ή μηδέν. Θετική είναι πάντα η δύναμη $${base}^x$.`], [[[-Infinity, base, false, true]], T`Αυτή η ανίσωση ισχύει για το $f(x)$, όχι για το $x$: από $${base}^x \le ${base}^1$ βγαίνει $x \le 1$.`], [[[1, Infinity, true, false]], T`Η βάση $${base}$ είναι μεγαλύτερη από 1, οπότε στους εκθέτες η φορά της ανίσωσης δεν αλλάζει.`]] }),
      ],
    };
  },
};
const ln3: Maker = {
  id: 'algB-3-ln', marks: 25, at: [at('5.1'), at('5.2'), at('5.3')],
  make: (r) => {
    const a = r.pick([2, 3, 4]), c = r.pick([2, 3, 5]), y = r.pick([5, 6, 7].filter((v) => v > a));
    // f(x) = ln(e^{2x} − (a+?)…) stays simple: ln(e^x − a)
    return {
      stem: T`Δίνεται η συνάρτηση $f(x) = \ln(e^x - ${a})$.`,
      items: [
        set({ at: at('5.3'), marks: 7, ask: T`Να βρείτε το πεδίο ορισμού της.`, v: [[Math.log(a), Infinity, false, false]], tex: T`(\ln ${a}, +\infty)`, how: T`$e^x > ${a} \Leftrightarrow x > \ln ${a}$.`, slips: [[[[a, Infinity, false, false]], T`Από $e^x > ${a}$ βγαίνει $x > \ln ${a}$, όχι $x > ${a}$.`], [[[0, Infinity, false, false]], T`Θετικό πρέπει να είναι όλο το $e^x - ${a}$, όχι μόνο το $x$.`]] }),
        num({ at: at('5.3'), marks: 6, ask: T`Να λύσετε την εξίσωση $f(x) = \ln ${c}$.`, label: 'x =', v: Math.log(a + c), tex: T`\ln ${a + c}`, how: T`$e^x - ${a} = ${c}$.`, slips: [[a + c, T`Αυτή είναι η τιμή του $e^x$: μένει ο λογάριθμος, $x = \ln ${a + c}$.`], [Math.log(c) + a, T`Ο $\ln(e^x - ${a})$ δεν είναι ίσος με $x - ${a}$. Εξισώνουμε πρώτα τα $e^x - ${a}$ και $${c}$.`], [Math.log(a * c), T`Από $e^x = ${a} + ${c}$ βγαίνει $x = \ln ${a + c}$. Το $\ln ${a} + \ln ${c}$ είναι ο λογάριθμος του γινομένου.`]] }),
        num({ at: at('5.2'), marks: 6, ask: T`Να υπολογίσετε την τιμή $f(2\ln ${y})$.`, v: Math.log(y * y - a), tex: T`\ln ${y * y - a}`, how: T`$e^{2\ln ${y}} = e^{\ln ${y * y}} = ${y * y}$.`, slips: [[Math.log(2 * y - a), T`Ο συντελεστής γίνεται εκθέτης: $e^{2\ln ${y}} = ${y}^2$, όχι $2 \cdot ${y}$.`], [2 * Math.log(y) - a, T`Ο $\ln(e^x - ${a})$ δεν είναι ίσος με $x - ${a}$: υπολογίζουμε πρώτα το $e^x - ${a}$.`], [y * y - a, T`Αυτή είναι η τιμή του $e^x - ${a}$: μένει ο λογάριθμός της.`]] }),
        choice(r, { at: [at('5.1'), at('5.3')], marks: 6, ask: T`Αν $x_1 < x_2$ είναι στο πεδίο ορισμού της, τότε:`, options: [T`$f(x_1) < f(x_2)$, άρα η $f$ είναι γνησίως αύξουσα.`, T`$f(x_1) > f(x_2)$, άρα η $f$ είναι γνησίως φθίνουσα.`, T`$f(x_1) = f(x_2)$, άρα η $f$ είναι σταθερή.`, T`Δεν μπορούμε να συγκρίνουμε τις $f(x_1)$ και $f(x_2)$.`], how: T`$e^{x_1} < e^{x_2} \Rightarrow e^{x_1} - ${a} < e^{x_2} - ${a}$ και η $\ln$ είναι γνησίως αύξουσα.` }),
      ],
    };
  },
};
const parabola3: Maker = {
  id: 'algB-3-parabola', marks: 25, at: [at('1.1'), at('2.1'), at('2.2')],
  make: (r) => {
    const h = r.pick([1, 2, 3, -1, -2]), v = r.pick([-4, -1, 2, 3]), d = r.pick([1, 2, 3]), x1 = h + 1, x2 = h - d - 1, f = (x: number) => (x - h) ** 2 + v;
    const b = -2 * h, c = h * h + v;
    return {
      stem: T`Δίνεται η συνάρτηση $f(x) = x^2 + \beta x + \gamma$ με $\beta, \gamma \in \mathbb{R}$. Η γραφική της παράσταση περνά από τα σημεία $A(${x1}, ${f(x1)})$ και $B(${x2}, ${f(x2)})$.`,
      items: [
        num({ at: at('1.1'), marks: 6, ask: T`Να γράψετε και να λύσετε το σύστημα με αγνώστους $\beta, \gamma$. Ποια είναι η τιμή του $\beta$;`, label: 'β =', v: b, how: T`$\begin{cases} ${co(x1, T`\beta`) ? `${co(x1, T`\beta`)} + ` : ''}\gamma = ${f(x1) - x1 * x1} \\ ${co(x2, T`\beta`) ? `${co(x2, T`\beta`)} + ` : ''}\gamma = ${f(x2) - x2 * x2} \end{cases}$`, slips: [[c, T`Αυτή είναι η τιμή του $\gamma$.`], [x1 + x2 + b, T`Στις εξισώσεις ξεχάστηκε το $x^2$: για το $A$ είναι $(${x1})^2 + \beta \cdot (${x1}) + \gamma = ${f(x1)}$.`], [b * (x1 - x2), T`Μένει η διαίρεση με τον συντελεστή του $\beta$, το $${x1 - x2}$.`]] }),
        num({ at: at('1.1'), marks: 5, ask: T`Ποια είναι η τιμή του $\gamma$;`, label: 'γ =', v: c, slips: [[b, T`Αυτή είναι η τιμή του $\beta$.`], [c + x1 * x1, T`Στην εξίσωση του σημείου $A$ λείπει το $x^2 = ${x1 * x1}$.`]] }),
        num({ at: at('2.1'), marks: 7, ask: T`Να γράψετε την $f$ στη μορφή $(x - \kappa)^2 + \mu$. Ποια είναι η ελάχιστη τιμή της;`, v, how: T`$f(x) = (x${plus(-h)})^2${plus(v)}$.`, slips: [[h, T`Αυτό είναι το $\kappa$, η τιμή του $x$ στην κορυφή. Η ελάχιστη τιμή είναι το $\mu$.`], [c, T`Αυτή είναι η τιμή $f(0) = \gamma$. Η $f$ γίνεται ελάχιστη όταν μηδενίζεται το τετράγωνο.`], [c + h * h, T`Για να σχηματιστεί το τετράγωνο προσθέσαμε το $${h * h}$, άρα πρέπει και να το αφαιρέσουμε από το $\gamma$.`]] }),
        choice(r, { at: at('2.2'), marks: 7, ask: T`Με ποια μετατόπιση της παραβολής $y = x^2$ προκύπτει η $C_f$;`, options: [
          ...[[h, v], [-h, v], [h, -v], [-h, -v]].map(([p, q]) => `${Math.abs(p)} ${Math.abs(p) === 1 ? 'μονάδα' : 'μονάδες'} ${p > 0 ? 'δεξιά' : 'αριστερά'} και ${Math.abs(q)} ${Math.abs(q) === 1 ? 'μονάδα' : 'μονάδες'} ${q > 0 ? 'πάνω' : 'κάτω'}`)] }),
      ],
    };
  },
};
const wave3: Maker = {
  id: 'algB-3-wave', marks: 25, at: [at('3.4'), at('3.5'), at('1.1')],
  make: (r) => {
    const top = r.pick([5, 6, 7, 8]), low = top - 2 * r.pick([1, 2, 3]), a = (top - low) / 2, c = (top + low) / 2, w = r.pick([2, 4]);
    return {
      stem: T`Η συνάρτηση $f(x) = \alpha\,\eta\mu(\omega x) + \beta$, με $\alpha, \omega > 0$, έχει μέγιστη τιμή $${top}$, ελάχιστη τιμή $${low}$ και περίοδο $${pi(2, w)}$.`,
      items: [
        num({ at: [at('3.4'), at('1.1')], marks: 6, ask: T`Να βρείτε το $\alpha$.`, label: 'α =', v: a, how: T`$\alpha + \beta = ${top}$ και $-\alpha + \beta = ${low}$.`, slips: [[top, T`Η μέγιστη τιμή είναι $\alpha + \beta$, όχι μόνο $\alpha$.`], [top - low, T`Αυτό είναι το $2\alpha$: όλη η απόσταση από την ελάχιστη ως τη μέγιστη τιμή.`], [c, T`Αυτή είναι η τιμή του $\beta$.`]] }),
        num({ at: [at('3.4'), at('1.1')], marks: 5, ask: T`Να βρείτε το $\beta$.`, label: 'β =', v: c, slips: [[a, T`Αυτή είναι η τιμή του $\alpha$.`], [top + low, T`Αυτό είναι το $2\beta$: μένει η διαίρεση με το 2.`]] }),
        num({ at: at('3.4'), marks: 6, ask: T`Να βρείτε το $\omega$.`, label: 'ω =', v: w, how: T`$\frac{2\pi}{\omega} = ${pi(2, w)}$.`, slips: [[(2 * Math.PI) / w, T`Αυτή είναι η περίοδος. Από $T = \frac{2\pi}{\omega}$ βγαίνει $\omega = \frac{2\pi}{T}$.`], [w / 2, T`Βάλατε $\pi$ στη θέση του $2\pi$: $\omega = \frac{2\pi}{T}$.`], [1 / w, T`Η διαίρεση έγινε ανάποδα: $\omega = \frac{2\pi}{T}$.`]] }),
        num({ at: at('3.5'), marks: 8, ask: T`Ποια είναι η μικρότερη θετική λύση της εξίσωσης $f(x) = ${nt(c + a / 2)}$;`, label: 'x =', v: Math.PI / (6 * w), tex: pi(1, 6 * w), how: T`$\eta\mu(${w}x) = \frac{1}{2}$, άρα $${w}x = \frac{\pi}{6}$ για την πρώτη θετική λύση.`, slips: [[Math.PI / 6, T`Αυτή είναι η τιμή του $${w}x$: μένει η διαίρεση με το $${w}$.`], [(5 * Math.PI) / (6 * w), T`Αυτή είναι η δεύτερη θετική λύση, από $${w}x = \pi - \frac{\pi}{6}$. Υπάρχει μικρότερη.`], [(w * Math.PI) / 6, T`Πολλαπλασιάσατε με το $${w}$. Από $${w}x = \frac{\pi}{6}$ βγαίνει $x$ με διαίρεση.`]] }),
      ],
    };
  },
};

/* ---------- Θέμα 4: problems ---------- */

const tide4: Maker = {
  id: 'algB-4-tide', marks: 25, at: [at('3.4'), at('3.5')],
  make: (r) => {
    const c = r.pick([5, 6, 8]), a = r.pick([2, 4]);
    return {
      stem: T`Το βάθος του νερού σε ένα λιμάνι, $t$ ώρες μετά τα μεσάνυχτα, είναι $h(t) = ${c} + ${a}\,\eta\mu\left(\frac{\pi t}{6}\right)$ μέτρα, με $0 \le t \le 24$.`,
      items: [
        num({ at: at('3.4'), marks: 5, ask: 'Ποιο είναι το μεγαλύτερο βάθος του νερού;', unit: 'm', v: c + a, slips: [[c, 'Αυτό είναι το μέσο βάθος, όταν το ημίτονο είναι 0. Μέγιστο γίνεται όταν το ημίτονο είναι 1.'], [c - a, 'Αυτό είναι το μικρότερο βάθος, όταν το ημίτονο είναι −1.'], [a, T`Τόσο ανεβαίνει το νερό πάνω από τα $${c}$ μέτρα: προσθέτουμε και αυτά.`]] }),
        num({ at: at('3.4'), marks: 6, ask: T`Κάθε πόσες ώρες επαναλαμβάνεται το φαινόμενο; (περίοδος της $h$)`, unit: 'h', v: 12, how: T`$\frac{2\pi}{\pi/6}$.`, slips: [[6, T`Σε 6 ώρες το ημίτονο κάνει μισό κύκλο. Η περίοδος είναι $\frac{2\pi}{\pi/6}$.`], [24, 'Τόσο διαρκεί όλη η μέρα. Μέσα σε αυτήν το φαινόμενο επαναλαμβάνεται δύο φορές.'], [Math.PI / 6, T`Αυτός είναι ο συντελεστής $\omega$ του $t$. Η περίοδος είναι $\frac{2\pi}{\omega}$.`]] }),
        num({ at: at('3.5'), marks: 7, ask: 'Ποια ώρα, για πρώτη φορά, το βάθος γίνεται ελάχιστο; Γράψτε πόσες ώρες μετά τα μεσάνυχτα.', label: 't =', v: 9, how: T`$\eta\mu\left(\frac{\pi t}{6}\right) = -1 \Leftrightarrow \frac{\pi t}{6} = \frac{3\pi}{2}$.`, slips: [[3, 'Τότε το βάθος γίνεται μέγιστο, γιατί το ημίτονο είναι 1. Ελάχιστο γίνεται όταν είναι −1.'], [6, 'Τότε το ημίτονο είναι 0 και το νερό συνεχίζει να κατεβαίνει. Ελάχιστο γίνεται όταν είναι −1.'], [21, 'Αυτή είναι η δεύτερη φορά. Η πρώτη είναι μία περίοδο νωρίτερα.'], [(3 * Math.PI) / 2, T`Αυτή είναι η τιμή του $\frac{\pi t}{6}$: μένει να λυθεί ως προς $t$.`]] }),
        set({ at: [at('3.4'), at('3.5')], marks: 7, ask: T`Ένα πλοίο χρειάζεται βάθος τουλάχιστον $${c + a / 2}$ μέτρα. Σε ποιο χρονικό διάστημα των πρώτων $12$ ωρών μπορεί να μένει στο λιμάνι;`, v: [[1, 5, true, true]], how: T`$\eta\mu\left(\frac{\pi t}{6}\right) \ge \frac{1}{2}$, δηλαδή $\frac{\pi}{6} \le \frac{\pi t}{6} \le \frac{5\pi}{6}$.`, slips: [[[[Math.PI / 6, (5 * Math.PI) / 6, true, true]], T`Αυτό είναι το διάστημα του $\frac{\pi t}{6}$: μένει να λυθεί ως προς $t$.`], [[[0, 6, true, true]], T`Σε αυτό το διάστημα το βάθος είναι τουλάχιστον $${c}$ μέτρα. Το πλοίο χρειάζεται $${c + a / 2}$.`], [[[1, 3, true, true]], 'Στις 3 ώρες το βάθος γίνεται μέγιστο. Μετά κατεβαίνει, αλλά φτάνει για το πλοίο ακόμη λίγες ώρες.']] }),
      ],
    };
  },
};
const box4: Maker = {
  id: 'algB-4-box', marks: 25, at: [at('4.1'), at('4.3')],
  make: (r) => {
    // x(a−2x)² = v with an integer solution and a second one that is a root of a quadratic.
    const [a, x] = r.pick([[12, 1], [10, 1], [14, 2], [18, 2], [16, 2], [20, 2]] as Array<[number, number]>), v = x * (a - 2 * x) ** 2;
    return {
      stem: T`Από κάθε γωνία ενός τετράγωνου χαρτονιού πλευράς $${a}$ cm κόβουμε ένα τετράγωνο πλευράς $x$ cm και διπλώνουμε τις άκρες, ώστε να γίνει ανοιχτό κουτί με ύψος $x$.`,
      items: [
        formula({ at: at('4.1'), marks: 7, ask: T`Να γράψετε τον όγκο του κουτιού ως συνάρτηση του $x$.`, label: 'V(x) =', src: `x*(${a}-2*x)^2`, tex: `x(${a} - 2x)^2`, how: T`Βάση: τετράγωνο πλευράς $${a} - 2x$.`, slips: [[`x*(${a}-x)^2`, T`Κόβουμε $x$ και από τις δύο άκρες κάθε πλευράς: η βάση έχει πλευρά $${a} - 2x$.`], [`x*(${a}-2*x)`, T`Η βάση είναι τετράγωνο: το εμβαδόν της είναι $(${a} - 2x)^2$.`], [`(${a}-2*x)^2`, T`Αυτό είναι το εμβαδόν της βάσης: για τον όγκο πολλαπλασιάζεται με το ύψος $x$.`]] }),
        set({ at: at('4.1'), marks: 5, ask: T`Ποιες τιμές μπορεί να πάρει το $x$;`, v: [[0, a / 2, false, false]], how: T`$x > 0$ και $${a} - 2x > 0$.`, slips: [[[[0, a, false, false]], T`Κόβουμε $x$ και από τις δύο άκρες κάθε πλευράς, άρα πρέπει $2x < ${a}$.`], [[[-Infinity, a / 2, false, false]], T`Το $x$ είναι μήκος, άρα πρέπει και $x > 0$.`], [[[0, Infinity, false, false]], T`Πρέπει να μένει και βάση: $${a} - 2x > 0$.`]] }),
        num({ at: at('4.3'), marks: 6, ask: T`Ο όγκος του κουτιού είναι $${v}$ cm³ και το $x$ είναι ακέραιος. Να βρείτε το $x$.`, label: 'x =', unit: 'cm', v: x, how: T`$x(${a} - 2x)^2 = ${v}$: δοκιμάζουμε τους διαιρέτες.`, slips: [[a - 2 * x, T`Αυτή είναι η πλευρά της βάσης. Ζητείται το $x$, το ύψος του κουτιού.`]] }),
        formula({ at: at('4.3'), marks: 7, ask: T`Η εξίσωση $V(x) = ${v}$ γράφεται $4(x - ${x}) \cdot \pi(x) = 0$. Να βρείτε το πολυώνυμο $\pi(x)$.`, label: 'π(x) =', src: `x^2${p0(x - a)}*x+${v / (4 * x)}`, tex: `x^2${coPlus(x - a, 'x')} + ${v / (4 * x)}`, how: T`$4x^3 - ${4 * a}x^2 + ${a * a}x - ${v} = 0$ και σχήμα Horner με $\rho = ${x}$.`, slips: [[`4*(x^2+(${x - a})*x+(${v / (4 * x)}))`, 'Το 4 έχει ήδη βγει κοινός παράγοντας, μπροστά από την παρένθεση.'], [`x^2+(${-a - x})*x+(${(a * a) / 4 + x * (a + x)})`, T`Στο σχήμα Horner μπήκε το $-${x}$. Ο παράγοντας $x - ${x}$ μηδενίζεται για $x = ${x}$.`]] }),
      ],
    };
  },
};
const bacteria4: Maker = {
  id: 'algB-4-bacteria', marks: 25, at: [at('5.1'), at('5.2')],
  make: (r) => {
    const q = r.pick([100, 200, 500]), d = r.pick([2, 3, 4]), k = r.pick([3, 4, 5]), m = r.pick([10, 100, 5]);
    return {
      stem: T`Μια καλλιέργεια έχει αρχικά $${q}$ βακτήρια και ο πληθυσμός της διπλασιάζεται κάθε $${d}$ ώρες.`,
      items: [
        formula({ at: at('5.1'), marks: 7, ask: T`Να γράψετε το πλήθος $N(t)$ των βακτηρίων μετά από $t$ ώρες.`, label: 'N(t) =', src: `${q}*2^(t/${d})`, tex: T`${q} \cdot 2^{t/${d}}`, how: T`Σε $t$ ώρες γίνονται $\frac{t}{${d}}$ διπλασιασμοί.`, slips: [[`${q}*2^t`, T`Ο πληθυσμός διπλασιάζεται κάθε $${d}$ ώρες, όχι κάθε ώρα: ο εκθέτης είναι $\frac{t}{${d}}$.`], [`${q}*2^(${d}*t)`, T`Σε $t$ ώρες γίνονται $\frac{t}{${d}}$ διπλασιασμοί: διαιρούμε, δεν πολλαπλασιάζουμε.`], [`${q}*2*t/${d}`, T`Κάθε διπλασιασμός γίνεται πάνω στον προηγούμενο πληθυσμό, άρα το $\frac{t}{${d}}$ μπαίνει στον εκθέτη του 2.`]] }),
        num({ at: at('5.1'), marks: 5, ask: T`Πόσα βακτήρια υπάρχουν μετά από $${2 * d}$ ώρες;`, v: 4 * q, slips: [[2 * q, T`Αυτά υπάρχουν μετά από $${d}$ ώρες. Στις $${2 * d}$ ώρες έχουν γίνει δύο διπλασιασμοί.`], [3 * q, T`Στον δεύτερο διπλασιασμό διπλασιάζονται όλα τα $${2 * q}$ βακτήρια, όχι μόνο τα αρχικά.`], [q * 2 ** (2 * d), T`Σε $${2 * d}$ ώρες γίνονται 2 διπλασιασμοί, όχι $${2 * d}$.`]] }),
        num({ at: at('5.1'), marks: 6, ask: T`Μετά από πόσες ώρες τα βακτήρια είναι $${q * 2 ** k}$;`, unit: 'h', v: k * d, how: T`$2^{t/${d}} = ${2 ** k} = 2^{${k}}$.`, slips: [[k, T`Τόσοι είναι οι διπλασιασμοί. Ο καθένας διαρκεί $${d}$ ώρες.`], [k / d, T`Από $\frac{t}{${d}} = ${k}$ το $t$ βγαίνει με πολλαπλασιασμό.`], [2 ** k, 'Τόσες φορές μεγάλωσε ο πληθυσμός. Ζητείται σε πόσες ώρες έγινε αυτό.']] }),
        num({ at: at('5.2'), marks: 7, ask: T`Μετά από πόσες ώρες ο πληθυσμός γίνεται $${m}$ φορές ο αρχικός; Γράψτε την ακριβή τιμή με λογαρίθμους ή στρογγυλοποιήστε σε δύο δεκαδικά.`, unit: 'h', v: (d * Math.log(m)) / Math.log(2), tex: m === 5 ? T`\frac{${d}\log 5}{\log 2}` : T`\frac{${d * Math.log10(m)}}{\log 2}`, how: T`$2^{t/${d}} = ${m} \Leftrightarrow \frac{t}{${d}}\log 2 = \log ${m}$.`, slips: [[Math.log2(m), T`Τόσοι είναι οι διπλασιασμοί, το $\frac{t}{${d}}$. Μένει ο πολλαπλασιασμός με το $${d}$.`], [d * Math.log10(m), T`Λείπει η διαίρεση με το $\log 2$.`], [d * Math.log10(m / 2), T`Το $\frac{\log ${m}}{\log 2}$ είναι πηλίκο δύο λογαρίθμων, όχι ο λογάριθμος του πηλίκου.`]] }),
      ],
    };
  },
};
const quake4: Maker = {
  id: 'algB-4-quake', marks: 25, at: [at('5.2'), at('5.3')],
  make: (r) => {
    const k = r.int(3, 6), d = r.pick([1, 2, 3]), c = r.pick([2, 3, 5]);
    return {
      stem: T`Το μέγεθος $R$ ενός σεισμού με ένταση $I$ είναι $R(I) = \log\frac{I}{I_0}$, όπου $I_0 > 0$ σταθερή ελάχιστη ένταση και $I \ge I_0$.`,
      items: [
        num({ at: at('5.2'), marks: 5, ask: T`Ποιο είναι το μέγεθος ενός σεισμού με ένταση $I = 10^{${k}} I_0$;`, label: 'R =', v: k, slips: [[10 ** k, T`Αυτός είναι ο λόγος $\frac{I}{I_0}$. Το μέγεθος είναι ο λογάριθμός του.`]] }),
        num({ at: at('5.2'), marks: 7, ask: T`Ένας σεισμός έχει μέγεθος κατά $${d}$ μεγαλύτερο από έναν άλλον. Πόσες φορές μεγαλύτερη είναι η έντασή του;`, v: 10 ** d, how: T`$I = I_0 \cdot 10^R$, άρα ο λόγος των εντάσεων είναι $10^{${d}}$.`, slips: [[d, 'Τόσο διαφέρουν τα μεγέθη. Οι εντάσεις είναι δυνάμεις του 10.'], [10 * d, T`Κάθε μονάδα στο μέγεθος πολλαπλασιάζει την ένταση με το 10: $10^{${d}}$, όχι $10 \cdot ${d}$.`]] }),
        num({ at: at('5.2'), marks: 7, ask: T`Η ένταση ενός σεισμού με μέγεθος $${k}$ γίνεται $${c}$ φορές μεγαλύτερη. Ποιο είναι το νέο μέγεθος; Γράψτε την ακριβή τιμή ή στρογγυλοποιήστε σε δύο δεκαδικά.`, label: 'R =', v: k + Math.log10(c), tex: T`${k} + \log ${c}`, how: T`$\log\frac{${c}I}{I_0} = \log ${c} + \log\frac{I}{I_0}$.`, slips: [[k * c, T`Η ένταση πολλαπλασιάζεται με το $${c}$, όχι το μέγεθος. Στο μέγεθος προστίθεται το $\log ${c}$.`], [k + c, T`Στο μέγεθος προστίθεται το $\log ${c}$, όχι το ίδιο το $${c}$.`], [k + Math.log(c), T`Ο τύπος έχει δεκαδικό λογάριθμο, $\log$. Εσείς βάλατε τον φυσικό, $\ln$.`]] }),
        choice(r, { at: at('5.3'), marks: 6, ask: T`Αν $I_1 < I_2$, τι ισχύει για τα μεγέθη;`, options: [T`$R(I_1) < R(I_2)$, γιατί η $\log x$ είναι γνησίως αύξουσα.`, T`$R(I_1) > R(I_2)$, γιατί η $\log x$ είναι γνησίως φθίνουσα.`, T`$R(I_1) = R(I_2)$, γιατί το $I_0$ είναι σταθερό.`, T`Εξαρτάται από την τιμή του $I_0$.`] }),
      ],
    };
  },
};
const tickets4: Maker = {
  id: 'algB-4-tickets', marks: 25, at: [at('1.1'), at('2.1')],
  make: (r) => {
    const a = r.pick([8, 10, 12]), b = r.pick([5, 6]), x = 10 * r.int(5, 12), y = 10 * r.int(4, 9), k = r.pick([5, 10]), m = r.int(2, 4);
    const top = k * ((a + a + 2 * m) / 2) ** 2;
    return {
      stem: T`Σε μια συναυλία κόπηκαν $${x + y}$ εισιτήρια, κανονικά προς $${a}$ ευρώ και μαθητικά προς $${b}$ ευρώ. Οι εισπράξεις ήταν $${a * x + b * y}$ ευρώ.`,
      items: [
        num({ at: at('1.1'), marks: 7, ask: 'Πόσα κανονικά εισιτήρια κόπηκαν;', v: x, how: T`$\begin{cases} x + y = ${x + y} \\ ${a}x + ${b}y = ${a * x + b * y} \end{cases}$`, slips: [[y, 'Αυτά είναι τα μαθητικά εισιτήρια.'], [(a - b) * x, T`Μένει η διαίρεση με τη διαφορά των τιμών, $${a} - ${b} = ${a - b}$.`], [(a * x + b * y) / a, 'Διαιρέσατε όλες τις εισπράξεις με την κανονική τιμή, όμως μέρος τους είναι από τα μαθητικά εισιτήρια.']] }),
        num({ at: at('1.1'), marks: 5, ask: 'Πόσα μαθητικά εισιτήρια κόπηκαν;', v: y, slips: [[x, 'Αυτά είναι τα κανονικά εισιτήρια.'], [(a - b) * y, T`Μένει η διαίρεση με τη διαφορά των τιμών, $${a} - ${b} = ${a - b}$.`]] }),
        num({ at: at('2.1'), marks: 7, ask: T`Για την επόμενη συναυλία, με τιμή $x$ ευρώ τα έσοδα υπολογίζονται σε $E(x) = ${top} - ${k}(x - ${a + m})^2$ ευρώ. Για ποια τιμή του εισιτηρίου τα έσοδα γίνονται μέγιστα;`, unit: '€', v: a + m, how: T`$-${k}(x - ${a + m})^2 \le 0$, με ισότητα για $x = ${a + m}$.`, slips: [[top, 'Αυτά είναι τα μέγιστα έσοδα. Ζητείται η τιμή του εισιτηρίου.'], [-(a + m), T`Το τετράγωνο μηδενίζεται όταν $x - ${a + m} = 0$, δηλαδή $x = ${a + m}$.`]] }),
        num({ at: at('2.1'), marks: 6, ask: T`Με άλλη τιμή, μεγαλύτερη από $${a}$ ευρώ, τα έσοδα είναι ίσα με τα έσοδα της τιμής των $${a}$ ευρώ. Ποια είναι αυτή η τιμή;`, unit: '€', v: a + 2 * m, how: T`Συμμετρικά ως προς την τιμή $${a + m}$.`, slips: [[a + m, 'Με αυτή την τιμή τα έσοδα γίνονται μέγιστα. Ζητείται η συμμετρική των αρχικών ως προς αυτήν.'], [a, 'Αυτή είναι η τιμή που δόθηκε. Ζητείται η άλλη, με τα ίδια έσοδα.'], [2 * m, T`Τόσο απέχουν οι δύο τιμές: προσθέτουμε ακόμη τα $${a}$ ευρώ.`]] }),
      ],
    };
  },
};
const cooling4: Maker = {
  id: 'algB-4-cooling', marks: 25, at: [at('5.1'), at('5.3')],
  make: (r) => {
    const room = r.pick([20, 22, 24]), gap = r.pick([64, 48, 32]), d = r.pick([5, 10]), k = r.pick([2, 3]);
    return {
      stem: T`Ένας καφές θερμοκρασίας $${room + gap}^\circ$C μένει σε δωμάτιο θερμοκρασίας $${room}^\circ$C. Μετά από $t$ λεπτά η θερμοκρασία του είναι $\theta(t) = ${room} + ${gap} \cdot \left(\frac{1}{2}\right)^{t/${d}}$ βαθμοί Κελσίου.`,
      items: [
        num({ at: at('5.1'), marks: 5, ask: T`Ποια είναι η θερμοκρασία του μετά από $${d}$ λεπτά;`, unit: '°C', v: room + gap / 2, slips: [[gap / 2, T`Λείπει η θερμοκρασία του δωματίου: προσθέτουμε τους $${room}$ βαθμούς.`], [(room + gap) / 2, 'Στο μισό πέφτει η διαφορά από το δωμάτιο, όχι όλη η θερμοκρασία του καφέ.'], [room + gap, 'Αυτή είναι η αρχική θερμοκρασία.']] }),
        num({ at: at('5.1'), marks: 7, ask: T`Μετά από πόσα λεπτά η θερμοκρασία του είναι $${room + gap / 2 ** k}^\circ$C;`, unit: 'min', v: k * d, how: T`$\left(\frac{1}{2}\right)^{t/${d}} = \frac{1}{${2 ** k}}$.`, slips: [[k, T`Τόσες φορές έγινε μισή η διαφορά από το δωμάτιο. Κάθε φορά περνούν $${d}$ λεπτά.`], [d * 2 ** k, T`Στον εκθέτη μπαίνει το $${k}$, όχι το $${2 ** k}$: $\frac{1}{${2 ** k}} = \left(\frac{1}{2}\right)^{${k}}$.`]] }),
        choice(r, { at: at('5.1'), marks: 6, ask: T`Μπορεί ο καφές να γίνει πιο κρύος από το δωμάτιο, σύμφωνα με τον τύπο;`, options: [T`Όχι, γιατί $\left(\frac{1}{2}\right)^{t/${d}} > 0$ για κάθε $t$.`, T`Ναι, γιατί η $\theta$ είναι γνησίως φθίνουσα.`, T`Ναι, μετά από $${8 * d}$ λεπτά.`, T`Όχι, γιατί η $\theta$ είναι γνησίως αύξουσα.`] }),
        num({ at: at('5.3'), marks: 7, ask: T`Μετά από πόσα λεπτά η θερμοκρασία του είναι $${room + 10}^\circ$C; Γράψτε την ακριβή τιμή ή στρογγυλοποιήστε σε δύο δεκαδικά.`, unit: 'min', v: (d * Math.log(gap / 10)) / Math.log(2), tex: T`\frac{${d}\ln ${nt(gap / 10)}}{\ln 2}`, how: T`$\left(\frac{1}{2}\right)^{t/${d}} = \frac{10}{${gap}} \Leftrightarrow \frac{t}{${d}}\ln 2 = \ln\frac{${gap}}{10}$.`, slips: [[Math.log2(gap / 10), T`Αυτή είναι η τιμή του $\frac{t}{${d}}$: μένει ο πολλαπλασιασμός με το $${d}$.`], [d * Math.log2((room + gap) / (room + 10)), T`Πρώτα αφαιρούμε τη θερμοκρασία του δωματίου: μισή γίνεται η διαφορά από το δωμάτιο, από $${gap}$ βαθμούς σε 10.`], [-d * Math.log2(gap / 10), T`Ο χρόνος βγαίνει θετικός: ο $\ln\frac{10}{${gap}}$ είναι αρνητικός, όπως και ο $\ln\frac{1}{2}$.`]] }),
      ],
    };
  },
};
const arch4: Maker = {
  id: 'algB-4-arch', marks: 25, at: [at('2.1'), at('2.2'), at('4.4')],
  make: (r) => {
    const a = r.pick([3, 4, 5]), h = a * a, w = r.int(1, a - 1), y = h - w * w;
    return {
      stem: T`Η αψίδα μιας σήραγγας έχει σχήμα παραβολής. Σε κάθε σημείο του δρόμου που απέχει $x$ μέτρα από την αριστερή άκρη, το ύψος της είναι $f(x) = ${h} - (x - ${a})^2$ μέτρα.`,
      items: [
        num({ at: at('2.1'), marks: 5, ask: 'Ποιο είναι το μεγαλύτερο ύψος της σήραγγας;', unit: 'm', v: h, slips: [[a, T`Σε αυτή την απόσταση από την άκρη βρίσκεται το ψηλότερο σημείο. Το ύψος εκεί είναι $f(${a})$.`]] }),
        num({ at: at('2.1'), marks: 6, ask: 'Ποιο είναι το πλάτος του δρόμου μέσα στη σήραγγα;', unit: 'm', v: 2 * a, how: T`$f(x) = 0 \Leftrightarrow x = 0$ ή $x = ${2 * a}$.`, slips: [[a, 'Αυτό είναι το μισό πλάτος, από την άκρη ως το μέσο του δρόμου.'], [h, 'Αυτό είναι το μεγαλύτερο ύψος της σήραγγας.']] }),
        formula({ at: at('2.2'), marks: 7, ask: T`Μετακινούμε την αρχή των αξόνων στο μέσο του δρόμου, δηλαδή μετατοπίζουμε την καμπύλη $${a}$ μέτρα προς τα αριστερά. Ποιος είναι ο νέος τύπος;`, label: 'g(x) =', src: `${h}-x^2`, tex: `${h} - x^2`, how: T`$g(x) = f(x + ${a})$.`, slips: [[`${h}-(x-${2 * a})^2`, T`Αυτή είναι μετατόπιση προς τα δεξιά. Προς τα αριστερά το $x$ γίνεται $x + ${a}$.`], [`${h}-(x+${a})^2`, T`Το $x + ${a}$ μπαίνει στη θέση του $x$, όχι της παρένθεσης: $(x + ${a}) - ${a} = x$.`], [`-x^2`, 'Η μετατόπιση είναι μόνο οριζόντια: το μεγαλύτερο ύψος μένει ίδιο.']] }),
        num({ at: [at('2.1'), at('4.4')], marks: 7, ask: T`Ένα φορτηγό ύψους $${y}$ m περνά ακριβώς από τη μέση. Ποιο είναι το μεγαλύτερο δυνατό πλάτος του;`, unit: 'm', v: 2 * w, how: T`$${h} - x^2 = ${y} \Leftrightarrow x = \sqrt{${w * w}} = ${w}$ από κάθε πλευρά.`, slips: [[w, 'Τόσο απέχει κάθε πλευρά του από τη μέση. Το πλάτος είναι το διπλάσιο.'], [w * w, T`Αυτό είναι το $x^2$: μένει η ρίζα, και μετά ο διπλασιασμός για τις δύο πλευρές.`], [a + w, 'Αυτή είναι η απόσταση της μίας πλευράς του από την αριστερή άκρη του δρόμου.']] }),
      ],
    };
  },
};

export const ALGEBRA_B: Record<'1' | '2' | '3' | '4', Maker[]> = {
  1: [firstTheme('algB-1', PROOFS, ALGEBRA_B_TF)],
  2: [system2, mono2, shift2, triangle2, identity2, reduce2, wave2, trigEq2, poly2, divide2, cubic2, reduced2, exp2, logs2, logFn2],
  3: [params3, quadTrig3, base3, ln3, parabola3, wave3],
  4: [tide4, box4, bacteria4, quake4, tickets4, cooling4, arch4],
};
export const ALGEBRA_B_PROOFS = proofSingles(PROOFS);

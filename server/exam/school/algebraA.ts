/** Άλγεβρα Α΄ Λυκείου, in the form of the exams inside the school: written by us, every answer worked out from the numbers in the question. */
import { S, co, coPlus, formula, frac, list, nt, num, plus, root, set, type Maker, type Statement } from '../kit';
import { firstTheme, proofSingles, type Proof } from './theme1';

const T = String.raw;
const at = (p: string) => `2364/${p}`;

/* ---------- Θέμα 1 ---------- */

const PROOFS: Proof[] = [
  { at: at('2.1'), ask: T`Να αποδείξετε ότι: αν $\alpha + \beta + \gamma = 0$, τότε $\alpha^3 + \beta^3 + \gamma^3 = 3\alpha\beta\gamma$.`,
    criteria: [[T`Από την υπόθεση γράφει $\alpha = -(\beta + \gamma)$`, 4], [T`Αντικαθιστά και αναπτύσσει: $-(\beta + \gamma)^3 + \beta^3 + \gamma^3 = -3\beta^2\gamma - 3\beta\gamma^2$`, 6], [T`Παραγοντοποιεί σε $-3\beta\gamma(\beta + \gamma)$ και, αφού $\beta + \gamma = -\alpha$, καταλήγει στο $3\alpha\beta\gamma$`, 5]] },
  { at: at('2.1'), ask: T`Να αποδείξετε ότι: αν το τετράγωνο ενός ακεραίου αριθμού $\alpha$ είναι άρτιος, τότε και ο $\alpha$ είναι άρτιος.`,
    criteria: [[T`Υποθέτει ότι ο $\alpha$ είναι περιττός: $\alpha = 2\kappa + 1$, $\kappa \in \mathbb{Z}$`, 5], [T`Υπολογίζει $\alpha^2 = 4\kappa^2 + 4\kappa + 1 = 2(2\kappa^2 + 2\kappa) + 1$, δηλαδή περιττός`, 6], [T`Βρίσκει ότι αυτό αντιβαίνει στην υπόθεση, άρα ο $\alpha$ είναι άρτιος`, 4]] },
  { at: at('2.2'), ask: T`Να αποδείξετε ότι για όλους τους πραγματικούς αριθμούς $\alpha, \beta$ ισχύει $\alpha^2 + \beta^2 \ge 2\alpha\beta$. Στη συνέχεια, να αποδείξετε ότι, αν $\alpha > 0$, τότε $\alpha + \frac{1}{\alpha} \ge 2$.`,
    criteria: [[T`$\alpha^2 + \beta^2 \ge 2\alpha\beta \Leftrightarrow \alpha^2 - 2\alpha\beta + \beta^2 \ge 0$`, 4], [T`$\Leftrightarrow (\alpha - \beta)^2 \ge 0$, που ισχύει`, 4], [T`Πολλαπλασιάζει με $\alpha > 0$: $\alpha^2 + 1 \ge 2\alpha$`, 4], [T`$\Leftrightarrow (\alpha - 1)^2 \ge 0$, που ισχύει`, 3]] },
  { at: at('2.2'), ask: T`Να αποδείξετε ότι: αν οι αριθμοί $\alpha, \beta$ είναι ομόσημοι, τότε $\alpha < \beta \Leftrightarrow \frac{1}{\alpha} > \frac{1}{\beta}$.`,
    criteria: [[T`Αφού $\alpha, \beta$ ομόσημοι, $\alpha\beta > 0$`, 5], [T`Διαιρεί με $\alpha\beta$ χωρίς να αλλάξει η φορά: $\frac{\alpha}{\alpha\beta} < \frac{\beta}{\alpha\beta}$`, 6], [T`Απλοποιεί: $\frac{1}{\beta} < \frac{1}{\alpha}$`, 4]] },
  { at: at('2.3'), ask: T`Να αποδείξετε ότι για όλους τους πραγματικούς αριθμούς $\alpha, \beta$ ισχύει $|\alpha \cdot \beta| = |\alpha| \cdot |\beta|$.`,
    criteria: [[T`Παρατηρεί ότι και τα δύο μέλη είναι μη αρνητικοί αριθμοί, άρα αρκεί να είναι ίσα τα τετράγωνά τους`, 5], [T`$|\alpha\beta|^2 = |\alpha|^2 \cdot |\beta|^2$`, 5], [T`Με $|x|^2 = x^2$: $(\alpha\beta)^2 = \alpha^2\beta^2$, που ισχύει`, 5]] },
  { at: at('2.3'), ask: T`Να αποδείξετε ότι για όλους τους πραγματικούς αριθμούς $\alpha, \beta$ ισχύει $|\alpha + \beta| \le |\alpha| + |\beta|$.`,
    criteria: [[T`Τα δύο μέλη είναι μη αρνητικά, άρα $|\alpha + \beta| \le |\alpha| + |\beta| \Leftrightarrow |\alpha + \beta|^2 \le (|\alpha| + |\beta|)^2$`, 5], [T`Αναπτύσσει: $\alpha^2 + \beta^2 + 2\alpha\beta \le \alpha^2 + \beta^2 + 2|\alpha\beta|$`, 6], [T`Καταλήγει στην $\alpha\beta \le |\alpha\beta|$, που ισχύει`, 4]] },
  { at: at('2.4'), ask: T`Αν $\alpha, \beta \ge 0$ και $\nu$ θετικός ακέραιος, να αποδείξετε ότι $\sqrt[\nu]{\alpha} \cdot \sqrt[\nu]{\beta} = \sqrt[\nu]{\alpha\beta}$.`,
    criteria: [[T`Τα δύο μέλη είναι μη αρνητικά, άρα αρκεί να είναι ίσες οι $\nu$-οστές δυνάμεις τους`, 5], [T`$\left(\sqrt[\nu]{\alpha} \cdot \sqrt[\nu]{\beta}\right)^{\nu} = \left(\sqrt[\nu]{\alpha}\right)^{\nu} \cdot \left(\sqrt[\nu]{\beta}\right)^{\nu} = \alpha\beta$`, 6], [T`$\left(\sqrt[\nu]{\alpha\beta}\right)^{\nu} = \alpha\beta$, άρα η ισότητα ισχύει`, 4]] },
  { at: at('3.3'), ask: T`Αν $x_1, x_2$ είναι οι ρίζες της εξίσωσης $\alpha x^2 + \beta x + \gamma = 0$ με $\alpha \neq 0$ και $\Delta > 0$, να αποδείξετε ότι $x_1 + x_2 = -\frac{\beta}{\alpha}$ και $x_1 \cdot x_2 = \frac{\gamma}{\alpha}$.`,
    criteria: [[T`Γράφει τις ρίζες: $x_{1,2} = \frac{-\beta \pm \sqrt{\Delta}}{2\alpha}$`, 3], [T`Άθροισμα: $\frac{-2\beta}{2\alpha} = -\frac{\beta}{\alpha}$`, 5], [T`Γινόμενο: $\frac{\beta^2 - \Delta}{4\alpha^2}$`, 4], [T`Με $\Delta = \beta^2 - 4\alpha\gamma$ καταλήγει στο $\frac{\gamma}{\alpha}$`, 3]] },
  { at: at('3.3'), ask: T`Δίνεται η εξίσωση $\alpha x^2 + \beta x + \gamma = 0$ με $\alpha \neq 0$ και $\Delta = \beta^2 - 4\alpha\gamma > 0$. Να αποδείξετε ότι οι ρίζες της είναι $x_{1,2} = \frac{-\beta \pm \sqrt{\Delta}}{2\alpha}$.`,
    criteria: [[T`Διαιρεί με $\alpha \neq 0$: $x^2 + \frac{\beta}{\alpha}x = -\frac{\gamma}{\alpha}$`, 4], [T`Συμπληρώνει το τετράγωνο: $\left(x + \frac{\beta}{2\alpha}\right)^2 = \frac{\Delta}{4\alpha^2}$`, 6], [T`Αφού $\Delta > 0$: $x + \frac{\beta}{2\alpha} = \pm\frac{\sqrt{\Delta}}{2\alpha}$ και καταλήγει στον τύπο`, 5]] },
  { at: at('4.2'), ask: T`Δίνεται το τριώνυμο $\alpha x^2 + \beta x + \gamma$ με $\alpha \neq 0$ και $\Delta > 0$, με ρίζες $x_1 < x_2$. Χρησιμοποιώντας τη μορφή $\alpha(x - x_1)(x - x_2)$, να αποδείξετε ότι είναι ετερόσημο του $\alpha$ μόνο για τα $x$ ανάμεσα στις ρίζες και ομόσημο του $\alpha$ για $x < x_1$ ή $x > x_2$.`,
    criteria: [[T`Για $x < x_1$: και οι δύο παράγοντες είναι αρνητικοί, το γινόμενό τους θετικό, άρα ομόσημο του $\alpha$`, 5], [T`Για $x_1 < x < x_2$: $x - x_1 > 0$ και $x - x_2 < 0$, γινόμενο αρνητικό, άρα ετερόσημο του $\alpha$`, 5], [T`Για $x > x_2$: και οι δύο παράγοντες είναι θετικοί, άρα ομόσημο του $\alpha$`, 5]] },
  { at: at('5.2'), ask: T`Να αποδείξετε ότι ο $\nu$-οστός όρος μιας αριθμητικής προόδου με πρώτο όρο $\alpha_1$ και διαφορά $\omega$ είναι $\alpha_{\nu} = \alpha_1 + (\nu - 1)\omega$.`,
    criteria: [[T`Γράφει τις ισότητες του ορισμού: $\alpha_2 = \alpha_1 + \omega$, $\alpha_3 = \alpha_2 + \omega$, …, $\alpha_{\nu} = \alpha_{\nu-1} + \omega$`, 6], [T`Τις προσθέτει κατά μέλη ($\nu - 1$ ισότητες)`, 5], [T`Απλοποιεί και καταλήγει στον τύπο`, 4]] },
  { at: at('5.2'), ask: T`Να αποδείξετε ότι τρεις αριθμοί $\alpha, \beta, \gamma$ είναι διαδοχικοί όροι αριθμητικής προόδου αν και μόνο αν $\beta = \frac{\alpha + \gamma}{2}$.`,
    criteria: [[T`Αν είναι διαδοχικοί όροι, τότε $\beta - \alpha = \omega$ και $\gamma - \beta = \omega$, άρα $\beta - \alpha = \gamma - \beta$`, 5], [T`$2\beta = \alpha + \gamma$, δηλαδή $\beta = \frac{\alpha + \gamma}{2}$`, 4], [T`Αντίστροφα, από $\beta = \frac{\alpha + \gamma}{2}$ προκύπτει $\beta - \alpha = \gamma - \beta$, άρα είναι διαδοχικοί όροι αριθμητικής προόδου`, 6]] },
  { at: at('5.3'), ask: T`Να αποδείξετε ότι ο $\nu$-οστός όρος μιας γεωμετρικής προόδου με πρώτο όρο $\alpha_1$ και λόγο $\lambda$ είναι $\alpha_{\nu} = \alpha_1 \cdot \lambda^{\nu - 1}$.`,
    criteria: [[T`Γράφει τις ισότητες του ορισμού: $\alpha_2 = \alpha_1\lambda$, $\alpha_3 = \alpha_2\lambda$, …, $\alpha_{\nu} = \alpha_{\nu-1}\lambda$`, 6], [T`Τις πολλαπλασιάζει κατά μέλη ($\nu - 1$ ισότητες)`, 5], [T`Απλοποιεί (όλοι οι όροι είναι διάφοροι του μηδενός) και καταλήγει στον τύπο`, 4]] },
  { at: at('5.3'), ask: T`Να αποδείξετε ότι τρεις αριθμοί $\alpha, \beta, \gamma \neq 0$ είναι διαδοχικοί όροι γεωμετρικής προόδου αν και μόνο αν $\beta^2 = \alpha\gamma$.`,
    criteria: [[T`Αν είναι διαδοχικοί όροι, τότε $\frac{\beta}{\alpha} = \lambda$ και $\frac{\gamma}{\beta} = \lambda$, άρα $\frac{\beta}{\alpha} = \frac{\gamma}{\beta}$`, 5], [T`$\beta^2 = \alpha\gamma$`, 4], [T`Αντίστροφα, από $\beta^2 = \alpha\gamma$ προκύπτει $\frac{\beta}{\alpha} = \frac{\gamma}{\beta}$, άρα είναι διαδοχικοί όροι γεωμετρικής προόδου`, 6]] },
  { at: at('6.2'), ask: T`Να αποδείξετε ότι η απόσταση των σημείων $A(x_1, y_1)$ και $B(x_2, y_2)$ είναι $(AB) = \sqrt{(x_2 - x_1)^2 + (y_2 - y_1)^2}$, όταν η $AB$ δεν είναι παράλληλη σε κανέναν άξονα.`,
    criteria: [[T`Σχηματίζει το ορθογώνιο τρίγωνο $KAB$ με $K(x_2, y_1)$`, 5], [T`$(KA) = |x_2 - x_1|$ και $(KB) = |y_2 - y_1|$`, 5], [T`Με το Πυθαγόρειο θεώρημα: $(AB)^2 = (x_2 - x_1)^2 + (y_2 - y_1)^2$ και καταλήγει στον τύπο`, 5]] },
  { at: at('6.3'), ask: T`Αν $A(x_1, y_1)$ και $B(x_2, y_2)$ με $x_1 \neq x_2$ είναι δύο σημεία της ευθείας $y = \alpha x + \beta$, να αποδείξετε ότι $\alpha = \frac{y_2 - y_1}{x_2 - x_1}$.`,
    criteria: [[T`Τα σημεία ανήκουν στην ευθεία: $y_1 = \alpha x_1 + \beta$ και $y_2 = \alpha x_2 + \beta$`, 5], [T`Αφαιρεί κατά μέλη: $y_2 - y_1 = \alpha(x_2 - x_1)$`, 6], [T`Διαιρεί με $x_2 - x_1 \neq 0$`, 4]] },
];

export const ALGEBRA_A_TF: Statement[] = [
  S(at('Ε.2'), true, T`Το κενό σύνολο είναι υποσύνολο κάθε συνόλου.`, T`Έτσι το δεχόμαστε: $\varnothing \subseteq A$ για κάθε σύνολο $A$.`),
  S(at('Ε.2'), false, T`Αν $A = \{1, 2, 3\}$ και $B = \{3, 4\}$, τότε $A \cap B = \{1, 2, 3, 4\}$.`, T`Αυτή είναι η ένωση. Η τομή έχει μόνο το κοινό στοιχείο: $\{3\}$.`),
  S(at('Ε.2'), true, T`Αν $A \subseteq B$, τότε $A \cup B = B$.`, T`Όλα τα στοιχεία του $A$ υπάρχουν ήδη στο $B$.`),
  S(at('Ε.2'), false, T`Ένα σύνολο $A$ και το συμπλήρωμά του $A'$ μπορεί να έχουν κοινό στοιχείο.`, T`Στο $A'$ ανήκουν όσα στοιχεία του $\Omega$ δεν ανήκουν στο $A$, άρα $A \cap A' = \varnothing$.`),
  S(at('Ε.2'), true, T`Τα σύνολα $\{1, 2, 3\}$ και $\{3, 1, 2\}$ είναι ίσα.`, 'Έχουν τα ίδια στοιχεία· η σειρά δεν παίζει ρόλο.'),
  S(at('2.1'), false, T`Αν $\alpha^2 = \beta^2$, τότε $\alpha = \beta$.`, T`Μπορεί και $\alpha = -\beta$. Π.χ. $(-2)^2 = 2^2$.`),
  S(at('2.1'), false, T`Για όλους τους πραγματικούς αριθμούς ισχύει: αν $\alpha\gamma = \beta\gamma$, τότε $\alpha = \beta$.`, T`Χρειάζεται $\gamma \neq 0$. Π.χ. $2 \cdot 0 = 5 \cdot 0$.`),
  S(at('2.1'), true, T`Για όλους τους πραγματικούς $\alpha, \beta$ ισχύει $\alpha\beta \neq 0 \Leftrightarrow \alpha \neq 0$ και $\beta \neq 0$.`, 'Ένα γινόμενο είναι μηδέν μόνο όταν κάποιος παράγοντας είναι μηδέν.'),
  S(at('2.1'), false, T`Για όλους τους πραγματικούς $\alpha, \beta$ ισχύει $\alpha^3 - \beta^3 = (\alpha - \beta)(\alpha^2 - \alpha\beta + \beta^2)$.`, T`Ο δεύτερος παράγοντας είναι $\alpha^2 + \alpha\beta + \beta^2$.`),
  S(at('2.1'), true, T`Αν $\frac{\alpha}{\beta} = \frac{\gamma}{\delta}$ με $\beta\delta \neq 0$ και $\beta + \delta \neq 0$, τότε $\frac{\alpha}{\beta} = \frac{\alpha + \gamma}{\beta + \delta}$.`, 'Είναι ιδιότητα των αναλογιών.'),
  S(at('2.2'), false, T`Για όλους τους πραγματικούς αριθμούς ισχύει: αν $\alpha > \beta$, τότε $\alpha^2 > \beta^2$.`, T`Π.χ. $1 > -3$, αλλά $1 < 9$. Ισχύει για θετικούς αριθμούς.`),
  S(at('2.2'), false, T`Αν $\alpha > \beta$ και $\gamma > \delta$, τότε $\alpha - \gamma > \beta - \delta$.`, T`Δεν αφαιρούμε ανισότητες κατά μέλη. Π.χ. $10 > 6$ και $7 > 2$, αλλά $3 < 4$.`),
  S(at('2.2'), true, T`Αν $\alpha^2 + \beta^2 = 0$, τότε $\alpha = 0$ και $\beta = 0$.`, 'Άθροισμα μη αρνητικών αριθμών είναι μηδέν μόνο όταν όλοι είναι μηδέν.'),
  S(at('2.2'), true, T`Αν $\gamma < 0$, τότε $\alpha > \beta \Leftrightarrow \alpha\gamma < \beta\gamma$.`, 'Με αρνητικό παράγοντα αλλάζει η φορά της ανισότητας.'),
  S(at('2.3'), true, T`Για κάθε πραγματικό αριθμό $\alpha$ ισχύει $|\alpha| \ge \alpha$.`, T`Αν $\alpha \ge 0$ ισχύει η ισότητα· αν $\alpha < 0$, τότε $|\alpha| > 0 > \alpha$.`),
  S(at('2.3'), false, T`Για όλους τους πραγματικούς $\alpha, \beta$ ισχύει $|\alpha + \beta| = |\alpha| + |\beta|$.`, T`Ισχύει μόνο το $\le$. Π.χ. $|3 + (-3)| = 0$, ενώ $|3| + |-3| = 6$.`),
  S(at('2.3'), false, T`Για κάθε πραγματικό αριθμό $\alpha$ ισχύει $|-\alpha| = \alpha$.`, T`Για $\alpha = -2$ είναι $|2| = 2 \neq -2$. Ισχύει $|-\alpha| = |\alpha|$.`),
  S(at('2.3'), true, T`Αν $\rho > 0$, τότε $|x - x_0| < \rho \Leftrightarrow x_0 - \rho < x < x_0 + \rho$.`, T`Η απόσταση του $x$ από το $x_0$ είναι μικρότερη από $\rho$.`),
  S(at('2.3'), false, T`Αν $|x| > 2$, τότε $x > 2$.`, T`Μπορεί και $x < -2$. Π.χ. $x = -5$.`),
  S(at('2.4'), false, T`Για κάθε πραγματικό αριθμό $\alpha$ ισχύει $\sqrt{\alpha^2} = \alpha$.`, T`Ισχύει $\sqrt{\alpha^2} = |\alpha|$. Π.χ. $\sqrt{(-3)^2} = 3$.`),
  S(at('2.4'), false, T`Αν $\alpha, \beta \ge 0$, τότε $\sqrt{\alpha + \beta} = \sqrt{\alpha} + \sqrt{\beta}$.`, T`Π.χ. $\sqrt{9 + 16} = 5$, ενώ $\sqrt{9} + \sqrt{16} = 7$.`),
  S(at('2.4'), true, T`Αν $\alpha > 0$, $\mu$ ακέραιος και $\nu$ θετικός ακέραιος, τότε $\alpha^{\frac{\mu}{\nu}} = \sqrt[\nu]{\alpha^{\mu}}$.`, 'Είναι ο ορισμός της δύναμης με ρητό εκθέτη.'),
  S(at('2.4'), true, T`Αν $\alpha, \beta \ge 0$, τότε $\alpha < \beta \Leftrightarrow \sqrt{\alpha} < \sqrt{\beta}$.`, 'Η ρίζα διατηρεί τη διάταξη των μη αρνητικών αριθμών.'),
  S(at('3.1'), true, T`Η εξίσωση $0x = 5$ είναι αδύνατη.`, T`Το πρώτο μέλος είναι $0$ για κάθε $x$.`),
  S(at('3.1'), false, T`Η εξίσωση $0x = 0$ είναι αδύνατη.`, T`Αληθεύει για κάθε πραγματικό $x$: είναι ταυτότητα.`),
  S(at('3.1'), false, T`Η εξίσωση $(\lambda - 1)x = \lambda - 1$ έχει μοναδική λύση για κάθε $\lambda \in \mathbb{R}$.`, T`Για $\lambda = 1$ γίνεται $0x = 0$ και αληθεύει για κάθε $x$.`),
  S(at('3.1'), true, T`Αν $\alpha \neq 0$, η εξίσωση $\alpha x + \beta = 0$ έχει ακριβώς μία λύση, την $x = -\frac{\beta}{\alpha}$.`, T`Διαιρούμε με $\alpha \neq 0$.`),
  S(at('3.2'), true, T`Η εξίσωση $x^3 = -8$ έχει ακριβώς μία πραγματική ρίζα.`, T`Τη $x = -\sqrt[3]{8} = -2$.`),
  S(at('3.2'), false, T`Η εξίσωση $x^4 = -16$ έχει δύο πραγματικές ρίζες.`, T`Είναι αδύνατη: $x^4 \ge 0$ για κάθε $x$.`),
  S(at('3.2'), true, T`Αν $\alpha > 0$ και $\nu$ άρτιος, η εξίσωση $x^{\nu} = \alpha$ έχει δύο ρίζες αντίθετες.`, T`Τις $\sqrt[\nu]{\alpha}$ και $-\sqrt[\nu]{\alpha}$.`),
  S(at('3.2'), false, T`Η μοναδική ρίζα της εξίσωσης $x^2 = 9$ είναι το $3$.`, T`Ρίζα είναι και το $-3$.`),
  S(at('3.2'), false, T`Η εξίσωση $x^5 = 32$ έχει ρίζες τους αριθμούς $2$ και $-2$.`, T`$(-2)^5 = -32$. Με περιττό εκθέτη η ρίζα είναι μία.`),
  S(at('3.3'), true, T`Αν οι αριθμοί $\alpha$ και $\gamma$ είναι ετερόσημοι, η εξίσωση $\alpha x^2 + \beta x + \gamma = 0$ έχει δύο ρίζες άνισες.`, T`Τότε $-4\alpha\gamma > 0$, άρα $\Delta = \beta^2 - 4\alpha\gamma > 0$.`),
  S(at('3.3'), false, T`Αν η διακρίνουσα μιας εξίσωσης 2ου βαθμού είναι $0$, η εξίσωση είναι αδύνατη στο $\mathbb{R}$.`, T`Έχει μία διπλή ρίζα, την $x = -\frac{\beta}{2\alpha}$.`),
  S(at('3.3'), false, T`Αν $x_1, x_2$ είναι οι ρίζες της $\alpha x^2 + \beta x + \gamma = 0$, τότε $x_1 + x_2 = \frac{\beta}{\alpha}$.`, T`Είναι $-\frac{\beta}{\alpha}$.`),
  S(at('3.3'), true, T`Οι αριθμοί με άθροισμα $S$ και γινόμενο $P$ είναι οι ρίζες της εξίσωσης $x^2 - Sx + P = 0$, όταν υπάρχουν.`, T`Από τους τύπους του Vieta με $\alpha = 1$.`),
  S(at('4.1'), false, T`$-2x > 4 \Leftrightarrow x > -2$.`, T`Διαιρούμε με $-2$ και η φορά αλλάζει: $x < -2$.`),
  S(at('4.1'), true, T`Η ανίσωση $0x > -3$ αληθεύει για κάθε $x \in \mathbb{R}$.`, T`Γίνεται $0 > -3$, που ισχύει.`),
  S(at('4.1'), false, T`Η ανίσωση $0x < 0$ αληθεύει για κάθε $x \in \mathbb{R}$.`, T`Γίνεται $0 < 0$: είναι αδύνατη.`),
  S(at('4.1'), true, T`Αν $\alpha < 0$, τότε $\alpha x + \beta > 0 \Leftrightarrow x < -\frac{\beta}{\alpha}$.`, 'Διαιρούμε με αρνητικό αριθμό και αλλάζει η φορά.'),
  S(at('4.2'), true, T`Αν το τριώνυμο $\alpha x^2 + \beta x + \gamma$ έχει $\Delta < 0$, τότε είναι ομόσημο του $\alpha$ για κάθε $x \in \mathbb{R}$.`, T`Γράφεται $\alpha\left[\left(x + \frac{\beta}{2\alpha}\right)^2 + \frac{|\Delta|}{4\alpha^2}\right]$ και η αγκύλη είναι θετική.`),
  S(at('4.2'), false, T`$x^2 < 9 \Leftrightarrow x < 3$.`, T`Π.χ. $x = -5$: $25 > 9$. Σωστό είναι $-3 < x < 3$.`),
  S(at('4.2'), false, T`Αν ένα τριώνυμο έχει $\Delta = 0$ και $\alpha > 0$, τότε είναι θετικό για κάθε $x \in \mathbb{R}$.`, T`Μηδενίζεται για $x = -\frac{\beta}{2\alpha}$.`),
  S(at('4.2'), true, T`Αν το τριώνυμο $\alpha x^2 + \beta x + \gamma$ έχει $\alpha < 0$ και ρίζες $x_1 < x_2$, τότε είναι θετικό για $x \in (x_1, x_2)$.`, T`Ανάμεσα στις ρίζες είναι ετερόσημο του $\alpha$.`),
  S(at('5.1'), true, T`Μια ακολουθία πραγματικών αριθμών είναι συνάρτηση με πεδίο ορισμού το σύνολο των θετικών ακεραίων.`, T`Σε κάθε $\nu \in \mathbb{N}^*$ αντιστοιχίζει τον όρο $\alpha_{\nu}$.`),
  S(at('5.1'), false, T`Αν $\alpha_{\nu} = 2\nu^2$, τότε $\alpha_3 = 36$.`, T`$\alpha_3 = 2 \cdot 3^2 = 18$. Πρώτα υπολογίζουμε τη δύναμη.`),
  S(at('5.1'), true, T`Αν $\alpha_1 = 3$ και $\alpha_{\nu+1} = 2\alpha_{\nu} - 1$ για κάθε $\nu \ge 1$, τότε $\alpha_3 = 9$.`, T`$\alpha_2 = 5$ και $\alpha_3 = 9$.`),
  S(at('5.1'), false, T`Όλοι οι όροι της ακολουθίας $\alpha_{\nu} = (-1)^{\nu}$ είναι θετικοί.`, T`Οι όροι με περιττό δείκτη είναι $-1$.`),
  S(at('5.2'), false, T`Οι αριθμοί $1, 3, 6, 10$ είναι διαδοχικοί όροι αριθμητικής προόδου.`, T`Οι διαφορές είναι $2, 3, 4$ και όχι σταθερές.`),
  S(at('5.2'), false, T`Ο $\nu$-οστός όρος αριθμητικής προόδου με διαφορά $\omega$ είναι $\alpha_{\nu} = \alpha_1 + \nu\omega$.`, T`Είναι $\alpha_1 + (\nu - 1)\omega$.`),
  S(at('5.2'), true, T`Το άθροισμα των πρώτων $\nu$ όρων αριθμητικής προόδου είναι $S_{\nu} = \frac{\nu}{2}(\alpha_1 + \alpha_{\nu})$.`, 'Είναι ο τύπος του βιβλίου.'),
  S(at('5.2'), true, 'Αν η διαφορά μιας αριθμητικής προόδου είναι μηδέν, τότε όλοι οι όροι της είναι ίσοι.', T`$\alpha_{\nu+1} = \alpha_{\nu} + 0$ για κάθε $\nu$.`),
  S(at('5.3'), false, T`Ο $\nu$-οστός όρος γεωμετρικής προόδου με λόγο $\lambda$ είναι $\alpha_{\nu} = \alpha_1 \cdot \lambda^{\nu}$.`, T`Είναι $\alpha_1 \cdot \lambda^{\nu - 1}$.`),
  S(at('5.3'), false, T`Ο τύπος $S_{\nu} = \alpha_1\frac{\lambda^{\nu} - 1}{\lambda - 1}$ δίνει το άθροισμα των όρων γεωμετρικής προόδου και όταν $\lambda = 1$.`, T`Για $\lambda = 1$ ο παρονομαστής μηδενίζεται· τότε $S_{\nu} = \nu\alpha_1$.`),
  S(at('5.3'), true, T`Οι αριθμοί $2, -6, 18$ είναι διαδοχικοί όροι γεωμετρικής προόδου.`, T`Ο λόγος είναι $-3$ και $(-6)^2 = 2 \cdot 18$.`),
  S(at('5.3'), true, T`Κανένας όρος μιας γεωμετρικής προόδου δεν είναι ίσος με μηδέν.`, T`Είναι $\alpha_1 \neq 0$ και $\lambda \neq 0$.`),
  S(at('6.1'), true, T`Σε μια συνάρτηση $f: A \to B$, κάθε $x \in A$ αντιστοιχίζεται σε ένα μόνο $y \in B$.`, 'Είναι ο ορισμός.'),
  S(at('6.1'), false, T`Το πεδίο ορισμού της $f(x) = \sqrt{x - 2}$ είναι το $(2, +\infty)$.`, T`Και το $2$ ανήκει στο πεδίο ορισμού: $[2, +\infty)$.`),
  S(at('6.1'), false, T`Το πεδίο ορισμού της $f(x) = \frac{1}{x^2 + 1}$ είναι το $\mathbb{R} - \{-1, 1\}$.`, T`$x^2 + 1 > 0$ για κάθε $x$, άρα ορίζεται σε όλο το $\mathbb{R}$.`),
  S(at('6.1'), true, T`Σε μια συνάρτηση, δύο διαφορετικά $x$ μπορεί να έχουν την ίδια τιμή.`, T`Π.χ. $f(x) = x^2$: $f(-1) = f(1)$.`),
  S(at('6.2'), true, T`Το συμμετρικό του σημείου $A(\alpha, \beta)$ ως προς τον άξονα $x'x$ είναι το $(\alpha, -\beta)$.`, 'Ίδια τετμημένη, αντίθετη τεταγμένη.'),
  S(at('6.2'), false, 'Ένας κύκλος μπορεί να είναι γραφική παράσταση συνάρτησης.', 'Υπάρχουν κατακόρυφες ευθείες που τον τέμνουν σε δύο σημεία.'),
  S(at('6.2'), true, T`Αν το $0$ ανήκει στο πεδίο ορισμού της $f$, η $C_f$ τέμνει τον άξονα $y'y$ στο σημείο $(0, f(0))$.`, T`Τα σημεία του $y'y$ έχουν τετμημένη $0$.`),
  S(at('6.2'), false, T`Η απόσταση του σημείου $A(3, 4)$ από την αρχή των αξόνων είναι $7$.`, T`$\sqrt{3^2 + 4^2} = 5$.`),
  S(at('6.3'), false, T`Η ευθεία $y = -x + 3$ σχηματίζει με τον άξονα $x'x$ οξεία γωνία.`, T`Η κλίση είναι $-1 < 0$, άρα η γωνία είναι αμβλεία ($135^\circ$).`),
  S(at('6.3'), true, T`Δύο ευθείες $y = \alpha_1 x + \beta_1$ και $y = \alpha_2 x + \beta_2$ με $\alpha_1 = \alpha_2$ και $\beta_1 \neq \beta_2$ είναι παράλληλες.`, 'Έχουν ίσες κλίσεις και δεν ταυτίζονται.'),
  S(at('6.3'), true, T`Η ευθεία $y = 3$ έχει κλίση $0$.`, T`Γράφεται $y = 0x + 3$ και είναι παράλληλη στον $x'x$.`),
  S(at('6.3'), false, T`Οι ευθείες $y = 2x + 1$ και $y = -2x + 1$ είναι παράλληλες.`, T`Οι κλίσεις τους διαφέρουν· τέμνονται στο $(0, 1)$.`),
];

/* ---------- Θέμα 2: application ---------- */

const sets2: Maker = {
  id: 'algA-2-sets', marks: 25, at: [at('Ε.2')],
  make: (r) => {
    const top = r.int(12, 16), a = r.pick([2, 3]), b = r.pick([4, 5]);
    const all = Array.from({ length: top }, (_, i) => i + 1);
    const A = all.filter((x) => x % a === 0), B = all.filter((x) => x > b && x < b + 6);
    const both = A.filter((x) => B.includes(x)), either = all.filter((x) => A.includes(x) || B.includes(x)), not = all.filter((x) => !either.includes(x));
    return {
      stem: T`Δίνεται το βασικό σύνολο $\Omega = \{1, 2, 3, \dots, ${top}\}$ και τα υποσύνολά του $A = \{x \in \Omega \mid x \text{ πολλαπλάσιο του } ${a}\}$ και $B = \{x \in \Omega \mid ${b} < x < ${b + 6}\}$. Όπου ζητούνται στοιχεία συνόλου, γράψτε τα από το μικρότερο στο μεγαλύτερο.`,
      items: [
        list({ at: at('Ε.2'), marks: 5, ask: T`Να γράψετε με αναγραφή των στοιχείων του το σύνολο $A$.`, v: A }),
        list({ at: at('Ε.2'), marks: 5, ask: T`Να βρείτε τα στοιχεία του $A \cap B$.`, v: both, how: 'Κοινά στοιχεία των δύο συνόλων.' }),
        list({ at: at('Ε.2'), marks: 5, ask: T`Να βρείτε τα στοιχεία του $A \cup B$.`, v: either, how: 'Στοιχεία που ανήκουν σε ένα τουλάχιστον από τα δύο.' }),
        list({ at: at('Ε.2'), marks: 5, ask: T`Να βρείτε τα στοιχεία του $(A \cup B)'$.`, v: not, how: T`Όσα στοιχεία του $\Omega$ δεν ανήκουν στο $A \cup B$.` }),
        num({ at: at('Ε.2'), marks: 5, ask: T`Πόσα στοιχεία του $\Omega$ ανήκουν στο $A$ αλλά όχι στο $B$;`, v: A.length - both.length, how: T`$${A.length} - ${both.length} = ${A.length - both.length}$.` }),
      ],
    };
  },
};
const identities2: Maker = {
  id: 'algA-2-identities', marks: 25, at: [at('2.1')],
  make: (r) => {
    const s = r.pick([3, 4, 5, 6]), p = r.pick([-2, 1, 2, -1, 3].filter((x) => s * s - 4 * x > 0));
    const sq = s * s - 2 * p, cube = s ** 3 - 3 * p * s;
    return {
      stem: T`Για τους πραγματικούς αριθμούς $\alpha, \beta$ ισχύει $\alpha + \beta = ${s}$ και $\alpha\beta = ${p}$.`,
      items: [
        num({ at: at('2.1'), marks: 6, ask: T`Να υπολογίσετε την παράσταση $\alpha^2 + \beta^2$.`, v: sq, how: T`$(\alpha + \beta)^2 - 2\alpha\beta = ${s * s}${plus(-2 * p)} = ${sq}$.` }),
        num({ at: at('2.1'), marks: 6, ask: T`Να υπολογίσετε την παράσταση $(\alpha - \beta)^2$.`, v: sq - 2 * p, how: T`$\alpha^2 + \beta^2 - 2\alpha\beta = ${sq}${plus(-2 * p)}$.` }),
        num({ at: at('2.1'), marks: 7, ask: T`Να υπολογίσετε την παράσταση $\alpha^3 + \beta^3$.`, v: cube, how: T`$(\alpha + \beta)(\alpha^2 - \alpha\beta + \beta^2) = ${s} \cdot (${sq}${plus(-p)}) = ${cube}$.` }),
        num({ at: at('2.1'), marks: 6, ask: T`Να υπολογίσετε την παράσταση $\frac{1}{\alpha} + \frac{1}{\beta}$.`, v: s / p, tex: frac(s, p), how: T`$\frac{\alpha + \beta}{\alpha\beta}$.` }),
      ],
    };
  },
};
const order2: Maker = {
  id: 'algA-2-order', marks: 25, at: [at('2.2')],
  make: (r) => {
    const a = r.int(1, 3), b = a + r.int(1, 3), c = r.int(2, 4), d = c + r.int(1, 3);
    const open = (lo: number, hi: number): [number, number, boolean, boolean] => [lo, hi, false, false];
    return {
      stem: T`Για τους πραγματικούς αριθμούς $x, y$ ισχύει $${a} < x < ${b}$ και $${c} < y < ${d}$. Να βρείτε το διάστημα των τιμών ανάμεσα στις οποίες βρίσκεται η τιμή κάθε παράστασης.`,
      items: [
        set({ at: at('2.2'), marks: 5, ask: T`$x + y$`, v: [open(a + c, b + d)], how: 'Προσθέτουμε τις ανισότητες κατά μέλη.' }),
        set({ at: at('2.2'), marks: 7, ask: T`$x - y$`, v: [open(a - d, b - c)], how: T`Πρώτα $-${d} < -y < -${c}$ και μετά προσθέτουμε.` }),
        set({ at: at('2.2'), marks: 6, ask: T`$2x - 3$`, v: [open(2 * a - 3, 2 * b - 3)], how: T`Πολλαπλασιάζουμε με $2 > 0$ και αφαιρούμε $3$.` }),
        set({ at: at('2.2'), marks: 7, ask: T`$xy$`, v: [open(a * c, b * d)], how: 'Όλοι οι όροι είναι θετικοί, άρα πολλαπλασιάζουμε κατά μέλη.' }),
      ],
    };
  },
};
const abs2: Maker = {
  id: 'algA-2-abs', marks: 25, at: [at('2.3')],
  make: (r) => {
    const a = r.int(-3, 2), b = a + r.int(2, 5), k = r.int(2, 6), c = r.int(1, 5);
    const inside = (v: number) => `|x${plus(-v)}|`;
    return {
      stem: T`Δίνεται η παράσταση $A = ${inside(a)} + ${inside(b)}$, όπου $x$ πραγματικός αριθμός.`,
      items: [
        num({ at: at('2.3'), marks: 6, ask: T`Αν $${a} < x < ${b}$, η παράσταση $A$ έχει σταθερή τιμή. Να τη βρείτε.`, v: b - a, how: T`$x${plus(-a)} > 0$ και $x${plus(-b)} < 0$, άρα $A = x${plus(-a)} - x${plus(b)} = ${b - a}$.` }),
        formula({ at: at('2.3'), marks: 6, ask: T`Αν $x > ${b}$, να γράψετε την $A$ χωρίς απόλυτες τιμές.`, label: 'A =', src: `2*x${plus(-a - b).replace(/ /g, '')}`, tex: `2x${plus(-a - b)}`, how: 'Και οι δύο παραστάσεις μέσα στις απόλυτες τιμές είναι θετικές.' }),
        num({ at: at('2.3'), marks: 4, ask: T`Να λύσετε την εξίσωση $|x${plus(-c)}| = ${k}$. Ποια είναι η μικρότερη λύση της;`, v: c - k, how: T`$x${plus(-c)} = ${k}$ ή $x${plus(-c)} = -${k}$.` }),
        num({ at: at('2.3'), marks: 3, ask: 'Ποια είναι η μεγαλύτερη λύση της;', v: c + k }),
        set({ at: at('2.3'), marks: 6, ask: T`Να βρείτε τους αριθμούς $x$ που απέχουν από τον αριθμό $${c}$ απόσταση το πολύ $${k}$.`, v: [[c - k, c + k, true, true]], how: T`$|x${plus(-c)}| \le ${k} \Leftrightarrow ${c - k} \le x \le ${c + k}$.` }),
      ],
    };
  },
};
const roots2: Maker = {
  id: 'algA-2-roots', marks: 25, at: [at('2.4')],
  make: (r) => {
    const m = r.pick([2, 3, 5]), u = r.pick([2, 3, 4]), v = r.pick([5, 6]), a = r.pick([5, 6, 7, 10]), b = r.pick([2, 3]);
    const [p, q] = r.pick([[2, 3], [2, 4], [3, 4], [3, 6]] as Array<[number, number]>);
    return {
      items: [
        num({ at: at('2.4'), marks: 7, ask: T`Να γράψετε την παράσταση $\sqrt{${u * u * m}} + \sqrt{${v * v * m}} - \sqrt{${m}}$ στη μορφή $\kappa\sqrt{${m}}$ και να βρείτε τον ακέραιο $\kappa$.`, label: 'κ =', v: u + v - 1, how: T`$${u}\sqrt{${m}} + ${v}\sqrt{${m}} - \sqrt{${m}}$.` }),
        num({ at: at('2.4'), marks: 6, ask: T`Να υπολογίσετε την παράσταση $(\sqrt{${a}} - \sqrt{${b}})(\sqrt{${a}} + \sqrt{${b}})$.`, v: a - b, how: T`Διαφορά τετραγώνων: $${a} - ${b}$.` }),
        num({ at: at('2.4'), marks: 6, ask: T`Αν $\alpha > 0$ και $\sqrt[${p}]{\alpha} \cdot \sqrt[${q}]{\alpha} = \alpha^{\kappa}$, να βρείτε τον ρητό $\kappa$.`, label: 'κ =', v: (p + q) / (p * q), tex: frac(p + q, p * q), how: T`$\frac{1}{${p}} + \frac{1}{${q}} = ${frac(p + q, p * q)}$.` }),
        num({ at: at('2.4'), marks: 6, ask: T`Να υπολογίσετε την τιμή $\sqrt[3]{${u ** 3}} + \sqrt{(${b} - ${a})^2}$.`, v: u + a - b, how: T`$\sqrt{(${b} - ${a})^2} = |${b} - ${a}| = ${a - b}$, όχι $${b - a}$.` }),
      ],
    };
  },
};
const linear2: Maker = {
  id: 'algA-2-parameter', marks: 25, at: [at('3.1')],
  make: (r) => {
    const k = r.int(2, 5), l = k + r.pick([1, 2, 3]);
    return {
      stem: T`Δίνεται η εξίσωση $(\lambda^2 - ${k * k})x = \lambda - ${k}$ με άγνωστο το $x$ και παράμετρο $\lambda \in \mathbb{R}$.`,
      items: [
        num({ at: at('3.1'), marks: 6, ask: T`Να λύσετε την εξίσωση για $\lambda = ${l}$.`, label: 'x =', v: 1 / (l + k), tex: frac(1, l + k), how: T`$${l * l - k * k}x = ${l - k}$.` }),
        num({ at: at('3.1'), marks: 6, ask: T`Για ποια τιμή του $\lambda$ η εξίσωση είναι αδύνατη;`, label: 'λ =', v: -k, how: T`Για $\lambda = -${k}$ γίνεται $0x = -${2 * k}$.` }),
        num({ at: at('3.1'), marks: 6, ask: T`Για ποια τιμή του $\lambda$ η εξίσωση αληθεύει για κάθε $x \in \mathbb{R}$;`, label: 'λ =', v: k, how: T`Για $\lambda = ${k}$ γίνεται $0x = 0$.` }),
        formula({ at: at('3.1'), marks: 7, ask: T`Για τις υπόλοιπες τιμές του $\lambda$, να γράψετε τη μοναδική λύση όσο πιο απλά γίνεται, με τη βοήθεια του $\lambda$.`, label: 'x =', src: `1/(λ+${k})`, tex: T`\frac{1}{\lambda + ${k}}`, how: T`$x = \frac{\lambda - ${k}}{(\lambda - ${k})(\lambda + ${k})}$.` }),
      ],
    };
  },
};
const powers2: Maker = {
  id: 'algA-2-powers', marks: 25, at: [at('3.2')],
  make: (r) => {
    const a = r.int(2, 5), b = r.pick([2, 3]), c = r.int(1, 4), d = r.pick([2, 3]);
    return {
      stem: 'Να λύσετε στο σύνολο των πραγματικών αριθμών τις εξισώσεις και να απαντήσετε στα ερωτήματα.',
      items: [
        num({ at: at('3.2'), marks: 6, ask: T`$x^3 = -${a ** 3}$`, label: 'x =', v: -a, how: T`$x = -\sqrt[3]{${a ** 3}}$.` }),
        list({ at: at('3.2'), marks: 6, ask: T`$x^4 = ${b ** 4}$. Γράψτε όλες τις λύσεις, από τη μικρότερη στη μεγαλύτερη.`, v: [-b, b], how: T`Άρτιος εκθέτης: δύο αντίθετες λύσεις.` }),
        num({ at: at('3.2'), marks: 6, ask: T`$(x - ${c})^5 = ${b ** 5}$`, label: 'x =', v: b + c, how: T`$x - ${c} = ${b}$.` }),
        list({ at: at('3.2'), marks: 7, ask: T`$x^5 = ${d ** 2}x^3$. Γράψτε όλες τις λύσεις, από τη μικρότερη στη μεγαλύτερη.`, v: [-d, 0, d], how: T`$x^3(x^2 - ${d ** 2}) = 0$. Δεν διαιρούμε με $x^3$, γιατί χάνεται η λύση $x = 0$.` }),
      ],
    };
  },
};
const vieta2: Maker = {
  id: 'algA-2-vieta', marks: 25, at: [at('3.3')],
  make: (r) => {
    const [x1, x2] = r.pick([[1, 4], [2, 5], [-1, 4], [-2, 3], [-3, 5], [-2, 6], [1, 6]] as Array<[number, number]>);
    const s = x1 + x2, p = x1 * x2, k = r.pick([2, 3]);
    return {
      stem: T`Δίνεται η εξίσωση $x^2${coPlus(-s, 'x')}${plus(p)} = 0$ με ρίζες $x_1 < x_2$.`,
      items: [
        num({ at: at('3.3'), marks: 4, ask: 'Να υπολογίσετε τη διακρίνουσά της.', label: 'Δ =', v: s * s - 4 * p, how: T`$\beta^2 - 4\alpha\gamma = ${s * s}${plus(-4 * p)}$.` }),
        num({ at: at('3.3'), marks: 4, ask: T`Να βρείτε τη ρίζα $x_1$.`, label: 'x₁ =', v: x1 }),
        num({ at: at('3.3'), marks: 4, ask: T`Να βρείτε τη ρίζα $x_2$.`, label: 'x₂ =', v: x2 }),
        num({ at: at('3.3'), marks: 6, ask: T`Να υπολογίσετε την τιμή της παράστασης $x_1^2 x_2 + x_1 x_2^2$.`, v: p * s, how: T`$x_1x_2(x_1 + x_2) = ${p} \cdot ${s < 0 ? `(${s})` : s}$.` }),
        formula({ at: at('3.3'), marks: 7, ask: T`Να βρείτε εξίσωση 2ου βαθμού της μορφής $x^2 + \beta x + \gamma = 0$ με ρίζες τους αριθμούς $${k}x_1$ και $${k}x_2$. Γράψτε το πρώτο μέλος της.`, src: `x^2${plus(-k * s).replace(/ /g, '')}*x${plus(k * k * p).replace(/ /g, '')}`, tex: `x^2${coPlus(-k * s, 'x')}${plus(k * k * p)}`, how: T`Άθροισμα $${k * s}$, γινόμενο $${k * k * p}$.` }),
      ],
    };
  },
};
const together2: Maker = {
  id: 'algA-2-inequalities', marks: 25, at: [at('4.1'), at('4.2')],
  make: (r) => {
    const x1 = r.int(-3, 0), x2 = x1 + r.int(4, 6), c = r.int(x1 + 1, x2 - 1), k = r.int(2, 4), s = x1 + x2, p = x1 * x2;
    return {
      stem: T`Δίνονται οι ανισώσεις $${k}x${plus(-k * c + 1)} > 1$ (1) και $x^2${coPlus(-s, 'x')}${plus(p)} \le 0$ (2).`,
      items: [
        set({ at: at('4.1'), marks: 7, ask: 'Να λύσετε την ανίσωση (1).', v: [[c, Infinity, false, false]], how: T`$${k}x > ${k * c}$.` }),
        list({ at: at('4.2'), marks: 5, ask: T`Να βρείτε τις ρίζες του τριωνύμου $x^2${coPlus(-s, 'x')}${plus(p)}$, από τη μικρότερη στη μεγαλύτερη.`, v: [x1, x2] }),
        set({ at: at('4.2'), marks: 7, ask: 'Να λύσετε την ανίσωση (2).', v: [[x1, x2, true, true]], how: T`$\alpha = 1 > 0$: το τριώνυμο είναι αρνητικό ανάμεσα στις ρίζες.` }),
        set({ at: at('4.2'), marks: 6, ask: 'Να βρείτε τις κοινές λύσεις των δύο ανισώσεων.', v: [[c, x2, false, true]], how: 'Τοποθετούμε τα δύο διαστήματα στον ίδιο άξονα.' }),
      ],
    };
  },
};
const sequence2: Maker = {
  id: 'algA-2-sequence', marks: 25, at: [at('5.1')],
  make: (r) => {
    const a = r.pick([2, 3]), b = r.int(1, 5), k = r.int(6, 9), first = r.int(2, 4), c = r.int(1, first - 1);
    const seq = [first]; while (seq.length < 4) seq.push(2 * seq.at(-1)! - c);
    return {
      stem: T`Δίνονται οι ακολουθίες $\alpha_{\nu} = ${a}\nu^2 - ${b}$ και $\beta_{\nu}$ με $\beta_1 = ${first}$ και $\beta_{\nu+1} = 2\beta_{\nu} - ${c}$ για κάθε $\nu \ge 1$.`,
      items: [
        list({ at: at('5.1'), marks: 6, ask: T`Να βρείτε με τη σειρά τους τρεις πρώτους όρους της $\alpha_{\nu}$.`, v: [1, 2, 3].map((i) => a * i * i - b) }),
        num({ at: at('5.1'), marks: 7, ask: T`Ποιος όρος της $\alpha_{\nu}$ είναι ίσος με $${a * k * k - b}$; Γράψτε τον δείκτη του.`, label: 'ν =', v: k, how: T`$${a}\nu^2 = ${a * k * k}$, άρα $\nu^2 = ${k * k}$ και $\nu > 0$.` }),
        list({ at: at('5.1'), marks: 6, ask: T`Να βρείτε με τη σειρά τους όρους $\beta_2, \beta_3, \beta_4$.`, v: seq.slice(1), how: 'Κάθε όρος βγαίνει από τον προηγούμενο.' }),
        num({ at: at('5.1'), marks: 6, ask: T`Να υπολογίσετε τη διαφορά $\alpha_{10} - \alpha_9$.`, v: a * 19, how: T`$${a}(10^2 - 9^2) = ${a} \cdot 19$.` }),
      ],
    };
  },
};
const arithmetic2: Maker = {
  id: 'algA-2-arithmetic', marks: 25, at: [at('5.2')],
  make: (r) => {
    const a1 = r.int(-5, 8), w = r.pick([2, 3, 4, 5]), i = r.pick([3, 4]), j = i + r.pick([4, 5]), k = r.int(20, 40), term = (v: number) => a1 + (v - 1) * w;
    return {
      stem: T`Σε μια αριθμητική πρόοδο $(\alpha_{\nu})$ είναι $\alpha_{${i}} = ${term(i)}$ και $\alpha_{${j}} = ${term(j)}$.`,
      items: [
        num({ at: at('5.2'), marks: 6, ask: T`Να βρείτε τη διαφορά $\omega$.`, label: 'ω =', v: w, how: T`$\alpha_{${j}} - \alpha_{${i}} = ${j - i}\omega = ${term(j) - term(i)}$.` }),
        num({ at: at('5.2'), marks: 4, ask: T`Να βρείτε τον πρώτο όρο $\alpha_1$.`, label: 'α₁ =', v: a1 }),
        formula({ at: at('5.2'), marks: 5, ask: T`Να γράψετε τον $\nu$-οστό όρο $\alpha_{\nu}$ με τη βοήθεια του $\nu$, σε απλή μορφή.`, src: `${w}*ν${plus(a1 - w).replace(/ /g, '')}`, tex: T`${co(w, T`\nu`)}${plus(a1 - w)}`, how: T`$${a1} + (\nu - 1) \cdot ${w}$.` }),
        num({ at: at('5.2'), marks: 5, ask: T`Ποιος όρος της προόδου είναι ίσος με $${term(k)}$; Γράψτε τον δείκτη του.`, label: 'ν =', v: k, how: T`$${a1} + (\nu - 1) \cdot ${w} = ${term(k)}$.` }),
        num({ at: at('5.2'), marks: 5, ask: T`Να υπολογίσετε το άθροισμα των $20$ πρώτων όρων.`, v: 10 * (2 * a1 + 19 * w), how: T`$S_{20} = \frac{20}{2}[2 \cdot ${a1 < 0 ? `(${a1})` : a1} + 19 \cdot ${w}]$.` }),
      ],
    };
  },
};
const geometric2: Maker = {
  id: 'algA-2-geometric', marks: 25, at: [at('5.3')],
  make: (r) => {
    const a1 = r.pick([1, 2, 3, 5]), q = r.pick([2, 3, -2]), i = 2, j = 5, term = (v: number) => a1 * q ** (v - 1), k = Math.abs(q) === 2 ? 8 : 6;
    const base = q < 0 ? `(${q})` : `${q}`;
    return {
      stem: T`Σε μια γεωμετρική πρόοδο $(\alpha_{\nu})$ είναι $\alpha_{${i}} = ${term(i)}$ και $\alpha_{${j}} = ${term(j)}$.`,
      items: [
        num({ at: at('5.3'), marks: 7, ask: T`Να βρείτε τον λόγο $\lambda$.`, label: 'λ =', v: q, how: T`$\frac{\alpha_5}{\alpha_2} = \lambda^3 = ${q ** 3}$.` }),
        num({ at: at('5.3'), marks: 4, ask: T`Να βρείτε τον πρώτο όρο $\alpha_1$.`, label: 'α₁ =', v: a1 }),
        num({ at: at('5.3'), marks: 7, ask: T`Ποιος όρος της προόδου είναι ίσος με $${term(k)}$; Γράψτε τον δείκτη του.`, label: 'ν =', v: k, how: T`$${a1 === 1 ? '' : `${a1} \\cdot `}${base}^{\nu - 1} = ${term(k)}$, άρα $\nu - 1 = ${k - 1}$.` }),
        num({ at: at('5.3'), marks: 7, ask: T`Να υπολογίσετε το άθροισμα των $6$ πρώτων όρων.`, v: (a1 * (q ** 6 - 1)) / (q - 1), how: T`$S_6 = ${a1} \cdot \frac{${base}^6 - 1}{${q} - 1}$.` }),
      ],
    };
  },
};
const domain2: Maker = {
  id: 'algA-2-domain', marks: 25, at: [at('6.1')],
  make: (r) => {
    const a = r.int(1, 4), b = r.pick([-3, -2, -1, 5, 6].filter((x) => x !== a)), x0 = a + 1, k = a + b;
    return {
      stem: T`Δίνεται η συνάρτηση $f(x) = \frac{x^2${coPlus(-k, 'x')}${plus(a * b)}}{x - ${a}}$.`,
      items: [
        set({ at: at('6.1'), marks: 6, ask: 'Να βρείτε το πεδίο ορισμού της.', v: [[-Infinity, a, false, false], [a, Infinity, false, false]], how: T`Πρέπει $x - ${a} \neq 0$.` }),
        formula({ at: at('6.1'), marks: 7, ask: 'Να απλοποιήσετε τον τύπο της.', label: 'f(x) =', src: `x${plus(-b).replace(/ /g, '')}`, tex: `x${plus(-b)}`, how: T`Ο αριθμητής είναι $(x - ${a})(x${plus(-b)})$.` }),
        num({ at: at('6.1'), marks: 5, ask: T`Να υπολογίσετε την τιμή $f(${x0})$.`, v: x0 - b }),
        num({ at: at('6.1'), marks: 7, ask: T`Για ποια τιμή του $x$ είναι $f(x) = 10$;`, label: 'x =', v: 10 + b, how: T`$x${plus(-b)} = 10$. Η τιμή ανήκει στο πεδίο ορισμού.` }),
      ],
    };
  },
};
const points2: Maker = {
  id: 'algA-2-points', marks: 25, at: [at('6.2')],
  make: (r) => {
    const [u, v, h] = r.pick([[3, 4, 5], [6, 8, 10], [5, 12, 13], [8, 6, 10]] as Array<[number, number, number]>), a = r.int(-3, 3), b = r.pick([-4, -2, 1, 2, 3]);
    return {
      stem: T`Δίνονται τα σημεία $A(${a}, ${b})$ και $B(${a + u}, ${b + v})$ του καρτεσιανού επιπέδου.`,
      items: [
        num({ at: at('6.2'), marks: 8, ask: T`Να υπολογίσετε την απόσταση $(AB)$.`, v: h, how: T`$\sqrt{${u}^2 + ${v}^2} = ${h}$.` }),
        num({ at: at('6.2'), marks: 4, ask: T`Έστω $A'$ το συμμετρικό του $A$ ως προς τον άξονα $x'x$. Ποια είναι η τεταγμένη του $A'$;`, v: -b, how: 'Ίδια τετμημένη, αντίθετη τεταγμένη.' }),
        num({ at: at('6.2'), marks: 6, ask: T`Να υπολογίσετε την απόσταση $(AA')$.`, v: 2 * Math.abs(b), how: T`$|${b} - (${-b})|$.` }),
        num({ at: at('6.2'), marks: 7, ask: T`Η γραφική παράσταση της $f(x) = x^2 + \kappa$ περνά από το $A$. Να βρείτε τον αριθμό $\kappa$.`, label: 'κ =', v: b - a * a, how: T`$f(${a}) = ${b}$.` }),
      ],
    };
  },
};
const line2: Maker = {
  id: 'algA-2-line', marks: 25, at: [at('6.3')],
  make: (r) => {
    const a = r.pick([2, -2, 3, -3, 1, -1]), x0 = r.pick([2, 3, 4]), b = -a * x0, p = r.int(-3, 1), q = p + r.int(2, 4), f = (x: number) => a * x + b;
    return {
      stem: T`Μια ευθεία $\varepsilon$ περνά από τα σημεία $A(${p}, ${f(p)})$ και $B(${q}, ${f(q)})$.`,
      items: [
        num({ at: at('6.3'), marks: 6, ask: T`Να βρείτε την κλίση της.`, v: a, how: T`$\frac{${f(q)}${plus(-f(p))}}{${q}${plus(-p)}}$.` }),
        formula({ at: at('6.3'), marks: 7, ask: T`Να βρείτε την εξίσωσή της στη μορφή $y = \alpha x + \beta$.`, label: 'y =', src: `${a}*x${plus(b).replace(/ /g, '')}`, tex: `${co(a, 'x')}${plus(b)}` }),
        num({ at: at('6.3'), marks: 5, ask: T`Σε ποιο $x$ τέμνει τον άξονα $x'x$;`, label: 'x =', v: x0, how: T`Λύνουμε την $${co(a, 'x')}${plus(b)} = 0$.` }),
        num({ at: at('6.3'), marks: 7, ask: 'Να υπολογίσετε το εμβαδόν του τριγώνου που σχηματίζει η ευθεία με τους άξονες.', v: (x0 * Math.abs(b)) / 2, how: T`Κάθετες πλευρές $${x0}$ και $${Math.abs(b)}$.` }),
      ],
    };
  },
};

/* ---------- Θέμα 3: combination ---------- */

const family3: Maker = {
  id: 'algA-3-family', marks: 25, at: [at('3.3'), at('4.2')],
  make: (r) => {
    const k = r.int(1, 4), m = r.pick([1, 2, 3].filter((x) => x !== k)), N = 2 * m * m + 2 * k * k;
    return {
      stem: T`Δίνεται η εξίσωση $x^2 - 2\lambda x + \lambda^2 - ${k * k} = 0$ με παράμετρο $\lambda \in \mathbb{R}$.`,
      items: [
        num({ at: at('3.3'), marks: 6, ask: T`Να υπολογίσετε τη διακρίνουσα και να δείξετε ότι δεν εξαρτάται από το $\lambda$. Ποια είναι η τιμή της;`, label: 'Δ =', v: 4 * k * k, how: T`$4\lambda^2 - 4(\lambda^2 - ${k * k})$. Είναι θετική, άρα η εξίσωση έχει δύο άνισες ρίζες για κάθε $\lambda$.` }),
        formula({ at: at('3.3'), marks: 6, ask: T`Να βρείτε τη μεγαλύτερη ρίζα με τη βοήθεια του $\lambda$.`, src: `λ+${k}`, tex: T`\lambda + ${k}`, how: T`$\frac{2\lambda \pm ${2 * k}}{2} = \lambda \pm ${k}$.` }),
        list({ at: at('3.3'), marks: 6, ask: T`Για ποιες τιμές του $\lambda$ ισχύει $x_1^2 + x_2^2 = ${N}$; Γράψτε τις από τη μικρότερη στη μεγαλύτερη.`, v: [-m, m], how: T`$x_1^2 + x_2^2 = (\lambda - ${k})^2 + (\lambda + ${k})^2 = 2\lambda^2 + ${2 * k * k}$.` }),
        set({ at: at('4.2'), marks: 7, ask: T`Για ποιες τιμές του $\lambda$ οι ρίζες είναι ετερόσημες;`, v: [[-k, k, false, false]], how: T`Πρέπει $x_1x_2 = \lambda^2 - ${k * k} < 0$.` }),
      ],
    };
  },
};
const always3: Maker = {
  id: 'algA-3-always', marks: 25, at: [at('3.3'), at('4.2')],
  make: (r) => {
    const k = r.pick([2, 3, 4, 5]), a = r.pick([1, 4]), edge = 2 * k * Math.sqrt(a), l = edge + r.pick([1, 2, 3]);
    return {
      stem: T`Δίνεται το τριώνυμο $f(x) = ${co(a, 'x^2')} + \lambda x + ${k * k}$ με παράμετρο $\lambda \in \mathbb{R}$.`,
      items: [
        formula({ at: at('3.3'), marks: 5, ask: T`Να γράψετε τη διακρίνουσά του με τη βοήθεια του $\lambda$.`, label: 'Δ =', src: `λ^2-${4 * a * k * k}`, tex: T`\lambda^2 - ${4 * a * k * k}` }),
        list({ at: at('3.3'), marks: 6, ask: T`Για ποιες τιμές του $\lambda$ το τριώνυμο έχει διπλή ρίζα; Γράψτε τις από τη μικρότερη στη μεγαλύτερη.`, v: [-edge, edge], how: T`$\Delta = 0 \Leftrightarrow \lambda^2 = ${edge * edge}$.` }),
        set({ at: at('4.2'), marks: 7, ask: T`Για ποιες τιμές του $\lambda$ είναι $f(x) > 0$ για κάθε $x \in \mathbb{R}$;`, v: [[-edge, edge, false, false]], how: T`$\alpha = ${a} > 0$ και πρέπει $\Delta < 0$.` }),
        num({ at: at('3.3'), marks: 7, ask: T`Για $\lambda = ${l}$, έστω $x_1, x_2$ οι ρίζες του. Να υπολογίσετε την παράσταση $\frac{1}{x_1} + \frac{1}{x_2}$.`, v: -l / (k * k), tex: frac(-l, k * k), how: T`$\frac{x_1 + x_2}{x_1x_2} = \frac{-\beta}{\gamma}$.` }),
      ],
    };
  },
};
const rational3: Maker = {
  id: 'algA-3-function', marks: 25, at: [at('6.1'), at('3.3'), at('4.2'), at('6.2')],
  make: (r) => {
    const x1 = r.int(-3, 0), x2 = x1 + r.int(3, 6), s = x1 + x2, p = x1 * x2, c = x2 + r.int(1, 3);
    const v2 = c * c - s * c + p;
    return {
      stem: T`Δίνεται η συνάρτηση $f(x) = \sqrt{x^2${coPlus(-s, 'x')}${plus(p)}}$.`,
      items: [
        list({ at: at('3.3'), marks: 5, ask: T`Να βρείτε τις ρίζες του τριωνύμου $x^2${coPlus(-s, 'x')}${plus(p)}$, από τη μικρότερη στη μεγαλύτερη.`, v: [x1, x2] }),
        set({ at: [at('6.1'), at('4.2')], marks: 8, ask: T`Να βρείτε το πεδίο ορισμού της $f$.`, v: [[-Infinity, x1, false, true], [x2, Infinity, true, false]], how: T`Πρέπει το υπόριζο να είναι $\ge 0$: έξω από τις ρίζες, μαζί με αυτές.` }),
        num({ at: at('6.2'), marks: 5, ask: T`Να βρείτε το σημείο της $C_f$ με τετμημένη $${c}$. Ποια είναι η τεταγμένη του;`, v: Math.sqrt(v2), tex: root(v2) }),
        list({ at: at('6.2'), marks: 7, ask: T`Σε ποια $x$ η $C_f$ τέμνει την ευθεία $y = ${root(v2)}$; Γράψτε τα από το μικρότερο στο μεγαλύτερο.`, v: [s - c, c], how: T`$x^2${coPlus(-s, 'x')}${plus(p)} = ${v2}$. Το άθροισμα των δύο λύσεων είναι $${s}$.` }),
      ],
    };
  },
};
const mean3: Maker = {
  id: 'algA-3-mean', marks: 25, at: [at('3.3'), at('5.2'), at('5.3')],
  make: (r) => {
    const x = r.pick([2, 3, 4]), q = r.pick([2, 3]), d = x * (q - 1), e = x * q * (q - 1);
    const y1 = r.int(1, 3), y2 = y1 + r.pick([2, 4]), m = (y1 + y2) / 2, last = y1 * y2;
    return {
      stem: T`Δίνονται οι αριθμοί $x,\ x + ${d},\ x + ${d + e}$ με $x \neq 0$ και οι αριθμοί $y^2,\ ${m}y,\ ${last}$.`,
      items: [
        num({ at: at('5.3'), marks: 8, ask: T`Να βρείτε το $x$ ώστε οι τρεις πρώτοι αριθμοί να είναι, με τη σειρά που δίνονται, διαδοχικοί όροι γεωμετρικής προόδου.`, label: 'x =', v: x, how: T`$(x + ${d})^2 = x(x + ${d + e}) \Leftrightarrow ${d * d} = ${e - d}x$.` }),
        num({ at: at('5.3'), marks: 4, ask: 'Ποιος είναι ο λόγος αυτής της προόδου;', label: 'λ =', v: q }),
        list({ at: [at('3.3'), at('5.2')], marks: 8, ask: T`Για ποιες τιμές του $y$ οι τρεις δεύτεροι αριθμοί είναι, με τη σειρά που δίνονται, διαδοχικοί όροι αριθμητικής προόδου; Γράψτε τις από τη μικρότερη στη μεγαλύτερη.`, v: [y1, y2], how: T`$2 \cdot ${m}y = y^2 + ${last} \Leftrightarrow y^2 - ${2 * m}y + ${last} = 0$.` }),
        num({ at: at('5.2'), marks: 5, ask: 'Για τη μεγαλύτερη από αυτές τις τιμές, ποια είναι η διαφορά της προόδου;', label: 'ω =', v: m * y2 - y2 * y2, how: T`Οι όροι είναι $${y2 * y2}, ${m * y2}, ${last}$.` }),
      ],
    };
  },
};
const distance3: Maker = {
  id: 'algA-3-distance', marks: 25, at: [at('2.3'), at('2.4'), at('4.2')],
  make: (r) => {
    const c = r.pick([-2, -1, 1, 2, 3]), k = r.int(2, 5), lo = c - k, hi = c + k;
    return {
      stem: T`Για τον πραγματικό αριθμό $x$ ισχύει $|x${plus(-c)}| < ${k}$.`,
      items: [
        set({ at: at('2.3'), marks: 6, ask: T`Να βρείτε το διάστημα στο οποίο ανήκει ο $x$.`, v: [[lo, hi, false, false]], how: T`$-${k} < x${plus(-c)} < ${k}$.` }),
        num({ at: at('2.4'), marks: 7, ask: T`Για αυτά τα $x$, η παράσταση $A = \sqrt{(x${plus(-lo)})^2} + \sqrt{(x${plus(-hi)})^2}$ είναι σταθερή. Να βρείτε την τιμή της.`, label: 'A =', v: hi - lo, how: T`$|x${plus(-lo)}| + |x${plus(-hi)}| = (x${plus(-lo)}) - (x${plus(-hi)})$.` }),
        formula({ at: at('4.2'), marks: 6, ask: T`Να βρείτε τριώνυμο της μορφής $x^2 + \beta x + \gamma$ που είναι αρνητικό ακριβώς για αυτά τα $x$.`, src: `x^2${plus(-2 * c).replace(/ /g, '')}*x${plus(lo * hi).replace(/ /g, '')}`, tex: `x^2${coPlus(-2 * c, 'x')}${plus(lo * hi)}`, how: T`$(x${plus(-lo)})(x${plus(-hi)})$.` }),
        list({ at: at('2.3'), marks: 6, ask: T`Ποιοι αριθμοί $x$ επαληθεύουν την εξίσωση $|x${plus(-c)}| = ${k - 1}$; Γράψτε τους από τον μικρότερο στον μεγαλύτερο.`, v: [c - k + 1, c + k - 1] }),
      ],
    };
  },
};
const surds3: Maker = {
  id: 'algA-3-surds', marks: 25, at: [at('2.1'), at('2.4')],
  make: (r) => {
    const m = r.pick([1, 2, 3, 4]), u = m * m + 1;
    return {
      stem: T`Δίνονται οι αριθμοί $\alpha = \sqrt{${u}} + ${m}$ και $\beta = \sqrt{${u}} - ${m}$.`,
      items: [
        num({ at: at('2.4'), marks: 6, ask: T`Να υπολογίσετε το γινόμενο $\alpha\beta$.`, v: 1, how: T`$(\sqrt{${u}})^2 - ${m}^2 = ${u} - ${m * m}$.` }),
        num({ at: at('2.1'), marks: 6, ask: T`Να υπολογίσετε την παράσταση $\alpha^2 + \beta^2$.`, v: 4 * m * m + 2, how: T`$(\alpha - \beta)^2 + 2\alpha\beta = ${2 * m}^2 + 2$.` }),
        num({ at: at('2.1'), marks: 7, ask: T`Να υπολογίσετε την παράσταση $\alpha^3 - \beta^3$.`, v: 2 * m * (4 * m * m + 3), how: T`$(\alpha - \beta)(\alpha^2 + \alpha\beta + \beta^2) = ${2 * m} \cdot ${4 * m * m + 3}$.` }),
        num({ at: at('2.4'), marks: 6, ask: T`Να υπολογίσετε την παράσταση $\frac{1}{\alpha} + \frac{1}{\beta}$.`, v: 2 * Math.sqrt(u), tex: T`2\sqrt{${u}}`, how: T`$\frac{\alpha + \beta}{\alpha\beta} = \alpha + \beta$.` }),
      ],
    };
  },
};
const chord3: Maker = {
  id: 'algA-3-chord', marks: 25, at: [at('3.3'), at('4.2'), at('6.2'), at('6.3')],
  make: (r) => {
    const b = r.pick([-4, -3, -2, 2, 3]), c = r.int(-3, 4), x1 = r.int(-2, 1), x2 = x1 + r.int(2, 4), f = (x: number) => x * x + b * x + c;
    const m = x1 + x2 + b, k = f(x1) - m * x1, w = x2 - x1;
    return {
      stem: T`Δίνεται η συνάρτηση $f(x) = x^2${coPlus(b, 'x')}${plus(c)}$ και τα σημεία $A, B$ της $C_f$ με τετμημένες $${x1}$ και $${x2}$.`,
      items: [
        formula({ at: at('6.3'), marks: 8, ask: T`Να βρείτε την εξίσωση της ευθείας $AB$.`, label: 'y =', src: `${m}*x${plus(k).replace(/ /g, '')}`, tex: m === 0 ? `${k}` : `${co(m, 'x')}${plus(k)}`, how: T`$A(${x1}, ${f(x1)})$, $B(${x2}, ${f(x2)})$ και κλίση $\frac{${f(x2)}${plus(-f(x1))}}{${w}} = ${m}$.` }),
        num({ at: at('6.2'), marks: 6, ask: T`Να υπολογίσετε την απόσταση $(AB)$.`, v: w * Math.sqrt(1 + m * m), tex: root(w * w * (1 + m * m)) }),
        set({ at: at('4.2'), marks: 6, ask: T`Για ποιες τιμές του $x$ η $C_f$ βρίσκεται κάτω από την ευθεία $AB$;`, v: [[x1, x2, false, false]], how: T`Η διαφορά είναι $(x${plus(-x1)})(x${plus(-x2)})$ και πρέπει να είναι αρνητική.` }),
        list({ at: at('3.3'), marks: 5, ask: T`Σε ποια $x$ η $C_f$ τέμνει την ευθεία $y = ${c}$; Γράψτε τα από το μικρότερο στο μεγαλύτερο.`, v: [0, -b].sort((p, q) => p - q), how: T`$x^2${coPlus(b, 'x')} = 0$.` }),
      ],
    };
  },
};

/* ---------- Θέμα 4: problems ---------- */

const seats4: Maker = {
  id: 'algA-4-seats', marks: 25, at: [at('5.2'), at('4.1'), at('3.3')],
  make: (r) => {
    const w = r.pick([2, 4]), a = r.pick([12, 14, 16, 20]), rows = r.pick([15, 18, 20]), term = (v: number) => a + (v - 1) * w, sum = (v: number) => (v * (2 * a + (v - 1) * w)) / 2;
    const full = r.int(6, 10), from = r.int(8, 12), line = term(from) - 1;
    return {
      stem: T`Ένα θέατρο έχει $${rows}$ σειρές καθισμάτων. Η πρώτη σειρά έχει $${a}$ καθίσματα και κάθε επόμενη έχει $${w}$ περισσότερα από την προηγούμενη.`,
      items: [
        formula({ at: at('5.2'), marks: 6, ask: T`Να γράψετε το πλήθος των καθισμάτων της $\nu$-οστής σειράς με τη βοήθεια του $\nu$, σε απλή μορφή.`, src: `${w}*ν${plus(a - w).replace(/ /g, '')}`, tex: T`${w}\nu${plus(a - w)}`, how: T`$${a} + (\nu - 1) \cdot ${w}$.` }),
        num({ at: at('5.2'), marks: 6, ask: 'Πόσα καθίσματα έχει συνολικά το θέατρο;', v: sum(rows), how: T`$S_{${rows}} = \frac{${rows}}{2}(${a} + ${term(rows)})$.` }),
        num({ at: at('4.1'), marks: 6, ask: T`Από ποια σειρά και μετά οι σειρές έχουν περισσότερα από $${line}$ καθίσματα;`, label: 'ν =', v: from, how: T`$${w}\nu${plus(a - w)} > ${line}$ με $\nu$ ακέραιο.` }),
        num({ at: at('3.3'), marks: 7, ask: T`Σε μια παράσταση οι $${sum(full)}$ θεατές γέμισαν ακριβώς τις πρώτες σειρές. Πόσες σειρές γέμισαν;`, v: full, how: T`$\frac{\nu}{2}[${2 * a} + ${w}(\nu - 1)] = ${sum(full)} \Leftrightarrow ${w / 2 === 1 ? '' : w / 2}\nu^2 + ${a - w / 2}\nu - ${sum(full)} = 0$ και κρατάμε τη θετική ρίζα.` }),
      ],
    };
  },
};
const fence4: Maker = {
  id: 'algA-4-fence', marks: 25, at: [at('6.1'), at('4.2'), at('2.2')],
  make: (r) => {
    const x1 = r.int(3, 8), x2 = x1 + 2 * r.int(2, 5), h = x1 + x2, area = x1 * x2;
    return {
      stem: T`Με $${2 * h}$ μέτρα συρματόπλεγμα περιφράζουμε έναν κήπο σε σχήμα ορθογωνίου. Έστω $x$ μέτρα το μήκος της μιας πλευράς του.`,
      items: [
        formula({ at: at('6.1'), marks: 6, ask: T`Να γράψετε το εμβαδόν $E$ του κήπου ως συνάρτηση του $x$.`, label: 'E(x) =', src: `x*(${h}-x)`, tex: `x(${h} - x)`, how: T`Η άλλη πλευρά είναι $${h} - x$.` }),
        set({ at: at('6.1'), marks: 5, ask: T`Ποιες τιμές μπορεί να πάρει το $x$;`, v: [[0, h, false, false]], how: T`Πρέπει $x > 0$ και $${h} - x > 0$.` }),
        set({ at: at('4.2'), marks: 8, ask: T`Για ποιες τιμές του $x$ το εμβαδόν είναι τουλάχιστον $${area}$ τετραγωνικά μέτρα;`, v: [[x1, x2, true, true]], how: T`$x^2 - ${h}x + ${area} \le 0$, με ρίζες $${x1}$ και $${x2}$.` }),
        num({ at: at('2.2'), marks: 6, ask: T`Γράφοντας $E(x) = ${(h / 2) ** 2} - (x - ${h / 2})^2$, να βρείτε το μεγαλύτερο εμβαδόν που μπορεί να έχει ο κήπος.`, unit: 'm²', v: (h / 2) ** 2, how: T`$(x - ${h / 2})^2 \ge 0$, με ισότητα για $x = ${h / 2}$: ο κήπος είναι τετράγωνο.` }),
      ],
    };
  },
};
const taxi4: Maker = {
  id: 'algA-4-offers', marks: 25, at: [at('6.3'), at('3.1'), at('4.1')],
  make: (r) => {
    const q = r.pick([0.2, 0.3, 0.5]), gap = r.pick([0.1, 0.2]), p = Math.round((q + gap) * 10) / 10, x0 = r.pick([60, 80, 100, 120]), a = r.pick([20, 25, 30]), b = a + Math.round(gap * x0), far = x0 + r.pick([40, 50, 100]);
    const up = (v: number) => nt(v, 2);
    return {
      stem: T`Δύο εταιρείες νοικιάζουν αυτοκίνητα για μία ημέρα. Η εταιρεία Α ζητά $${a}$ ευρώ και $${up(p)}$ ευρώ για κάθε χιλιόμετρο. Η εταιρεία Β ζητά $${b}$ ευρώ και $${up(q)}$ ευρώ για κάθε χιλιόμετρο. Έστω $x$ τα χιλιόμετρα της ημέρας.`,
      items: [
        formula({ at: at('6.3'), marks: 6, ask: T`Να γράψετε το κόστος $f(x)$ στην εταιρεία Α.`, label: 'f(x) =', src: `${p}*x+${a}`, tex: `${up(p)}x + ${a}` }),
        num({ at: at('6.3'), marks: 5, ask: T`Πόσα ευρώ θα πληρώσει κάποιος στην εταιρεία Β για $${far}$ χιλιόμετρα;`, v: Math.round((b + q * far) * 100) / 100 }),
        num({ at: at('3.1'), marks: 7, ask: 'Για πόσα χιλιόμετρα το κόστος είναι το ίδιο στις δύο εταιρείες;', label: 'x =', v: x0, how: T`$${up(p)}x + ${a} = ${up(q)}x + ${b} \Leftrightarrow ${up(gap)}x = ${b - a}$.` }),
        set({ at: at('4.1'), marks: 7, ask: T`Για ποιες τιμές του $x$ συμφέρει η εταιρεία Β;`, v: [[x0, Infinity, false, false]], how: T`$${up(q)}x + ${b} < ${up(p)}x + ${a}$. Η γραφική παράσταση της Β είναι τότε κάτω από της Α.` }),
      ],
    };
  },
};
const ball4: Maker = {
  id: 'algA-4-ball', marks: 25, at: [at('5.3')],
  make: (r) => {
    const top = r.pick([8, 16, 32]), k = r.pick([4, 5]), hits = r.pick([4, 5]), after = (v: number) => top / 2 ** v;
    const path = top + 2 * Array.from({ length: hits - 1 }, (_, i) => after(i + 1)).reduce((s, x) => s + x, 0);
    return {
      stem: T`Μια μπάλα πέφτει από ύψος $${top}$ μέτρων. Κάθε φορά που χτυπά στο έδαφος αναπηδά στο μισό του ύψους από το οποίο έπεσε. Έστω $h_{\nu}$ το ύψος, σε μέτρα, στο οποίο φτάνει μετά τη $\nu$-οστή αναπήδηση.`,
      items: [
        num({ at: at('5.3'), marks: 5, ask: T`Να βρείτε το $h_3$.`, unit: 'm', v: after(3) }),
        formula({ at: at('5.3'), marks: 7, ask: T`Η ακολουθία $h_{\nu}$ είναι γεωμετρική πρόοδος. Να γράψετε τον $h_{\nu}$ με τη βοήθεια του $\nu$.`, src: `${top}*(1/2)^ν`, tex: T`${top} \cdot \left(\frac{1}{2}\right)^{\nu}`, how: T`$h_1 = ${after(1)}$, $\lambda = \frac{1}{2}$, άρα $h_{\nu} = ${after(1)} \cdot \left(\frac{1}{2}\right)^{\nu-1}$.` }),
        num({ at: at('5.3'), marks: 6, ask: T`Μετά από ποια αναπήδηση φτάνει σε ύψος $${nt(after(k))}$ μέτρων;`, label: 'ν =', v: k }),
        num({ at: at('5.3'), marks: 7, ask: T`Πόσα μέτρα έχει διανύσει συνολικά όταν χτυπά στο έδαφος για $${hits}$η φορά;`, unit: 'm', v: path, how: T`$${top} + 2(h_1 + \dots + h_{${hits - 1}})$: κάθε αναπήδηση είναι μια άνοδος και μια κάθοδος.` }),
      ],
    };
  },
};
const pool4: Maker = {
  id: 'algA-4-pool', marks: 25, at: [at('6.1'), at('3.3'), at('4.2')],
  make: (r) => {
    const a = r.pick([10, 12, 15]), b = r.pick([5, 6, 8]), x = r.pick([1, 2, 3]), s = 2 * (a + b), area = 4 * x * x + s * x;
    return {
      stem: T`Μια πισίνα έχει σχήμα ορθογωνίου με διαστάσεις $${a}$ m και $${b}$ m. Γύρω της φτιάχνουμε πλακόστρωτο διάδρομο με σταθερό πλάτος $x$ m, που σχηματίζει μαζί με την πισίνα ένα μεγαλύτερο ορθογώνιο.`,
      items: [
        formula({ at: at('6.1'), marks: 7, ask: T`Να γράψετε το εμβαδόν του διαδρόμου ως συνάρτηση του $x$, σε απλή μορφή.`, label: 'Δ(x) =', src: `4*x^2+${s}*x`, tex: `4x^2 + ${s}x`, how: T`$(${a} + 2x)(${b} + 2x) - ${a} \cdot ${b}$.` }),
        num({ at: at('6.1'), marks: 4, ask: T`Πόσο είναι το εμβαδόν του διαδρόμου για $x = 0{,}5$;`, unit: 'm²', v: 1 + s / 2 }),
        num({ at: at('3.3'), marks: 7, ask: T`Ο διάδρομος έχει εμβαδόν $${area}$ m². Να βρείτε το πλάτος του.`, unit: 'm', v: x, how: T`$4x^2 + ${s}x - ${area} = 0$. Η άλλη ρίζα είναι αρνητική και απορρίπτεται.` }),
        set({ at: at('4.2'), marks: 7, ask: T`Έχουμε πλακάκια για το πολύ $${area}$ m². Ποιες τιμές μπορεί να πάρει το πλάτος $x > 0$;`, v: [[0, x, false, true]], how: T`$4x^2 + ${s}x - ${area} \le 0$ και $x > 0$.` }),
      ],
    };
  },
};
const price4: Maker = {
  id: 'algA-4-price', marks: 25, at: [at('6.1'), at('3.3'), at('4.2'), at('2.2')],
  make: (r) => {
    const m = r.int(4, 8), p = m + 2 * r.int(2, 5), k = r.pick([5, 10]), best = k * ((p + m) / 2) ** 2;
    return {
      stem: T`Ένα κατάστημα πουλά $${k * m}$ μπλούζες την ημέρα προς $${p}$ ευρώ τη μία. Για κάθε $1$ ευρώ που μειώνει την τιμή, πουλά $${k}$ μπλούζες περισσότερες την ημέρα. Έστω $x$ ευρώ η μείωση της τιμής, με $0 \le x < ${p}$.`,
      items: [
        formula({ at: at('6.1'), marks: 7, ask: T`Να γράψετε τα έσοδα της ημέρας ως συνάρτηση του $x$.`, label: 'E(x) =', src: `(${p}-x)*(${k * m}+${k}*x)`, tex: `(${p} - x)(${k * m} + ${k}x)`, how: 'Τιμή επί πλήθος.' }),
        num({ at: at('3.3'), marks: 6, ask: 'Με ποια μείωση, διαφορετική από το μηδέν, τα έσοδα μένουν ίσα με τα αρχικά;', unit: '€', v: p - m, how: T`$(${p} - x)(${k * m} + ${k}x) = ${k * m * p} \Leftrightarrow x^2 - ${p - m}x = 0$.` }),
        set({ at: at('4.2'), marks: 6, ask: T`Για ποιες τιμές του $x$ τα έσοδα είναι μεγαλύτερα από τα αρχικά;`, v: [[0, p - m, false, false]], how: T`$x^2 - ${p - m}x < 0$.` }),
        num({ at: at('2.2'), marks: 6, ask: T`Γράφοντας $E(x) = ${best} - ${k}(x - ${(p - m) / 2})^2$, να βρείτε τα μεγαλύτερα δυνατά έσοδα.`, unit: '€', v: best, how: T`$(x - ${(p - m) / 2})^2 \ge 0$, με ισότητα για $x = ${(p - m) / 2}$.` }),
      ],
    };
  },
};
const wages4: Maker = {
  id: 'algA-4-wages', marks: 25, at: [at('5.2'), at('5.3')],
  make: (r) => {
    const a = r.pick([40, 50, 60]), w = r.pick([5, 10]), b = r.pick([1, 2]), weeks = 10;
    const one = (weeks * (2 * a + (weeks - 1) * w)) / 2, two = b * (2 ** weeks - 1);
    let first = 1; while (b * 2 ** (first - 1) <= a + (first - 1) * w) first++;
    return {
      stem: T`Για μια εργασία $${weeks}$ εβδομάδων προτείνονται δύο τρόποι πληρωμής. Πρόταση Α: $${a}$ ευρώ την πρώτη εβδομάδα και κάθε επόμενη $${w}$ ευρώ περισσότερα από την προηγούμενη. Πρόταση Β: $${b}$ ευρώ την πρώτη εβδομάδα και κάθε επόμενη τα διπλάσια από την προηγούμενη.`,
      items: [
        num({ at: at('5.2'), marks: 5, ask: 'Πόσα ευρώ δίνει η πρόταση Α τη δέκατη εβδομάδα;', unit: '€', v: a + 9 * w }),
        num({ at: at('5.2'), marks: 6, ask: 'Πόσα ευρώ δίνει συνολικά η πρόταση Α;', unit: '€', v: one, how: T`$\frac{10}{2}(${a} + ${a + 9 * w})$.` }),
        num({ at: at('5.3'), marks: 7, ask: 'Πόσα ευρώ δίνει συνολικά η πρόταση Β;', unit: '€', v: two, how: T`$${b} \cdot \frac{2^{10} - 1}{2 - 1}$.` }),
        num({ at: [at('5.2'), at('5.3')], marks: 7, ask: 'Ποια είναι η πρώτη εβδομάδα στην οποία η πρόταση Β πληρώνει περισσότερα από την πρόταση Α;', v: first, how: T`Συγκρίνουμε τους όρους: στην $${first}$η είναι $${b * 2 ** (first - 1)} > ${a + (first - 1) * w}$ και στην προηγούμενη όχι.` }),
      ],
    };
  },
};

export const ALGEBRA_A: Record<'1' | '2' | '3' | '4', Maker[]> = {
  1: [firstTheme('algA-1', PROOFS, ALGEBRA_A_TF)],
  2: [sets2, identities2, order2, abs2, roots2, linear2, powers2, vieta2, together2, sequence2, arithmetic2, geometric2, domain2, points2, line2],
  3: [family3, always3, rational3, mean3, distance3, surds3, chord3],
  4: [seats4, fence4, taxi4, ball4, pool4, price4, wages4],
};
export const ALGEBRA_A_PROOFS = proofSingles(PROOFS);

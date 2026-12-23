/** Μαθηματικά Προσανατολισμού Β΄ Λυκείου, in the form of the exams inside the school: written by us, every answer worked out from the numbers in the question. */
import { S, choice, co, coPlus, formula, frac, list, num, plus, root, set, type Maker, type Statement } from '../kit';
import { firstTheme, proofSingles, type Proof } from './theme1';

const T = String.raw;
const at = (p: string) => `2402/${p}`;
/** « + 3» typed without spaces, for the answers the app compares. */
const p0 = (v: number) => plus(v).replace(/ /g, '');
const v2 = (x: number, y: number) => `(${x}, ${y})`;
const vec = (s: string) => T`\vec{${s}}`;
const A = vec(T`\alpha`), B = vec(T`\beta`);
const arrow = (s: string) => T`\overrightarrow{${s}}`;
/** Γx + Δy + Ε = 0. */
const lineEq = (a: number, b: number, c: number) => `${co(a, 'x')}${coPlus(b, 'y')}${plus(c)} = 0`;
/** y = (a/b)x + c, for the page and for the comparison. */
const slopeTex = (a: number, b: number) => { const f = frac(a, b); return f === '1' ? 'x' : f === '-1' ? '-x' : `${f}x`; };
const COORDS = 'Γράψτε πρώτα την τετμημένη και μετά την τεταγμένη.';

/* ---------- Θέμα 1 ---------- */

const PROOFS: Proof[] = [
  { at: at('1.3'), ask: T`Έστω $M$ το μέσο ενός ευθύγραμμου τμήματος $AB$ και $O$ ένα σημείο αναφοράς. Να αποδείξετε ότι $${arrow('OM')} = \frac{1}{2}(${arrow('OA')} + ${arrow('OB')})$.`,
    criteria: [[T`$${arrow('OM')} = ${arrow('OA')} + ${arrow('AM')}$ και $${arrow('OM')} = ${arrow('OB')} + ${arrow('BM')}$`, 6], [T`Προσθέτει κατά μέλη: $2${arrow('OM')} = ${arrow('OA')} + ${arrow('OB')} + ${arrow('AM')} + ${arrow('BM')}$`, 4], [T`Αφού το $M$ είναι μέσο, $${arrow('AM')} + ${arrow('BM')} = \vec{0}$, και καταλήγει`, 5]] },
  { at: at('1.4'), ask: T`Να αποδείξετε ότι οι συντεταγμένες του μέσου $M(x, y)$ του τμήματος με άκρα $A(x_1, y_1)$ και $B(x_2, y_2)$ είναι $x = \frac{x_1 + x_2}{2}$ και $y = \frac{y_1 + y_2}{2}$.`,
    criteria: [[T`$${arrow('OM')} = \frac{1}{2}(${arrow('OA')} + ${arrow('OB')})$`, 5], [T`Γράφει τις συντεταγμένες των διανυσμάτων: $${arrow('OM')} = (x, y)$, $${arrow('OA')} = (x_1, y_1)$, $${arrow('OB')} = (x_2, y_2)$`, 5], [T`$(x, y) = \frac{1}{2}[(x_1, y_1) + (x_2, y_2)]$ και εξισώνει τις συντεταγμένες`, 5]] },
  { at: at('1.4'), ask: T`Να αποδείξετε ότι το διάνυσμα με άκρα τα σημεία $A(x_1, y_1)$ και $B(x_2, y_2)$ έχει συντεταγμένες $(x_2 - x_1, y_2 - y_1)$.`,
    criteria: [[T`$${arrow('AB')} = ${arrow('OB')} - ${arrow('OA')}$`, 6], [T`$${arrow('OA')} = (x_1, y_1)$ και $${arrow('OB')} = (x_2, y_2)$`, 4], [T`$${arrow('AB')} = (x_2, y_2) - (x_1, y_1) = (x_2 - x_1, y_2 - y_1)$`, 5]] },
  { at: at('1.4'), ask: T`Να αποδείξετε ότι το μέτρο του διανύσματος $${A} = (x, y)$ είναι $|${A}| = \sqrt{x^2 + y^2}$.`,
    criteria: [[T`Παίρνει σημείο $A(x, y)$ με $${arrow('OA')} = ${A}$ και τις προβολές του $A_1, A_2$ στους άξονες`, 5], [T`Πυθαγόρειο θεώρημα: $|${A}|^2 = (OA)^2 = (OA_1)^2 + (A_1A)^2$`, 5], [T`$= |x|^2 + |y|^2 = x^2 + y^2$ και παίρνει τη ρίζα`, 5]] },
  { at: at('1.5'), ask: T`Δύο διανύσματα $${A}, ${B}$ δεν είναι παράλληλα στον άξονα $y'y$ και έχουν συντελεστές διεύθυνσης $\lambda_1, \lambda_2$. Να αποδείξετε ότι $${A} \perp ${B} \Leftrightarrow \lambda_1\lambda_2 = -1$.`,
    criteria: [[T`Με $${A} = (x_1, y_1)$ και $${B} = (x_2, y_2)$: $${A} \perp ${B} \Leftrightarrow ${A} \cdot ${B} = 0$`, 5], [T`$\Leftrightarrow x_1x_2 + y_1y_2 = 0 \Leftrightarrow y_1y_2 = -x_1x_2$`, 4], [T`Διαιρεί με $x_1x_2 \neq 0$: $\frac{y_1}{x_1} \cdot \frac{y_2}{x_2} = -1$, δηλαδή $\lambda_1\lambda_2 = -1$`, 6]] },
  { at: at('1.5'), ask: T`Αν $${A} = (x_1, y_1)$ και $${B} = (x_2, y_2)$ είναι μη μηδενικά διανύσματα που σχηματίζουν γωνία $\theta$, να αποδείξετε ότι $\sigma\upsilon\nu\theta = \frac{x_1x_2 + y_1y_2}{\sqrt{x_1^2 + y_1^2} \cdot \sqrt{x_2^2 + y_2^2}}$.`,
    criteria: [[T`$${A} \cdot ${B} = |${A}| \cdot |${B}| \cdot \sigma\upsilon\nu\theta$`, 4], [T`Αφού τα μέτρα δεν είναι μηδέν, $\sigma\upsilon\nu\theta = \frac{${A} \cdot ${B}}{|${A}| \cdot |${B}|}$`, 4], [T`Αντικαθιστά την αναλυτική έκφραση του εσωτερικού γινομένου και τα μέτρα`, 7]] },
  { at: at('2.1'), ask: T`Να αποδείξετε ότι η ευθεία που διέρχεται από το σημείο $A(x_0, y_0)$ και έχει συντελεστή διεύθυνσης $\lambda$ έχει εξίσωση $y - y_0 = \lambda(x - x_0)$.`,
    criteria: [[T`Ένα σημείο $M(x, y)$ διαφορετικό από το $A$ είναι στην ευθεία αν και μόνο αν το $${arrow('AM')}$ είναι παράλληλο στην ευθεία, δηλαδή έχει συντελεστή διεύθυνσης $\lambda$`, 6], [T`$${arrow('AM')} = (x - x_0, y - y_0)$, άρα $\frac{y - y_0}{x - x_0} = \lambda \Leftrightarrow y - y_0 = \lambda(x - x_0)$`, 6], [T`Παρατηρεί ότι και οι συντεταγμένες του $A$ την επαληθεύουν`, 3]] },
  { at: at('2.2'), ask: T`Να αποδείξετε ότι κάθε εξίσωση της μορφής $Ax + By + \Gamma = 0$ με $A \neq 0$ ή $B \neq 0$ παριστάνει ευθεία.`,
    criteria: [[T`Αν $B \neq 0$: $y = -\frac{A}{B}x - \frac{\Gamma}{B}$`, 5], [T`Είναι ευθεία με συντελεστή διεύθυνσης $-\frac{A}{B}$ που τέμνει τον $y'y$ στο $\left(0, -\frac{\Gamma}{B}\right)$`, 3], [T`Αν $B = 0$, τότε $A \neq 0$ και $x = -\frac{\Gamma}{A}$`, 4], [T`Είναι ευθεία κάθετη στον άξονα $x'x$`, 3]] },
  { at: at('2.2'), ask: T`Να αποδείξετε ότι η ευθεία με εξίσωση $Ax + By + \Gamma = 0$ είναι παράλληλη στο διάνυσμα $\vec{\delta} = (B, -A)$ και κάθετη στο διάνυσμα $\vec{\eta} = (A, B)$.`,
    criteria: [[T`Αν $B \neq 0$, η ευθεία έχει συντελεστή διεύθυνσης $-\frac{A}{B}$, όσο και το $\vec{\delta}$`, 5], [T`Αν $B = 0$, η ευθεία και το $\vec{\delta} = (0, -A)$ είναι παράλληλα στον $y'y$`, 4], [T`$\vec{\delta} \cdot \vec{\eta} = BA - AB = 0$, άρα $\vec{\eta} \perp \vec{\delta}$ και το $\vec{\eta}$ είναι κάθετο στην ευθεία`, 6]] },
  { at: at('3.1'), ask: T`Να αποδείξετε ότι ο κύκλος με κέντρο $O(0, 0)$ και ακτίνα $\rho$ έχει εξίσωση $x^2 + y^2 = \rho^2$.`,
    criteria: [[T`Ένα σημείο $M(x, y)$ ανήκει στον κύκλο αν και μόνο αν $(OM) = \rho$`, 6], [T`$(OM) = \sqrt{x^2 + y^2}$`, 4], [T`$\sqrt{x^2 + y^2} = \rho \Leftrightarrow x^2 + y^2 = \rho^2$, αφού τα δύο μέλη δεν είναι αρνητικά`, 5]] },
  { at: at('3.1'), ask: T`Να αποδείξετε ότι η εφαπτομένη του κύκλου $x^2 + y^2 = \rho^2$ στο σημείο του $A(x_1, y_1)$ έχει εξίσωση $xx_1 + yy_1 = \rho^2$.`,
    criteria: [[T`Ένα σημείο $M(x, y)$ είναι στην εφαπτομένη αν και μόνο αν $${arrow('OA')} \perp ${arrow('AM')}$, δηλαδή $${arrow('OA')} \cdot ${arrow('AM')} = 0$`, 5], [T`$x_1(x - x_1) + y_1(y - y_1) = 0 \Leftrightarrow xx_1 + yy_1 = x_1^2 + y_1^2$`, 6], [T`Το $A$ είναι στον κύκλο, άρα $x_1^2 + y_1^2 = \rho^2$, και καταλήγει`, 4]] },
  { at: at('3.1'), ask: T`Να αποδείξετε ότι η εξίσωση $x^2 + y^2 + Ax + By + \Gamma = 0$ με $A^2 + B^2 - 4\Gamma > 0$ παριστάνει κύκλο, και να βρείτε το κέντρο και την ακτίνα του.`,
    criteria: [[T`Συμπληρώνει τα τετράγωνα: $\left(x + \frac{A}{2}\right)^2 + \left(y + \frac{B}{2}\right)^2 = \frac{A^2 + B^2 - 4\Gamma}{4}$`, 8], [T`Το δεύτερο μέλος είναι θετικό, άρα είναι εξίσωση κύκλου`, 3], [T`Κέντρο $K\left(-\frac{A}{2}, -\frac{B}{2}\right)$ και ακτίνα $\rho = \frac{\sqrt{A^2 + B^2 - 4\Gamma}}{2}$`, 4]] },
  { at: at('3.2'), ask: T`Να αποδείξετε ότι η παραβολή με εστία $E\left(\frac{p}{2}, 0\right)$ και διευθετούσα $\delta: x = -\frac{p}{2}$ έχει εξίσωση $y^2 = 2px$.`,
    criteria: [[T`Ένα σημείο $M(x, y)$ ανήκει στην παραβολή αν και μόνο αν $(ME) = d(M, \delta)$`, 4], [T`$\sqrt{\left(x - \frac{p}{2}\right)^2 + y^2} = \left|x + \frac{p}{2}\right|$`, 5], [T`Υψώνει στο τετράγωνο, κάνει τις πράξεις και καταλήγει στην $y^2 = 2px$`, 6]] },
];

export const ORIENTATION_B_TF: Statement[] = [
  S(at('1.1'), true, T`Δύο μη μηδενικά διανύσματα με παράλληλους φορείς λέγονται παράλληλα ή συγγραμμικά.`, 'Έτσι ορίζονται.'),
  S(at('1.1'), false, T`Δύο διανύσματα με ίσα μέτρα είναι ίσα.`, 'Πρέπει να έχουν και την ίδια κατεύθυνση.'),
  S(at('1.1'), true, T`Αν $${arrow('AB')} = ${arrow(T`\Gamma\Delta`)}$, τότε $${arrow(T`A\Gamma`)} = ${arrow(T`B\Delta`)}$.`, T`Προσθέτουμε και στα δύο το $${arrow(T`B\Gamma`)}$.`),
  S(at('1.1'), false, T`Δύο αντίρροπα διανύσματα σχηματίζουν γωνία $0^\circ$.`, T`Σχηματίζουν $180^\circ$. Γωνία $0^\circ$ έχουν τα ομόρροπα.`),
  S(at('1.1'), true, T`Αν το $M$ είναι το μέσο του $AB$, τότε $${arrow('AM')} = ${arrow('MB')}$.`, 'Έχουν ίδιο μέτρο και ίδια κατεύθυνση.'),
  S(at('1.1'), false, T`Δύο αντίθετα διανύσματα έχουν διαφορετικά μέτρα.`, 'Έχουν ίσα μέτρα και αντίθετη φορά.'),
  S(at('1.2'), true, T`Για τρία σημεία $A, B, \Gamma$ ισχύει $${arrow('AB')} + ${arrow(T`B\Gamma`)} = ${arrow(T`A\Gamma`)}$.`, 'Το τέλος του πρώτου είναι η αρχή του δεύτερου.'),
  S(at('1.2'), false, T`Για κάθε σημείο αναφοράς $O$ ισχύει $${arrow('AB')} = ${arrow('OA')} - ${arrow('OB')}$.`, T`Η διανυσματική ακτίνα του πέρατος μείον της αρχής: $${arrow('OB')} - ${arrow('OA')}$.`),
  S(at('1.2'), true, T`$|${A} + ${B}| \le |${A}| + |${B}|$ για κάθε δύο διανύσματα.`, 'Είναι η τριγωνική ανισότητα.'),
  S(at('1.2'), false, T`Για κάθε δύο διανύσματα ισχύει $|${A} + ${B}| = |${A}| + |${B}|$.`, 'Για μη μηδενικά διανύσματα ισχύει μόνο όταν είναι ομόρροπα.'),
  S(at('1.2'), true, T`$${arrow('AB')} + ${arrow('BA')} = \vec{0}$`, 'Είναι αντίθετα διανύσματα.'),
  S(at('1.3'), true, T`Αν $\lambda < 0$ και $${A} \neq \vec{0}$, τότε το $\lambda${A}$ είναι αντίρροπο του $${A}$.`, 'Έτσι ορίζεται το γινόμενο με αρνητικό αριθμό.'),
  S(at('1.3'), false, T`$|\lambda${A}| = \lambda|${A}|$ για κάθε $\lambda \in \mathbb{R}$.`, T`Είναι $|\lambda| \cdot |${A}|$: το μέτρο δεν είναι ποτέ αρνητικό.`),
  S(at('1.3'), true, T`Αν $\lambda${A} = \vec{0}$, τότε $\lambda = 0$ ή $${A} = \vec{0}$.`, T`$|\lambda| \cdot |${A}| = 0$.`),
  S(at('1.3'), true, T`Αν $${arrow('AB')} = 3${arrow(T`A\Gamma`)}$, τότε τα σημεία $A, B, \Gamma$ είναι συνευθειακά.`, 'Τα δύο διανύσματα είναι παράλληλα και έχουν κοινή αρχή.'),
  S(at('1.3'), false, T`Αν $${B} \neq \vec{0}$ και $${A} \parallel ${B}$, ο αριθμός $\lambda$ με $${A} = \lambda${B}$ είναι πάντα θετικός.`, 'Είναι αρνητικός όταν είναι αντίρροπα.'),
  S(at('1.4'), true, T`Αν $${A} = (x_1, y_1)$ και $${B} = (x_2, y_2)$, τότε $${A} \parallel ${B} \Leftrightarrow x_1y_2 - y_1x_2 = 0$.`, T`Είναι η συνθήκη $\det(${A}, ${B}) = 0$.`),
  S(at('1.4'), false, T`Το διάνυσμα $(0, 5)$ έχει συντελεστή διεύθυνσης $0$.`, T`Είναι παράλληλο στον $y'y$, άρα δεν ορίζεται συντελεστής διεύθυνσης.`),
  S(at('1.4'), true, T`Τα διανύσματα $(2, -3)$ και $(-4, 6)$ είναι παράλληλα.`, T`$(-4, 6) = -2 \cdot (2, -3)$.`),
  S(at('1.4'), false, T`Το μέτρο του διανύσματος $(-3, 4)$ είναι $1$.`, T`$\sqrt{9 + 16} = 5$.`),
  S(at('1.5'), true, T`$${A} \cdot ${B} = ${B} \cdot ${A}$`, 'Το εσωτερικό γινόμενο έχει την αντιμεταθετική ιδιότητα.'),
  S(at('1.5'), false, T`Για μη μηδενικά διανύσματα, αν $${A} \cdot ${B} = ${A} \cdot \vec{\gamma}$, τότε πάντα $${B} = \vec{\gamma}$.`, T`Σημαίνει μόνο ότι $${A} \perp (${B} - \vec{\gamma})$ ή $${B} = \vec{\gamma}$.`),
  S(at('1.5'), true, T`$${A}^2 = |${A}|^2$ για κάθε διάνυσμα.`, T`$${A} \cdot ${A} = |${A}| \cdot |${A}| \cdot \sigma\upsilon\nu 0$.`),
  S(at('1.5'), true, T`Αν τα $${A}, ${B}$ είναι αντίρροπα, τότε $${A} \cdot ${B} = -|${A}| \cdot |${B}|$.`, T`$\sigma\upsilon\nu 180^\circ = -1$.`),
  S(at('1.5'), false, T`Αν η γωνία δύο μη μηδενικών διανυσμάτων είναι αμβλεία, το εσωτερικό τους γινόμενο είναι θετικό.`, 'Το συνημίτονο αμβλείας γωνίας είναι αρνητικό.'),
  S(at('2.1'), true, T`Δύο ευθείες με συντελεστές διεύθυνσης $\lambda_1, \lambda_2$ είναι κάθετες αν και μόνο αν $\lambda_1\lambda_2 = -1$.`, 'Όπως και τα παράλληλα προς αυτές διανύσματα.'),
  S(at('2.1'), false, T`Κάθε ευθεία του επιπέδου έχει συντελεστή διεύθυνσης.`, T`Οι ευθείες οι κάθετες στον $x'x$ δεν έχουν.`),
  S(at('2.1'), true, T`Μια ευθεία που σχηματίζει με τον $x'x$ γωνία $135^\circ$ έχει συντελεστή διεύθυνσης $-1$.`, T`$\varepsilon\varphi 135^\circ = -1$.`),
  S(at('2.1'), false, T`Η ευθεία με εξίσωση $x = 3$ είναι παράλληλη στον άξονα $x'x$.`, T`Είναι κάθετη στον $x'x$: όλα τα σημεία της έχουν τετμημένη $3$.`),
  S(at('2.1'), true, T`Η ευθεία $y = \lambda x$ διέρχεται από την αρχή των αξόνων για κάθε $\lambda$.`, T`Για $x = 0$ είναι $y = 0$.`),
  S(at('2.2'), true, T`Η ευθεία $Ax + By + \Gamma = 0$ είναι παράλληλη στο διάνυσμα $(B, -A)$.`, 'Έχουν ίδιο συντελεστή διεύθυνσης ή είναι και τα δύο κατακόρυφα.'),
  S(at('2.2'), false, T`Η ευθεία $2x - y + 4 = 0$ είναι παράλληλη στο διάνυσμα $(2, -1)$.`, T`Είναι κάθετη σε αυτό· παράλληλη είναι στο $(-1, -2)$, δηλαδή και στο $(1, 2)$.`),
  S(at('2.2'), false, T`Η εξίσωση $(\lambda - 1)x + (\lambda - 1)y + 3 = 0$ παριστάνει ευθεία για κάθε $\lambda \in \mathbb{R}$.`, T`Για $\lambda = 1$ μηδενίζονται και οι δύο συντελεστές.`),
  S(at('2.2'), true, T`Αν $\Gamma = 0$, η ευθεία $Ax + By + \Gamma = 0$ διέρχεται από την αρχή των αξόνων.`, T`Το $(0, 0)$ την επαληθεύει.`),
  S(at('2.3'), true, T`Η απόσταση του $M_0(x_0, y_0)$ από την ευθεία $Ax + By + \Gamma = 0$ είναι $\frac{|Ax_0 + By_0 + \Gamma|}{\sqrt{A^2 + B^2}}$.`, 'Είναι ο τύπος του βιβλίου.'),
  S(at('2.3'), false, T`Το εμβαδόν του τριγώνου $AB\Gamma$ είναι ίσο με $|\det(${arrow('AB')}, ${arrow(T`A\Gamma`)})|$.`, 'Είναι το μισό του.'),
  S(at('2.3'), true, T`Η αρχή των αξόνων απέχει από την ευθεία $3x + 4y - 10 = 0$ απόσταση $2$.`, T`$\frac{|-10|}{\sqrt{9 + 16}} = 2$.`),
  S(at('2.3'), true, T`Αν $\det(${arrow('AB')}, ${arrow(T`A\Gamma`)}) = 0$, τότε τα $A, B, \Gamma$ δεν σχηματίζουν τρίγωνο.`, 'Είναι συνευθειακά.'),
  S(at('3.1'), false, T`Η εξίσωση $x^2 + y^2 + 2x + 4y + 9 = 0$ παριστάνει κύκλο.`, T`$A^2 + B^2 - 4\Gamma = 4 + 16 - 36 < 0$.`),
  S(at('3.1'), true, T`Ο κύκλος $(x - 2)^2 + (y + 1)^2 = 9$ έχει κέντρο $K(2, -1)$ και ακτίνα $3$.`, T`Είναι στη μορφή $(x - x_0)^2 + (y - y_0)^2 = \rho^2$.`),
  S(at('3.1'), true, T`Μια ευθεία εφάπτεται σε κύκλο αν και μόνο αν η απόσταση του κέντρου από αυτή είναι ίση με την ακτίνα.`, 'Είναι η συνθήκη επαφής.'),
  S(at('3.1'), false, T`Η εφαπτομένη του κύκλου $x^2 + y^2 = 4$ στο σημείο $(2, 0)$ είναι η $y = 2$.`, T`Είναι η $2x = 4$, δηλαδή $x = 2$.`),
  S(at('3.2'), true, T`Η παραβολή $y^2 = 2px$ έχει άξονα συμμετρίας τον $x'x$.`, T`Αν το $(x, y)$ την επαληθεύει, την επαληθεύει και το $(x, -y)$.`),
  S(at('3.2'), false, T`Η εστία της παραβολής $y^2 = 8x$ είναι το σημείο $(4, 0)$.`, T`$p = 4$, άρα $E\left(\frac{p}{2}, 0\right) = (2, 0)$.`),
  S(at('3.2'), true, T`Κάθε σημείο της παραβολής ισαπέχει από την εστία και τη διευθετούσα.`, 'Είναι ο ορισμός της.'),
  S(at('3.2'), false, T`Η παραβολή $x^2 = 2py$ με $p > 0$ έχει διευθετούσα την $x = -\frac{p}{2}$.`, T`Έχει την $y = -\frac{p}{2}$.`),
  S(at('3.3'), true, T`Στην έλλειψη $\frac{x^2}{\alpha^2} + \frac{y^2}{\beta^2} = 1$ με $\alpha > \beta$ είναι $\beta^2 = \alpha^2 - \gamma^2$.`, T`Έτσι ορίζεται ο $\beta$.`),
  S(at('3.3'), false, T`Η εκκεντρότητα μιας έλλειψης είναι μεγαλύτερη από $1$.`, T`$\varepsilon = \frac{\gamma}{\alpha} < 1$. Μεγαλύτερη από $1$ είναι της υπερβολής.`),
  S(at('3.3'), true, T`Το άθροισμα των αποστάσεων κάθε σημείου της έλλειψης από τις εστίες είναι σταθερό.`, T`Είναι ίσο με $2\alpha$.`),
  S(at('3.3'), false, T`Οι εστίες της έλλειψης $\frac{x^2}{9} + \frac{y^2}{25} = 1$ είναι στον άξονα $x'x$.`, T`Ο μεγάλος άξονας είναι πάνω στον $y'y$, άρα και οι εστίες.`),
  S(at('3.4'), true, T`Οι ασύμπτωτες της υπερβολής $\frac{x^2}{\alpha^2} - \frac{y^2}{\beta^2} = 1$ είναι οι $y = \frac{\beta}{\alpha}x$ και $y = -\frac{\beta}{\alpha}x$.`, 'Είναι οι τύποι του βιβλίου.'),
  S(at('3.4'), false, T`Η υπερβολή $\frac{x^2}{\alpha^2} - \frac{y^2}{\beta^2} = 1$ τέμνει τον άξονα $y'y$ σε δύο σημεία.`, T`Για $x = 0$ θα ήταν $y^2 = -\beta^2$, αδύνατο.`),
  S(at('3.4'), true, T`Μια ισοσκελής υπερβολή έχει εκκεντρότητα $\sqrt{2}$.`, T`$\alpha = \beta$, άρα $\gamma = \alpha\sqrt{2}$.`),
  S(at('3.4'), false, T`Στην υπερβολή ισχύει $\gamma < \alpha$.`, T`$\gamma^2 = \alpha^2 + \beta^2$, άρα $\gamma > \alpha$.`),
  S(at('3.5'), true, T`Τα κοινά σημεία μιας ευθείας και μιας κωνικής τομής βρίσκονται από το σύστημα των εξισώσεών τους.`, 'Οι συντεταγμένες τους επαληθεύουν και τις δύο.'),
  S(at('3.5'), false, T`Μια ευθεία μπορεί να έχει τρία κοινά σημεία με μια έλλειψη.`, 'Το σύστημα καταλήγει σε εξίσωση 2ου βαθμού, άρα έχει το πολύ δύο λύσεις.'),
  S(at('3.5'), true, T`Η εξίσωση $x^2 + 4y^2 = 4$ παριστάνει έλλειψη.`, T`Γράφεται $\frac{x^2}{4} + y^2 = 1$.`),
  S(at('3.5'), false, T`Η εξίσωση $x^2 - y^2 = 0$ παριστάνει υπερβολή.`, T`$(x - y)(x + y) = 0$: είναι δύο ευθείες.`),
];

/* ---------- Θέμα 2 ---------- */

/** Right triangles: two sides and the longest. */
const PYTH = [[3, 4, 5], [4, 3, 5], [6, 8, 10], [5, 12, 13], [12, 5, 13], [8, 15, 17]] as Array<[number, number, number]>;

const rect2: Maker = {
  id: 'orB-2-rectangle', marks: 25, at: [at('1.1'), at('1.2'), at('1.3')],
  make: (r) => {
    const [a, b, d] = r.pick(PYTH);
    const [say, w] = r.pick([[[T`A\Delta`, T`B\Gamma`], 0], [['AB', T`B\Gamma`], 90], [['AB', T`\Gamma\Delta`], 180]] as Array<[[string, string], number]>);
    const [sum, right, wrong] = r.pick([
      [[['AB', T`A\Delta`], '+'], T`A\Gamma`, [T`B\Delta`, T`\Delta B`, T`\Gamma A`]],
      [[['AB', T`A\Delta`], '-'], T`\Delta B`, [T`B\Delta`, T`A\Gamma`, T`\Gamma A`]],
    ] as Array<[[[string, string], string], string, string[]]>);
    return {
      stem: T`Ένα ορθογώνιο $AB\Gamma\Delta$ έχει $(AB) = ${a}$ και $(A\Delta) = ${b}$. Το $M$ είναι το μέσο της $B\Gamma$.`,
      items: [
        num({ at: at('1.1'), marks: 6, ask: T`Να υπολογίσετε το μέτρο του διανύσματος $${arrow(T`B\Delta`)}$.`, v: d, how: T`$\sqrt{${a}^2 + ${b}^2}$, από το Πυθαγόρειο θεώρημα.` }),
        num({ at: at('1.1'), marks: 5, ask: T`Πόσες μοίρες είναι η γωνία των διανυσμάτων $${arrow(say[0])}$ και $${arrow(say[1])}$;`, v: w, how: w === 0 ? 'Είναι ομόρροπα.' : w === 180 ? 'Είναι αντίρροπα.' : 'Οι διαδοχικές πλευρές είναι κάθετες.' }),
        choice(r, { at: at('1.2'), marks: 7, ask: T`Το διάνυσμα $${arrow(sum[0][0])} ${sum[1]} ${arrow(sum[0][1])}$ είναι ίσο με:`, options: [right, ...wrong].map((x) => `$${arrow(x)}$`), how: sum[1] === '+' ? 'Κανόνας του παραλληλογράμμου: η διαγώνιος από το κοινό σημείο.' : T`Από το πέρας του δεύτερου στο πέρας του πρώτου.` }),
        choice(r, { at: at('1.3'), marks: 7, ask: T`Το διάνυσμα $${arrow('AM')}$ είναι ίσο με:`, options: [T`$${arrow('AB')} + \frac{1}{2}${arrow(T`A\Delta`)}$`, T`$\frac{1}{2}${arrow('AB')} + ${arrow(T`A\Delta`)}$`, T`$${arrow('AB')} - \frac{1}{2}${arrow(T`A\Delta`)}$`, T`$\frac{1}{2}${arrow('AB')} + \frac{1}{2}${arrow(T`A\Delta`)}$`], how: T`$${arrow('AM')} = ${arrow('AB')} + ${arrow('BM')}$ και $${arrow('BM')} = \frac{1}{2}${arrow(T`B\Gamma`)} = \frac{1}{2}${arrow(T`A\Delta`)}$.` }),
      ],
    };
  },
};
const combo2: Maker = {
  id: 'orB-2-combination', marks: 25, at: [at('1.2'), at('1.3')],
  make: (r) => {
    const p = r.int(1, 3), q = r.pick([-2, -1, 1, 2]), u = r.pick([1, 2, 3].filter((x) => x !== -p)), v = r.pick([-3, -1, 2].filter((x) => x !== -q)), m = r.pick([2, 3, -1, -2].filter((k) => p + k * u && q + k * v));
    const say = (x: number, y: number) => `${co(x, A)}${coPlus(y, B)}`;
    const opts = [T`Το $B$ είναι ανάμεσα στα $A$ και $\Gamma$.`, T`Το $A$ είναι ανάμεσα στα $B$ και $\Gamma$.`, T`Το $\Gamma$ είναι ανάμεσα στα $A$ και $B$.`, 'Δεν είναι συνευθειακά.'];
    return {
      stem: T`Τα διανύσματα $${A}, ${B}$ δεν είναι συγγραμμικά. Για τα σημεία $A, B, \Gamma$ ισχύει $${arrow('OA')} = ${say(p, q)}$, $${arrow('OB')} = ${say(p + u, q + v)}$ και $${arrow(T`O\Gamma`)} = ${say(p + m * u, q + m * v)}$.`,
      items: [
        list({ at: at('1.2'), marks: 7, ask: T`Το $${arrow('AB')}$ γράφεται $x${A} + y${B}$. Να βρείτε τους αριθμούς $x$ και $y$, με αυτή τη σειρά.`, v: [u, v], how: T`$${arrow('OB')} - ${arrow('OA')}$.` }),
        list({ at: at('1.2'), marks: 7, ask: T`Το $${arrow(T`A\Gamma`)}$ γράφεται $x${A} + y${B}$. Να βρείτε τους αριθμούς $x$ και $y$, με αυτή τη σειρά.`, v: [m * u, m * v], how: T`$${arrow(T`O\Gamma`)} - ${arrow('OA')}$.` }),
        num({ at: at('1.3'), marks: 6, ask: T`Για ποιον αριθμό $\lambda$ ισχύει $${arrow(T`A\Gamma`)} = \lambda${arrow('AB')}$;`, label: 'λ =', v: m }),
        choice(r, { at: at('1.3'), marks: 5, ask: T`Τι ισχύει για τα σημεία $A, B, \Gamma$;`, options: m > 0 ? opts : [opts[1], opts[0], opts[2], opts[3]], how: m > 0 ? T`Τα $${arrow('AB')}, ${arrow(T`A\Gamma`)}$ είναι ομόρροπα και το δεύτερο είναι μεγαλύτερο.` : T`Τα $${arrow('AB')}, ${arrow(T`A\Gamma`)}$ είναι αντίρροπα.` }),
      ],
    };
  },
};
const coords2: Maker = {
  id: 'orB-2-coordinates', marks: 25, at: [at('1.4')],
  make: (r) => {
    const [dx, dy, d] = r.pick(PYTH.slice(0, 5)), sx = r.pick([1, -1]), a = r.int(-3, 3), b = r.int(-3, 3), x2 = a + sx * dx, y2 = b + dy;
    const cx = a + 2 * r.pick([-2, -1, 1, 3]), cy = b - 2 * r.int(1, 3);
    return {
      stem: T`Δίνονται τα σημεία $A${v2(a, b)}$, $B${v2(x2, y2)}$ και $\Gamma${v2(cx, cy)}$.`,
      items: [
        list({ at: at('1.4'), marks: 6, ask: T`Να βρείτε τις συντεταγμένες του $${arrow('AB')}$. ${COORDS}`, v: [x2 - a, y2 - b] }),
        num({ at: at('1.4'), marks: 5, ask: T`Να υπολογίσετε την απόσταση $(AB)$.`, v: d, how: T`$\sqrt{${dx}^2 + ${dy}^2}$.` }),
        list({ at: at('1.4'), marks: 6, ask: T`Να βρείτε το μέσο $M$ του $A\Gamma$. ${COORDS}`, v: [(a + cx) / 2, (b + cy) / 2] }),
        list({ at: at('1.4'), marks: 8, ask: T`Να βρείτε το σημείο $\Delta$ ώστε το $AB\Gamma\Delta$ να είναι παραλληλόγραμμο. ${COORDS}`, v: [a + cx - x2, b + cy - y2], how: T`$${arrow(T`A\Delta`)} = ${arrow(T`B\Gamma`)}$.` }),
      ],
    };
  },
};
const dot2: Maker = {
  id: 'orB-2-dot', marks: 25, at: [at('1.5')],
  make: (r) => {
    const [a1, a2, p] = r.pick(PYTH.slice(0, 3)), [b1, b2, q] = r.pick(PYTH.slice(3)), s = r.pick([1, -1]), x2 = s * b1, y2 = -b2, dot = a1 * x2 + a2 * y2, c = a1 * r.pick([1, 2, -1]);
    const kind = ['Αμβλεία', 'Οξεία', 'Ορθή'];
    return {
      stem: T`Δίνονται τα διανύσματα $${A} = ${v2(a1, a2)}$, $${B} = ${v2(x2, y2)}$ και $\vec{\gamma} = (\kappa, ${c})$ με $\kappa \in \mathbb{R}$.`,
      items: [
        num({ at: at('1.5'), marks: 6, ask: T`Να υπολογίσετε το εσωτερικό γινόμενο $${A} \cdot ${B}$.`, v: dot }),
        num({ at: at('1.5'), marks: 8, ask: T`Αν $\theta$ είναι η γωνία των $${A}$ και $${B}$, να υπολογίσετε το $\sigma\upsilon\nu\theta$.`, v: dot / (p * q), tex: frac(dot, p * q), how: T`$|${A}| = ${p}$ και $|${B}| = ${q}$.` }),
        choice(r, { at: at('1.5'), marks: 4, ask: T`Τι είδους γωνία είναι η $\theta$;`, options: dot < 0 ? kind : dot > 0 ? [kind[1], kind[0], kind[2]] : [kind[2], kind[0], kind[1]], how: T`Το κρίνει το πρόσημο του $\sigma\upsilon\nu\theta$.` }),
        num({ at: at('1.5'), marks: 7, ask: T`Για ποια τιμή του $\kappa$ είναι $${A} \perp \vec{\gamma}$;`, label: 'κ =', v: (-a2 * c) / a1, how: T`$${a1}\kappa${plus(a2 * c)} = 0$.` }),
      ],
    };
  },
};
const norms2: Maker = {
  id: 'orB-2-norms', marks: 25, at: [at('1.5')],
  make: (r) => {
    const a = r.int(1, 4), b = 2 * r.int(1, 3), [w, s] = r.pick([[60, 1], [120, -1]] as Array<[number, number]>), dot = (s * a * b) / 2, sq = 4 * a * a - 4 * dot + b * b;
    return {
      stem: T`Για τα διανύσματα $${A}, ${B}$ ισχύει $|${A}| = ${a}$, $|${B}| = ${b}$ και σχηματίζουν γωνία $${w}^\circ$.`,
      items: [
        num({ at: at('1.5'), marks: 6, ask: T`Να υπολογίσετε το $${A} \cdot ${B}$.`, v: dot, how: T`$\sigma\upsilon\nu ${w}^\circ = ${frac(s, 2)}$.` }),
        num({ at: at('1.5'), marks: 6, ask: T`Να υπολογίσετε το $(${A} + ${B})^2$.`, v: a * a + 2 * dot + b * b, how: T`$${A}^2 + 2${A} \cdot ${B} + ${B}^2$.` }),
        num({ at: at('1.5'), marks: 7, ask: T`Να υπολογίσετε το μέτρο $|2${A} - ${B}|$.`, v: Math.sqrt(sq), tex: root(sq), how: T`$|2${A} - ${B}|^2 = 4${A}^2 - 4${A} \cdot ${B} + ${B}^2 = ${sq}$.` }),
        num({ at: at('1.5'), marks: 6, ask: T`Για ποια τιμή του $\lambda$ είναι $(\lambda${A} + ${B}) \perp ${A}$;`, label: 'λ =', v: -dot / (a * a), tex: frac(-dot, a * a), how: T`$${a * a === 1 ? '' : a * a}\lambda${plus(dot)} = 0$.` }),
      ],
    };
  },
};
const line2: Maker = {
  id: 'orB-2-line', marks: 25, at: [at('2.1')],
  make: (r) => {
    const m = r.pick([-3, -2, 2, 3]), a = r.pick([-2, -1, 1, 2]), b = r.pick([-3, -1, 2, 4]), d = r.pick([1, 2, -2]), k = b - m * a;
    return {
      stem: T`Δίνονται τα σημεία $A${v2(a, b)}$ και $B${v2(a + d, b + m * d)}$.`,
      items: [
        num({ at: at('2.1'), marks: 6, ask: T`Να βρείτε τον συντελεστή διεύθυνσης της ευθείας $AB$.`, label: 'λ =', v: m }),
        formula({ at: at('2.1'), marks: 7, ask: T`Να βρείτε την εξίσωση της ευθείας $AB$.`, label: 'y =', src: `${m}*x${p0(k)}`, tex: `${co(m, 'x')}${plus(k)}` }),
        formula({ at: at('2.1'), marks: 7, ask: T`Να βρείτε την εξίσωση της ευθείας που διέρχεται από το $A$ και είναι κάθετη στην $AB$.`, label: 'y =', src: `-x/(${m})+(${b * m + a})/(${m})`, tex: `${slopeTex(-1, m)}${(b * m + a) / m === 0 ? '' : ` ${(b * m + a) / m > 0 ? '+' : '-'} ${frac(Math.abs(b * m + a), Math.abs(m))}`}`, how: T`Έχει συντελεστή διεύθυνσης $${frac(-1, m)}$.` }),
        num({ at: at('2.1'), marks: 5, ask: T`Σε ποιο σημείο τέμνει η $AB$ τον άξονα $x'x$; Γράψτε την τετμημένη του.`, label: 'x =', v: -k / m, tex: frac(-k, m) }),
      ],
    };
  },
};
const general2: Maker = {
  id: 'orB-2-general', marks: 25, at: [at('2.2')],
  make: (r) => {
    const a = r.int(2, 5), b = r.pick([-7, -4, -3, 1, 3, 6].filter((x) => Math.abs(x) !== a)), c = r.pick([-12, -10, -6, 6, 12]);
    return {
      stem: T`Δίνεται η ευθεία $\varepsilon: ${lineEq(a, b, c)}$.`,
      items: [
        num({ at: at('2.2'), marks: 6, ask: T`Να βρείτε τον συντελεστή διεύθυνσής της.`, label: 'λ =', v: -a / b, tex: frac(-a, b), how: T`$\lambda = -\frac{A}{B}$.` }),
        choice(r, { at: at('2.2'), marks: 6, ask: T`Ποιο διάνυσμα είναι παράλληλο στην $\varepsilon$;`, options: [v2(b, -a), v2(a, b), v2(b, a), v2(a, -b)].map((x) => `$${x}$`), how: T`Το $(B, -A)$.` }),
        choice(r, { at: at('2.2'), marks: 6, ask: T`Ποιο διάνυσμα είναι κάθετο στην $\varepsilon$;`, options: [v2(2 * a, 2 * b), v2(b, -a), v2(-b, -a), v2(-a, b)].map((x) => `$${x}$`), how: T`Κάθε μη μηδενικό πολλαπλάσιο του $(A, B)$.` }),
        num({ at: at('2.2'), marks: 7, ask: T`Σε ποιο σημείο τέμνει η $\varepsilon$ τον άξονα $x'x$; Γράψτε την τετμημένη του.`, label: 'x =', v: -c / a, tex: frac(-c, a), how: T`Για $y = 0$: $${co(a, 'x')}${plus(c)} = 0$.` }),
      ],
    };
  },
};
const distance2: Maker = {
  id: 'orB-2-distance', marks: 25, at: [at('2.3')],
  make: (r) => {
    const [a, b, h] = r.pick(PYTH.slice(0, 2)), x = r.int(-2, 3), y = r.int(-2, 3), d = r.int(1, 4), c = h * d - a * x - b * y, gap = r.int(1, 5);
    const u = r.pick([2, 3, 4]), v = r.pick([-1, 1, 2]), p = r.pick([-2, -1, 1]), q = r.pick([3, 4, 5]);
    return {
      stem: T`Δίνονται η ευθεία $\varepsilon: ${lineEq(a, b, c)}$ και τα σημεία $A${v2(x, y)}$, $B${v2(x + u, y + v)}$ και $\Gamma${v2(x + p, y + q)}$.`,
      items: [
        num({ at: at('2.3'), marks: 8, ask: T`Να υπολογίσετε την απόσταση του $A$ από την $\varepsilon$.`, v: d, how: T`$\frac{|${h * d}|}{${h}}$.` }),
        num({ at: at('2.3'), marks: 9, ask: T`Να υπολογίσετε το εμβαδόν του τριγώνου $AB\Gamma$.`, v: Math.abs(u * q - v * p) / 2, tex: frac(Math.abs(u * q - v * p), 2), how: T`$\frac{1}{2}|\det(${arrow('AB')}, ${arrow(T`A\Gamma`)})|$ με $${arrow('AB')} = ${v2(u, v)}$ και $${arrow(T`A\Gamma`)} = ${v2(p, q)}$.` }),
        num({ at: at('2.3'), marks: 8, ask: T`Πόσο απέχει η $\varepsilon$ από την παράλληλή της $${lineEq(a, b, c + h * gap)}$;`, v: gap, how: T`$\frac{|${c + h * gap}${plus(-c)}|}{${h}}$, δηλαδή η απόσταση ενός σημείου της μιας από την άλλη.` }),
      ],
    };
  },
};
const circle2: Maker = {
  id: 'orB-2-circle', marks: 25, at: [at('3.1')],
  make: (r) => {
    const a = r.pick([-3, -2, -1, 1, 2, 4]), b = r.pick([-4, -2, 1, 3]), R = r.int(2, 6), [p, q] = r.pick(PYTH.slice(0, 2)), dx = r.int(1, 4), dy = r.int(1, 4), k = dx * dx + dy * dy - R * R;
    const o = ['Είναι στο εσωτερικό του κύκλου.', 'Είναι στο εξωτερικό του κύκλου.', 'Είναι σημείο του κύκλου.'];
    return {
      stem: T`Δίνεται ο κύκλος $C: x^2 + y^2${coPlus(-2 * a, 'x')}${coPlus(-2 * b, 'y')}${plus(a * a + b * b - R * R)} = 0$.`,
      items: [
        list({ at: at('3.1'), marks: 7, ask: T`Να βρείτε το κέντρο του. ${COORDS}`, v: [a, b], how: T`$K\left(-\frac{A}{2}, -\frac{B}{2}\right)$.` }),
        num({ at: at('3.1'), marks: 6, ask: 'Να βρείτε την ακτίνα του.', label: 'ρ =', v: R }),
        choice(r, { at: at('3.1'), marks: 5, ask: T`Πού βρίσκεται το σημείο $M${v2(a + dx, b + dy)}$;`, options: k < 0 ? o : k > 0 ? [o[1], o[0], o[2]] : [o[2], o[0], o[1]], how: T`$(KM)^2 = ${dx * dx + dy * dy}$ και $\rho^2 = ${R * R}$.` }),
        formula({ at: at('3.1'), marks: 7, ask: T`Να βρείτε την εφαπτομένη του κύκλου $x^2 + y^2 = 25$ στο σημείο του $(${p}, ${q})$.`, label: 'y =', src: `-${p}*x/${q}+25/${q}`, tex: T`-\frac{${p}}{${q}}x + \frac{25}{${q}}`, how: T`$${p}x + ${q}y = 25$.` }),
      ],
    };
  },
};
const parabola2: Maker = {
  id: 'orB-2-parabola', marks: 25, at: [at('3.2')],
  make: (r) => {
    const k = r.int(1, 4), m = r.int(2, 3);
    return {
      stem: T`Δίνεται η παραβολή $C: y^2 = ${4 * k}x$.`,
      items: [
        num({ at: at('3.2'), marks: 6, ask: T`Ποια είναι η τετμημένη της εστίας της;`, v: k, how: T`$2p = ${4 * k}$, άρα $\frac{p}{2} = ${k}$.` }),
        num({ at: at('3.2'), marks: 6, ask: T`Να συμπληρώσετε την εξίσωση της διευθετούσας της.`, label: 'x =', v: -k }),
        num({ at: at('3.2'), marks: 6, ask: T`Το σημείο $M$ της $C$ έχει τετμημένη $${k * m * m}$ και θετική τεταγμένη. Ποια είναι η τεταγμένη του;`, v: 2 * k * m }),
        formula({ at: at('3.2'), marks: 7, ask: T`Να βρείτε την εφαπτομένη της $C$ στο $M$.`, label: 'y =', src: `x/${m}+${k * m}`, tex: T`\frac{1}{${m}}x + ${k * m}`, how: T`$yy_1 = p(x + x_1)$, δηλαδή $${2 * k * m}y = ${2 * k}(x + ${k * m * m})$.` }),
      ],
    };
  },
};
const ellipse2: Maker = {
  id: 'orB-2-ellipse', marks: 25, at: [at('3.3')],
  make: (r) => {
    const [b, c, a] = r.pick(PYTH);
    return {
      stem: T`Δίνεται η έλλειψη $C: \frac{x^2}{${a * a}} + \frac{y^2}{${b * b}} = 1$ με εστίες $E'$ και $E$.`,
      items: [
        num({ at: at('3.3'), marks: 7, ask: T`Να βρείτε την τετμημένη της εστίας $E$ που είναι στον θετικό ημιάξονα $Ox$.`, v: c, how: T`$\gamma = \sqrt{\alpha^2 - \beta^2} = \sqrt{${a * a} - ${b * b}}$.` }),
        num({ at: at('3.3'), marks: 5, ask: 'Να βρείτε το μήκος του μεγάλου άξονά της.', v: 2 * a }),
        num({ at: at('3.3'), marks: 6, ask: 'Να βρείτε την εκκεντρότητά της.', label: 'ε =', v: c / a, tex: frac(c, a), how: T`$\varepsilon = \frac{\gamma}{\alpha}$.` }),
        num({ at: at('3.3'), marks: 7, ask: T`Ένα σημείο $M$ της $C$ δεν είναι στον άξονα $x'x$. Να υπολογίσετε την περίμετρο του τριγώνου $ME'E$.`, v: 2 * a + 2 * c, how: T`$(ME') + (ME) = 2\alpha$ και $(E'E) = 2\gamma$.` }),
      ],
    };
  },
};
const hyperbola2: Maker = {
  id: 'orB-2-hyperbola', marks: 25, at: [at('3.4')],
  make: (r) => {
    const [a, b, c] = r.pick(PYTH);
    return {
      stem: T`Δίνεται η υπερβολή $C: \frac{x^2}{${a * a}} - \frac{y^2}{${b * b}} = 1$ με εστίες $E'$ και $E$.`,
      items: [
        num({ at: at('3.4'), marks: 7, ask: T`Να βρείτε την τετμημένη της εστίας $E$ που είναι στον θετικό ημιάξονα $Ox$.`, v: c, how: T`$\gamma = \sqrt{\alpha^2 + \beta^2} = \sqrt{${a * a} + ${b * b}}$.` }),
        num({ at: at('3.4'), marks: 6, ask: 'Να βρείτε την εκκεντρότητά της.', label: 'ε =', v: c / a, tex: frac(c, a) }),
        formula({ at: at('3.4'), marks: 6, ask: 'Να βρείτε την ασύμπτωτή της που έχει θετικό συντελεστή διεύθυνσης.', label: 'y =', src: `${b}*x/${a}`, tex: slopeTex(b, a) }),
        num({ at: at('3.4'), marks: 6, ask: T`Για κάθε σημείο $M$ της $C$, πόσο είναι το $|(ME') - (ME)|$;`, v: 2 * a, how: T`$2\alpha$, από τον ορισμό της υπερβολής.` }),
      ],
    };
  },
};
const meet2: Maker = {
  id: 'orB-2-meeting', marks: 25, at: [at('3.5')],
  make: (r) => {
    const [p, q] = r.pick([[3, 4], [1, 3], [2, 3], [1, 2], [2, 5], [1, 4]] as Array<[number, number]>), s = p * p + q * q, k = q - p, far = 2 * q + 2, a = r.int(2, 4), b = a + r.int(1, 2);
    const kinds: Array<[string, string]> = [['έλλειψη', T`${a * a}x^2 + ${b * b}y^2 = ${a * a * b * b}`], ['υπερβολή', T`${a * a}x^2 - ${b * b}y^2 = ${a * a * b * b}`], ['κύκλο', T`${a}x^2 + ${a}y^2 = ${a * b * b}`], ['παραβολή', T`${a}y^2 - ${a * b}x = 0`]];
    const [name, eq] = r.pick(kinds);
    return {
      stem: T`Δίνεται ο κύκλος $C: x^2 + y^2 = ${s}$.`,
      items: [
        list({ at: at('3.5'), marks: 8, ask: T`Να βρείτε τις τετμημένες των κοινών σημείων του $C$ με την ευθεία $y = x${plus(k)}$, από τη μικρότερη στη μεγαλύτερη.`, v: [-q, p], how: T`Αντικατάσταση: $x^2 + (x${plus(k)})^2 = ${s}$, δηλαδή $x^2${coPlus(k, 'x')}${plus(-p * q)} = 0$.` }),
        choice(r, { at: at('3.5'), marks: 5, ask: T`Πόσα κοινά σημεία έχει ο $C$ με την ευθεία $y = x + ${far}$;`, options: ['Κανένα', 'Ένα', 'Δύο', 'Τέσσερα'], how: T`Η εξίσωση $2x^2 + ${2 * far}x${plus(far * far - s)} = 0$ έχει αρνητική διακρίνουσα.` }),
        num({ at: at('3.5'), marks: 7, ask: T`Για ποια θετική τιμή του $\kappa$ η ευθεία $y = x + \kappa$ εφάπτεται στον $C$;`, label: 'κ =', v: Math.sqrt(2 * s), tex: root(2 * s), how: T`Η εξίσωση $2x^2 + 2\kappa x + \kappa^2 - ${s} = 0$ πρέπει να έχει διπλή ρίζα: $\kappa^2 = ${2 * s}$.` }),
        choice(r, { at: at('3.5'), marks: 5, ask: T`Η εξίσωση $${eq}$ παριστάνει:`, options: [name, ...kinds.map((x) => x[0]).filter((x) => x !== name)], how: 'Φέρνουμε την εξίσωση στη γνωστή της μορφή.' }),
      ],
    };
  },
};

/* ---------- Θέμα 3 ---------- */

const triangle3: Maker = {
  id: 'orB-3-triangle', marks: 25, at: [at('2.1'), at('2.3')],
  make: (r) => {
    const m = r.pick([-2, -1, 1, 2]), b1 = r.int(-3, 1), b2 = r.int(-3, 2), s = r.pick([-3, 3, m > 0 ? -1 : 1, 0]), t = r.pick([2, 3, 4]), mx = b1 + 1, my = b2 + m, x = mx + t, y = my + s * t;
    const E = Math.abs(2 * (y - b2) - 2 * m * (x - b1)) / 2, k = y * m + x;
    return {
      stem: T`Ένα τρίγωνο έχει κορυφές $A${v2(x, y)}$, $B${v2(b1, b2)}$ και $\Gamma${v2(b1 + 2, b2 + 2 * m)}$.`,
      items: [
        formula({ at: at('2.1'), marks: 7, ask: T`Να βρείτε την εξίσωση της ευθείας της διαμέσου $AM$.`, label: 'y =', src: `${s}*x${p0(my - s * mx)}`, tex: s === 0 ? `${my}` : `${co(s, 'x')}${plus(my - s * mx)}`, how: T`$M${v2(mx, my)}$.` }),
        formula({ at: at('2.1'), marks: 7, ask: T`Να βρείτε την εξίσωση της ευθείας του ύψους από την κορυφή $A$.`, label: 'y =', src: `-x/(${m})+(${k})/(${m})`, tex: `${slopeTex(-1, m)}${k === 0 ? '' : ` ${k / m > 0 ? '+' : '-'} ${frac(Math.abs(k), Math.abs(m))}`}`, how: T`Η $B\Gamma$ έχει συντελεστή διεύθυνσης $${m}$, άρα το ύψος $${frac(-1, m)}$.` }),
        num({ at: at('2.3'), marks: 6, ask: T`Να υπολογίσετε το εμβαδόν του τριγώνου.`, v: E }),
        num({ at: at('2.3'), marks: 5, ask: T`Να υπολογίσετε το μήκος του ύψους από την κορυφή $A$.`, v: (2 * E) / Math.sqrt(4 + 4 * m * m), tex: T`\frac{${E}}{\sqrt{${1 + m * m}}}`, how: T`$\frac{2E}{(B\Gamma)}$ με $(B\Gamma) = ${root(4 + 4 * m * m)}$.` }),
      ],
    };
  },
};
const family3: Maker = {
  id: 'orB-3-family', marks: 25, at: [at('2.2')],
  make: (r) => {
    const a = r.int(1, 3), b = r.int(1, 4), p = r.pick([-2, 1, 2, 3]), q = r.pick([-3, -1, 1, 4].filter((x) => x + p));
    const c1 = -(p + q), c0 = -(a * p - b * q);
    return {
      stem: T`Δίνεται η εξίσωση $(\lambda + ${a})x + (\lambda - ${b})y${coPlus(c1, T`\lambda`)}${plus(c0)} = 0$ με $\lambda \in \mathbb{R}$. Για κάθε τιμή του $\lambda$ παριστάνει ευθεία $\varepsilon_{\lambda}$.`,
      items: [
        num({ at: at('2.2'), marks: 5, ask: T`Για ποια τιμή του $\lambda$ είναι η $\varepsilon_{\lambda}$ παράλληλη στον άξονα $x'x$ ή ταυτίζεται με αυτόν;`, label: 'λ =', v: -a, how: T`Μηδενίζεται ο συντελεστής του $x$.` }),
        num({ at: at('2.2'), marks: 5, ask: T`Για ποια τιμή του $\lambda$ είναι η $\varepsilon_{\lambda}$ κάθετη στον άξονα $x'x$;`, label: 'λ =', v: b, how: T`Μηδενίζεται ο συντελεστής του $y$.` }),
        list({ at: at('2.2'), marks: 9, ask: T`Όλες οι ευθείες $\varepsilon_{\lambda}$ διέρχονται από το ίδιο σημείο. Να το βρείτε. ${COORDS}`, v: [p, q], how: T`Είναι το κοινό σημείο των δύο προηγούμενων ευθειών, $y = ${q}$ και $x = ${p}$· οι συντεταγμένες του επαληθεύουν την εξίσωση για κάθε $\lambda$.` }),
        num({ at: at('2.2'), marks: 6, ask: T`Για ποια τιμή του $\lambda$ διέρχεται η $\varepsilon_{\lambda}$ από την αρχή των αξόνων;`, label: 'λ =', v: -c0 / c1 + 0, tex: frac(-c0, c1), how: T`$${co(c1, T`\lambda`)}${plus(c0)} = 0$.` }),
      ],
    };
  },
};
const vectors3: Maker = {
  id: 'orB-3-vectors', marks: 25, at: [at('1.4'), at('1.5')],
  make: (r) => {
    const [r1, r2] = r.pick([[1, 2], [1, 3], [2, 3], [-1, 3], [-2, 1], [-1, 4], [2, 5]] as Array<[number, number]>), s = r1 + r2, p = r1 * r2;
    return {
      stem: T`Δίνονται τα διανύσματα $${A} = (x, 1)$ και $${B} = (x${plus(-s)}, ${p})$ με $x \in \mathbb{R}$.`,
      items: [
        list({ at: at('1.5'), marks: 8, ask: T`Για ποιες τιμές του $x$ είναι $${A} \perp ${B}$; Γράψτε τις από τη μικρότερη στη μεγαλύτερη.`, v: [r1, r2], how: T`$x(x${plus(-s)})${plus(p)} = 0$.` }),
        num({ at: at('1.4'), marks: 7, ask: T`Για ποια τιμή του $x$ είναι $${A} \parallel ${B}$;`, label: 'x =', v: -s / (p - 1) + 0, tex: frac(-s, p - 1), how: T`$\det(${A}, ${B}) = ${co(p, 'x')} - (x${plus(-s)}) = 0$.` }),
        num({ at: at('1.4'), marks: 5, ask: T`Για $x = ${r2}$, να υπολογίσετε το μέτρο $|${A}|$.`, v: Math.hypot(r2, 1), tex: root(r2 * r2 + 1) }),
        num({ at: at('1.5'), marks: 5, ask: T`Για $x = ${r2}$, να υπολογίσετε το $|${A} + ${B}|^2$.`, v: r2 * r2 + 1 + r1 * r1 + p * p, how: T`Τα διανύσματα είναι κάθετα, άρα $|${A} + ${B}|^2 = |${A}|^2 + |${B}|^2$.` }),
      ],
    };
  },
};
const diameter3: Maker = {
  id: 'orB-3-diameter', marks: 25, at: [at('3.1')],
  make: (r) => {
    const m = r.pick([-2, -1, 1, 2]), a = r.int(-3, 3), b = r.int(-3, 3), t = r.pick([1, 2]), x2 = a + 2 * t, y2 = b + 2 * m * t, kx = a + t, ky = b + m * t, R2 = t * t * (1 + m * m), k = kx * kx + ky * ky - R2, c = y2 * m + x2;
    const o = ['Είναι στο εσωτερικό του κύκλου.', 'Είναι στο εξωτερικό του κύκλου.', 'Είναι σημείο του κύκλου.'];
    return {
      stem: T`Ένας κύκλος $C$ έχει διάμετρο το τμήμα με άκρα $A${v2(a, b)}$ και $B${v2(x2, y2)}$.`,
      items: [
        list({ at: at('3.1'), marks: 6, ask: T`Να βρείτε το κέντρο του. ${COORDS}`, v: [kx, ky], how: T`Το μέσο του $AB$.` }),
        num({ at: at('3.1'), marks: 6, ask: 'Να βρείτε την ακτίνα του.', label: 'ρ =', v: Math.sqrt(R2), tex: root(R2) }),
        formula({ at: at('3.1'), marks: 8, ask: T`Να βρείτε την εφαπτομένη του $C$ στο $B$.`, label: 'y =', src: `-x/(${m})+(${c})/(${m})`, tex: `${slopeTex(-1, m)}${c === 0 ? '' : ` ${c / m > 0 ? '+' : '-'} ${frac(Math.abs(c), Math.abs(m))}`}`, how: T`Είναι κάθετη στην $AB$, που έχει συντελεστή διεύθυνσης $${m}$.` }),
        choice(r, { at: at('3.1'), marks: 5, ask: T`Πού βρίσκεται η αρχή των αξόνων $O$;`, options: k < 0 ? o : k > 0 ? [o[1], o[0], o[2]] : [o[2], o[0], o[1]], how: T`$(OK)^2 = ${kx * kx + ky * ky}$ και $\rho^2 = ${R2}$.` }),
      ],
    };
  },
};
const circles3: Maker = {
  id: 'orB-3-circles', marks: 25, at: [at('3.1')],
  make: (r) => {
    const [h, R, L] = r.pick(PYTH.slice(0, 5)), b = r.pick([-3, -2, -1, 1, 2, 4]);
    return {
      stem: T`Δίνεται η εξίσωση $x^2 + y^2 - 2\lambda x${coPlus(-2 * b, 'y')} + ${b * b + h * h} = 0$ με $\lambda \in \mathbb{R}$.`,
      items: [
        set({ at: at('3.1'), marks: 8, ask: T`Για ποιες τιμές του $\lambda$ παριστάνει κύκλο;`, v: [[-Infinity, -h, false, false], [h, Infinity, false, false]], how: T`$(x - \lambda)^2 + (y${plus(-b)})^2 = \lambda^2 - ${h * h}$ και πρέπει $\lambda^2 - ${h * h} > 0$.` }),
        num({ at: at('3.1'), marks: 6, ask: T`Για ποια θετική τιμή του $\lambda$ έχει ο κύκλος ακτίνα $${R}$;`, label: 'λ =', v: L, how: T`$\lambda^2 - ${h * h} = ${R * R}$.` }),
        list({ at: at('3.1'), marks: 5, ask: T`Ποιο είναι το κέντρο του κύκλου για αυτή την τιμή; ${COORDS}`, v: [L, b] }),
        num({ at: at('3.1'), marks: 6, ask: T`Τα κέντρα όλων αυτών των κύκλων είναι πάνω σε μια οριζόντια ευθεία. Συμπληρώστε την εξίσωσή της.`, label: 'y =', v: b, how: T`$K(\lambda, ${b})$.` }),
      ],
    };
  },
};
const tangent3: Maker = {
  id: 'orB-3-tangent', marks: 25, at: [at('3.2')],
  make: (r) => {
    const k = r.int(1, 4), m = r.int(2, 4);
    return {
      stem: T`Δίνεται η παραβολή $C: y^2 = ${4 * k}x$ με εστία $E$. Μια εφαπτομένη της $\varepsilon$ έχει συντελεστή διεύθυνσης $\frac{1}{${m}}$.`,
      items: [
        list({ at: at('3.2'), marks: 8, ask: T`Να βρείτε το σημείο επαφής $M$. ${COORDS}`, v: [k * m * m, 2 * k * m], how: T`Ο συντελεστής διεύθυνσης της εφαπτομένης στο $(x_1, y_1)$ είναι $\frac{p}{y_1} = \frac{${2 * k}}{y_1}$.` }),
        formula({ at: at('3.2'), marks: 6, ask: T`Να βρείτε την εξίσωση της $\varepsilon$.`, label: 'y =', src: `x/${m}+${k * m}`, tex: T`\frac{1}{${m}}x + ${k * m}` }),
        num({ at: at('3.2'), marks: 6, ask: T`Σε ποιο σημείο τέμνει η $\varepsilon$ τη διευθετούσα της $C$; Γράψτε την τεταγμένη του.`, label: 'y =', v: k * m - k / m, tex: frac(k * m * m - k, m), how: T`Για $x = -${k}$.` }),
        num({ at: at('3.2'), marks: 5, ask: T`Να υπολογίσετε την απόσταση $(ME)$.`, v: k * m * m + k, how: T`Είναι ίση με την απόσταση του $M$ από τη διευθετούσα: $x_1 + \frac{p}{2}$.` }),
      ],
    };
  },
};
const ellipse3: Maker = {
  id: 'orB-3-ellipse', marks: 25, at: [at('3.3')],
  make: (r) => {
    const [b, c, a] = r.pick(PYTH);
    return {
      stem: T`Μια έλλειψη $C$ έχει εστίες $E'(-${c}, 0)$ και $E(${c}, 0)$ και διέρχεται από το σημείο $B(0, ${b})$.`,
      items: [
        num({ at: at('3.3'), marks: 6, ask: T`Να βρείτε το $\alpha$, δηλαδή το μισό του μεγάλου άξονά της.`, label: 'α =', v: a, how: T`$\alpha^2 = \beta^2 + \gamma^2 = ${b * b} + ${c * c}$.` }),
        num({ at: at('3.3'), marks: 5, ask: 'Να βρείτε την εκκεντρότητά της.', label: 'ε =', v: c / a, tex: frac(c, a) }),
        num({ at: at('3.3'), marks: 7, ask: T`Το σημείο $M$ της $C$ έχει την ίδια τετμημένη με την $E$ και θετική τεταγμένη. Ποια είναι η τεταγμένη του;`, label: 'y =', v: (b * b) / a, tex: frac(b * b, a), how: T`$\frac{y^2}{${b * b}} = 1 - \frac{${c * c}}{${a * a}}$.` }),
        num({ at: at('3.3'), marks: 7, ask: T`Να βρείτε τον συντελεστή διεύθυνσης της εφαπτομένης της $C$ στο $M$.`, label: 'λ =', v: -c / a, tex: frac(-c, a), how: T`Η εφαπτομένη είναι $\frac{xx_1}{${a * a}} + \frac{yy_1}{${b * b}} = 1$ με $x_1 = ${c}$.` }),
      ],
    };
  },
};
const hyperbola3: Maker = {
  id: 'orB-3-hyperbola', marks: 25, at: [at('3.4')],
  make: (r) => {
    const [a, b, c] = r.pick(PYTH);
    return {
      stem: T`Μια υπερβολή $C$ έχει εστίες $E'(-${c}, 0)$ και $E(${c}, 0)$ και ασύμπτωτη την ευθεία $y = ${slopeTex(b, a)}$.`,
      items: [
        num({ at: at('3.4'), marks: 8, ask: T`Να βρείτε το $\alpha$, δηλαδή την απόσταση του κέντρου από μια κορυφή.`, label: 'α =', v: a, how: T`$\frac{\beta}{\alpha} = ${frac(b, a)}$ και $\alpha^2 + \beta^2 = ${c * c}$.` }),
        num({ at: at('3.4'), marks: 5, ask: T`Να βρείτε το $\beta$.`, label: 'β =', v: b }),
        num({ at: at('3.4'), marks: 5, ask: 'Να βρείτε την εκκεντρότητά της.', label: 'ε =', v: c / a, tex: frac(c, a) }),
        num({ at: at('3.4'), marks: 7, ask: T`Το σημείο $M$ της $C$ έχει τετμημένη $${2 * a}$ και θετική τεταγμένη. Ποια είναι η τεταγμένη του;`, label: 'y =', v: b * Math.sqrt(3), tex: T`${b}\sqrt{3}`, how: T`$\frac{y^2}{${b * b}} = 4 - 1 = 3$.` }),
      ],
    };
  },
};

/* ---------- Θέμα 4 ---------- */

const ship4: Maker = {
  id: 'orB-4-ship', marks: 25, at: [at('1.4'), at('2.1'), at('2.3')],
  make: (r) => {
    const [u, v, h] = r.pick(PYTH.slice(0, 2)), x = r.int(-5, 2), y = r.int(-6, 1), t0 = r.int(2, 4), s = r.pick([1, 2, -1, -2]), px = x + u * t0 + s * v, py = y + v * t0 - s * u, t1 = r.pick([1, 5, 6]);
    return {
      stem: T`Σε έναν χάρτη με μονάδα το ένα μίλι, ένα πλοίο βρίσκεται την ώρα $t = 0$ στο σημείο $A${v2(x, y)}$ και κινείται σε ευθεία γραμμή. Κάθε ώρα μετατοπίζεται κατά το διάνυσμα $\vec{\upsilon} = ${v2(u, v)}$. Ένας φάρος είναι στο σημείο $\Phi${v2(px, py)}$.`,
      items: [
        list({ at: at('1.4'), marks: 5, ask: T`Πού βρίσκεται το πλοίο μετά από ${t1} ${t1 === 1 ? 'ώρα' : 'ώρες'}; ${COORDS}`, v: [x + u * t1, y + v * t1], how: T`$${arrow('OA')} + ${t1 === 1 ? '' : t1}\vec{\upsilon}$.` }),
        formula({ at: at('2.1'), marks: 6, ask: 'Να βρείτε την εξίσωση της ευθείας στην οποία κινείται.', label: 'y =', src: `${v}*(x${p0(-x)})/${u}${p0(y)}`, tex: `${frac(v, u)}${x === 0 ? 'x' : `(x${plus(-x)})`}${plus(y)}` }),
        num({ at: at('2.3'), marks: 7, ask: 'Ποια είναι η μικρότερη απόσταση του πλοίου από τον φάρο, σε μίλια;', v: h * Math.abs(s), how: 'Είναι η απόσταση του φάρου από την ευθεία της κίνησης.' }),
        num({ at: at('2.3'), marks: 7, ask: 'Πόσες ώρες μετά την αρχή είναι το πλοίο πιο κοντά στον φάρο;', label: 't =', v: t0, how: T`Τότε το διάνυσμα από το πλοίο στον φάρο είναι κάθετο στο $\vec{\upsilon}$.` }),
      ],
    };
  },
};
const mirror4: Maker = {
  id: 'orB-4-dish', marks: 25, at: [at('3.2')],
  make: (r) => {
    const k = r.pick([5, 10, 15, 20]), m = 2 * r.int(1, 2), d = k * m * m, w = 2 * k * m;
    return {
      stem: T`Η τομή ενός παραβολικού κατόπτρου με ένα επίπεδο που περιέχει τον άξονά του είναι τόξο παραβολής $y^2 = 2px$ με κορυφή το $O(0, 0)$. Στο άνοιγμά του το κάτοπτρο έχει διάμετρο $${2 * w}$ εκατοστά και το βάθος του είναι $${d}$ εκατοστά.`,
      items: [
        num({ at: at('3.2'), marks: 7, ask: T`Να βρείτε την παράμετρο $p$.`, label: 'p =', v: 2 * k, how: T`Το σημείο $(${d}, ${w})$ είναι στην παραβολή: $${w * w} = 2p \cdot ${d}$.` }),
        num({ at: at('3.2'), marks: 6, ask: 'Ο δέκτης μπαίνει στην εστία. Πόσα εκατοστά απέχει από την κορυφή;', v: k, how: T`$\frac{p}{2}$.` }),
        num({ at: at('3.2'), marks: 6, ask: T`Πόσα εκατοστά είναι η διάμετρος του κατόπτρου σε βάθος $${d / 4}$ εκατοστών από την κορυφή;`, v: w, how: T`$y^2 = ${4 * k} \cdot ${d / 4}$, άρα $y = ${w / 2}$.` }),
        num({ at: at('3.2'), marks: 6, ask: T`Σε πόσα εκατοστά από την κορυφή είναι η διάμετρός του $${2 * k}$ εκατοστά;`, v: k / 4, how: T`Για $y = ${k}$ είναι $${k * k} = ${4 * k}x$.` }),
      ],
    };
  },
};
const gallery4: Maker = {
  id: 'orB-4-gallery', marks: 25, at: [at('3.3')],
  make: (r) => {
    const [a, b, c] = r.pick([[5, 3, 4], [5, 4, 3], [10, 6, 8], [10, 8, 6], [15, 9, 12], [25, 15, 20], [20, 12, 16]] as Array<[number, number, number]>), x = (3 * a) / 5;
    return {
      stem: T`Το δάπεδο μιας αίθουσας έχει σχήμα έλλειψης με μήκος $${2 * a}$ μέτρα και πλάτος $${2 * b}$ μέτρα. Όποιος ψιθυρίζει στη μια εστία ακούγεται καθαρά στην άλλη, επειδή ο ήχος ανακλάται στον τοίχο.`,
      items: [
        num({ at: at('3.3'), marks: 7, ask: 'Πόσα μέτρα απέχουν οι δύο εστίες;', v: 2 * c, how: T`$\gamma = \sqrt{${a * a} - ${b * b}} = ${c}$.` }),
        num({ at: at('3.3'), marks: 5, ask: 'Πόσα μέτρα διανύει ο ήχος από τη μια εστία στον τοίχο και από εκεί στην άλλη;', v: 2 * a, how: T`Το άθροισμα των αποστάσεων κάθε σημείου της έλλειψης από τις εστίες είναι $2\alpha$.` }),
        num({ at: at('3.3'), marks: 6, ask: 'Πόσα μέτρα απέχει μια εστία από το κοντινότερο σημείο του τοίχου;', v: a - c, how: T`Είναι η κοντινότερη κορυφή του μεγάλου άξονα: $\alpha - \gamma$.` }),
        num({ at: at('3.3'), marks: 7, ask: T`Πόσα μέτρα είναι το πλάτος της αίθουσας σε απόσταση $${x}$ μέτρων από το κέντρο, κατά μήκος του μεγάλου άξονα;`, v: (8 * b) / 5, how: T`Για $x = ${x}$ είναι $\frac{y^2}{${b * b}} = 1 - \frac{9}{25}$, άρα $y = \frac{4}{5} \cdot ${b}$.` }),
      ],
    };
  },
};
const radar4: Maker = {
  id: 'orB-4-radar', marks: 25, at: [at('2.3'), at('3.1'), at('3.5')],
  make: (r) => {
    const [a, b] = r.pick(PYTH.slice(0, 2)), [d, h, R] = r.pick([[5, 12, 13], [15, 8, 17], [15, 20, 25], [10, 24, 26]] as Array<[number, number, number]>), x = r.int(-4, 4), y = r.pick([-3, -2, 2, 3]), s = r.pick([1, -1]), fx = x + (s * d * a) / 5, fy = y + (s * d * b) / 5, c = -(a * fx + b * fy);
    const eq = (p: number, q: number, k: number) => `$(x${plus(p)})^2 + (y${plus(q)})^2 = ${k}$`.replace('(x)', 'x');
    return {
      stem: T`Ένα ραντάρ βρίσκεται στο σημείο $K${v2(x, y)}$ ενός χάρτη με μονάδα το ένα χιλιόμετρο και πιάνει ό,τι απέχει το πολύ $${R}$ χιλιόμετρα. Ένα αεροπλάνο πετά κατά μήκος της ευθείας $\varepsilon: ${lineEq(a, b, c)}$.`,
      items: [
        choice(r, { at: at('3.1'), marks: 5, ask: 'Ποια είναι η εξίσωση του κύκλου που είναι το όριο του ραντάρ;', options: [eq(-x, -y, R * R), eq(-x, y, R * R), eq(-x, -y, R), eq(-x, y, R)], how: T`$(x - x_0)^2 + (y - y_0)^2 = \rho^2$.` }),
        num({ at: at('2.3'), marks: 7, ask: 'Ποια είναι η μικρότερη απόσταση του αεροπλάνου από το ραντάρ, σε χιλιόμετρα;', v: d, how: T`$d(K, \varepsilon) = \frac{|${a * x + b * y + c}|}{5}$.` }),
        list({ at: at('2.3'), marks: 6, ask: T`Σε ποιο σημείο της $\varepsilon$ είναι τότε; ${COORDS}`, v: [fx, fy], how: T`Στο σημείο που τέμνει την $\varepsilon$ η κάθετη από το $K$.` }),
        num({ at: at('3.5'), marks: 7, ask: 'Πόσα χιλιόμετρα της διαδρομής είναι μέσα στην εμβέλεια του ραντάρ;', v: 2 * h, how: T`Είναι χορδή του κύκλου: $2\sqrt{${R}^2 - ${d}^2}$.` }),
      ],
    };
  },
};
const locus4: Maker = {
  id: 'orB-4-locus', marks: 25, at: [at('1.5'), at('3.1')],
  make: (r) => {
    const a = r.int(2, 5), R = r.int(1, 7), k = R * R - a * a, x = r.int(1, 3), y = r.int(1, 4);
    return {
      stem: T`Δίνονται τα σημεία $A(-${a}, 0)$ και $B(${a}, 0)$. Για κάθε σημείο $M(x, y)$ του επιπέδου θεωρούμε το εσωτερικό γινόμενο $${arrow('MA')} \cdot ${arrow('MB')}$.`,
      items: [
        num({ at: at('1.5'), marks: 6, ask: T`Να το υπολογίσετε όταν το $M$ είναι το σημείο $${v2(x, y)}$.`, v: x * x - a * a + y * y, how: T`$${arrow('MA')} \cdot ${arrow('MB')} = (-${a} - x)(${a} - x) + y^2 = x^2 + y^2 - ${a * a}$.` }),
        num({ at: at('3.1'), marks: 7, ask: T`Τα σημεία $M$ με $${arrow('MA')} \cdot ${arrow('MB')} = ${k}$ είναι ένας κύκλος. Ποια είναι η ακτίνα του;`, label: 'ρ =', v: R, how: T`$x^2 + y^2 = ${a * a}${plus(k)}$.` }),
        set({ at: at('3.1'), marks: 6, ask: T`Για ποιες τιμές του $\kappa$ τα σημεία $M$ με $${arrow('MA')} \cdot ${arrow('MB')} = \kappa$ είναι κύκλος;`, v: [[-a * a, Infinity, false, false]], how: T`$x^2 + y^2 = \kappa + ${a * a}$ με $\kappa + ${a * a} > 0$.` }),
        num({ at: at('3.1'), marks: 6, ask: T`Ποια είναι η μεγαλύτερη απόσταση ενός σημείου του κύκλου του δεύτερου ερωτήματος από το $A$;`, v: a + R, how: T`$(AO) + \rho$.` }),
      ],
    };
  },
};
const signal4: Maker = {
  id: 'orB-4-stations', marks: 25, at: [at('3.4')],
  make: (r) => {
    const [a, b, c] = r.pick([[3, 4, 5], [4, 3, 5], [6, 8, 10], [5, 12, 13], [12, 5, 13], [8, 6, 10]] as Array<[number, number, number]>), d = r.int(2, 9) + c;
    return {
      stem: T`Δύο σταθμοί εκπομπής είναι στα σημεία $E'(-${c}, 0)$ και $E(${c}, 0)$, με μονάδα το ένα χιλιόμετρο. Ένα πλοίο $M$ δέχεται τα σήματά τους με καθυστέρηση και υπολογίζει ότι απέχει από τον $E'$ $${2 * a}$ χιλιόμετρα περισσότερο από ό,τι από τον $E$.`,
      items: [
        num({ at: at('3.4'), marks: 7, ask: T`Το πλοίο είναι πάνω σε μια υπερβολή $\frac{x^2}{\alpha^2} - \frac{y^2}{\beta^2} = 1$. Να βρείτε το $\beta$.`, label: 'β =', v: b, how: T`$2\alpha = ${2 * a}$ και $\beta^2 = \gamma^2 - \alpha^2 = ${c * c} - ${a * a}$.` }),
        num({ at: at('3.4'), marks: 5, ask: T`Σε κάποια στιγμή το πλοίο απέχει ${d} χιλιόμετρα από τον $E$. Πόσα απέχει από τον $E'$;`, v: d + 2 * a }),
        num({ at: at('3.4'), marks: 7, ask: T`Ποια είναι η τεταγμένη του πλοίου όταν είναι ακριβώς βόρεια του $E$, δηλαδή έχει τετμημένη $${c}$ και θετική τεταγμένη;`, label: 'y =', v: (b * b) / a, tex: frac(b * b, a), how: T`$\frac{y^2}{${b * b}} = \frac{${c * c}}{${a * a}} - 1 = \frac{${b * b}}{${a * a}}$.` }),
        formula({ at: at('3.4'), marks: 6, ask: 'Όταν το πλοίο απομακρύνεται πολύ προς τα βορειοανατολικά, σε ποια ευθεία πλησιάζει η πορεία του;', label: 'y =', src: `${b}*x/${a}`, tex: slopeTex(b, a), how: 'Στην ασύμπτωτη της υπερβολής με θετικό συντελεστή διεύθυνσης.' }),
      ],
    };
  },
};

export const ORIENTATION_B: Record<'1' | '2' | '3' | '4', Maker[]> = {
  1: [firstTheme('orB-1', PROOFS, ORIENTATION_B_TF)],
  2: [rect2, combo2, coords2, dot2, norms2, line2, general2, distance2, circle2, parabola2, ellipse2, hyperbola2, meet2],
  3: [triangle3, family3, vectors3, diameter3, circles3, tangent3, ellipse3, hyperbola3],
  4: [ship4, mirror4, gallery4, radar4, locus4, signal4],
};
export const ORIENTATION_B_PROOFS = proofSingles(PROOFS);

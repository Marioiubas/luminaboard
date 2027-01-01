import { loud, tidyProgram, type ProgramLang } from '../../shared/lab/program';

/**
 * The classic algorithms of «Πληροφορική» and the form of each command, ready to be written the
 * moment they are asked for. All of them are run by tests/programs.test.ts.
 */
type Type = 'ΑΚΕΡΑΙΕΣ' | 'ΠΡΑΓΜΑΤΙΚΕΣ' | 'ΧΑΡΑΚΤΗΡΕΣ' | 'ΛΟΓΙΚΕΣ';
export type ProgramForm = 'algorithm' | 'program' | 'python';

export interface Ready {
  name: string;
  /** The free algorithm, without its first and last line. */
  body: string;
  vars: Partial<Record<Type, string>>;
  /** Whole arrays it is given and gives back («Δεδομένα // Α, Ν //»); in ΓΛΩΣΣΑ they are read and written one by one. */
  arrays?: { given: string; gives?: string; more?: string };
  python: string;
  /** Written out whole in ΓΛΩΣΣΑ, where it needs more than the algorithm: with its own subprogram. */
  program?: string;
}

/** In ΓΛΩΣΣΑ an array has a fixed size. */
const SIZE = 5;

export function written(p: Ready, form: ProgramForm): { text: string; code: ProgramLang } {
  if (form === 'python') return { text: tidyProgram(p.python, 'python'), code: 'python' };
  const a = p.arrays;
  if (form === 'algorithm') {
    const given = a ? `Δεδομένα // ${a.given}, Ν${a.more ? `, ${a.more}` : ''} //\n` : '', gives = a?.gives ? `\nΑποτελέσματα // ${a.gives} //` : '';
    return { text: tidyProgram(`Αλγόριθμος ${p.name}\n${given}${p.body}${gives}\nΤέλος ${p.name}`, 'glossa'), code: 'glossa' };
  }
  if (p.program) return { text: tidyProgram(p.program, 'glossa'), code: 'glossa' };
  const reads = a ? `Για i από 1 μέχρι ${SIZE}\nΔιάβασε ${a.given}[i]\nΤέλος_επανάληψης\n${a.more ? `Διάβασε ${a.more}\n` : ''}` : '';
  const gives = a?.gives ? `\nΓια i από 1 μέχρι ${SIZE}\nΓράψε ${a.gives}[i]\nΤέλος_επανάληψης` : '';
  const body = (reads + p.body + gives).replace(/Εμφάνισε/g, 'Γράψε').replace(/(?<![\p{L}_])Ν(?![\p{L}_])/gu, a ? String(SIZE) : 'Ν').split('\n').map(loud).join('\n');
  const vars = (Object.entries(p.vars) as Array<[Type, string]>).map(([t, names]) => `${t}: ${names}`).join('\n');
  return { text: tidyProgram(`ΠΡΟΓΡΑΜΜΑ ${p.name}\nΜΕΤΑΒΛΗΤΕΣ\n${vars}\nΑΡΧΗ\n${body}\nΤΕΛΟΣ_ΠΡΟΓΡΑΜΜΑΤΟΣ`, 'glossa'), code: 'glossa' };
}

const N = '(\\d+|ν|n)', ALL = '(?:ολων )?(?:των )?', ANY = '(?:ακεραιων |φυσικων |πραγματικων |θετικων )?';
const FROM_TO = '(?:αριθμων )?(?:απο )?(?:το |τον )?(\\d+) (?:εωσ|ωσ|μεχρι)(?: και)?(?: το| τον)? (\\d+|ν|n)';
const THE = '(?:το |τον |την? |του |τησ )?';
const amount = (s: string | undefined): number | null => (s && /^\d+$/.test(s) ? Number(s) : null);

const sum = (from: number, to: string | number, step = 1, name = 'Άθροισμα'): Ready => {
  const n = typeof to === 'string', by = step > 1 ? ` με_βήμα ${step}` : '';
  return {
    name, vars: { ΑΚΕΡΑΙΕΣ: n ? 'Ν, i, Σ' : 'i, Σ' },
    body: `${n ? 'Διάβασε Ν\n' : ''}Σ ← 0\nΓια i από ${from} μέχρι ${n ? 'Ν' : to}${by}\nΣ ← Σ + i\nΤέλος_επανάληψης\nΕμφάνισε Σ`,
    python: `${n ? 'n = int(input("Ν: "))\n' : ''}total = 0\nfor i in range(${from}, ${n ? 'n + 1' : Number(to) + 1}${step > 1 ? `, ${step}` : ''}):\n    total = total + i\nprint(total)`,
  };
};
const parity = (s: string) => (/αρτι|ζυγ/.test(s) ? 0 : /περιττ|μον/.test(s) ? 1 : null);
const average = (n: number | null): Ready => ({
  name: 'Μέσος_όρος', vars: { ΑΚΕΡΑΙΕΣ: n ? 'i' : 'i, Ν', ΠΡΑΓΜΑΤΙΚΕΣ: 'x, Σ, ΜΟ' },
  body: `${n ? '' : 'Διάβασε Ν\n'}Σ ← 0\nΓια i από 1 μέχρι ${n ?? 'Ν'}\nΔιάβασε x\nΣ ← Σ + x\nΤέλος_επανάληψης\nΜΟ ← Σ / ${n ?? 'Ν'}\nΕμφάνισε ΜΟ`,
  python: `${n ? '' : 'n = int(input("Ν: "))\n'}total = 0\nfor i in range(${n ?? 'n'}):\n    x = float(input())\n    total = total + x\nprint(total / ${n ?? 'n'})`,
});
const most = (big: boolean, n: number | null): Ready => {
  const m = big ? 'μέγιστος' : 'ελάχιστος', op = big ? '>' : '<';
  return {
    name: big ? 'Μέγιστος' : 'Ελάχιστος', vars: { ΑΚΕΡΑΙΕΣ: n ? 'i' : 'i, Ν', ΠΡΑΓΜΑΤΙΚΕΣ: `x, ${m}` },
    body: `${n ? '' : 'Διάβασε Ν\n'}Διάβασε x\n${m} ← x\nΓια i από 2 μέχρι ${n ?? 'Ν'}\nΔιάβασε x\nΑν x ${op} ${m} τότε\n${m} ← x\nΤέλος_αν\nΤέλος_επανάληψης\nΕμφάνισε ${m}`,
    python: `${n ? '' : 'n = int(input("Ν: "))\n'}${big ? 'largest' : 'smallest'} = float(input())\nfor i in range(${n ? n - 1 : 'n - 1'}):\n    x = float(input())\n    if x ${op} ${big ? 'largest' : 'smallest'}:\n        ${big ? 'largest' : 'smallest'} = x\nprint(${big ? 'largest' : 'smallest'})`,
  };
};
const ofTwo = (big: boolean): Ready => {
  const m = big ? 'μέγιστος' : 'ελάχιστος', op = big ? '>' : '<';
  return {
    name: big ? 'Μέγιστος_δύο' : 'Ελάχιστος_δύο', vars: { ΠΡΑΓΜΑΤΙΚΕΣ: `α, β, ${m}` },
    body: `Διάβασε α, β\nΑν α ${op} β τότε\n${m} ← α\nΑλλιώς\n${m} ← β\nΤέλος_αν\nΕμφάνισε ${m}`,
    python: `a = float(input())\nb = float(input())\nif a ${op} b:\n    m = a\nelse:\n    m = b\nprint(m)`,
  };
};
const ofThree = (big: boolean): Ready => {
  const m = big ? 'μέγιστος' : 'ελάχιστος', op = big ? '>' : '<';
  return {
    name: big ? 'Μέγιστος_τριών' : 'Ελάχιστος_τριών', vars: { ΠΡΑΓΜΑΤΙΚΕΣ: `α, β, γ, ${m}` },
    body: `Διάβασε α, β, γ\n${m} ← α\nΑν β ${op} ${m} τότε\n${m} ← β\nΤέλος_αν\nΑν γ ${op} ${m} τότε\n${m} ← γ\nΤέλος_αν\nΕμφάνισε ${m}`,
    python: `a = float(input())\nb = float(input())\nc = float(input())\nm = a\nif b ${op} m:\n    m = b\nif c ${op} m:\n    m = c\nprint(m)`,
  };
};
const ofArray = (big: boolean): Ready => {
  const m = big ? 'μέγιστος' : 'ελάχιστος', op = big ? '>' : '<';
  return {
    name: big ? 'Μέγιστος_πίνακα' : 'Ελάχιστος_πίνακα', vars: { ΑΚΕΡΑΙΕΣ: `Α[${SIZE}], i, θέση, ${m}` }, arrays: { given: 'Α' },
    body: `${m} ← Α[1]\nθέση ← 1\nΓια i από 2 μέχρι Ν\nΑν Α[i] ${op} ${m} τότε\n${m} ← Α[i]\nθέση ← i\nΤέλος_αν\nΤέλος_επανάληψης\nΕμφάνισε ${m}, θέση`,
    python: `a = [5, 8, 3, 12, 7]\nm = a[0]\nposition = 0\nfor i in range(1, len(a)):\n    if a[i] ${op} m:\n        m = a[i]\n        position = i\nprint(m, position)`,
  };
};
const overArray = (mean: boolean): Ready => ({
  name: mean ? 'Μέσος_όρος_πίνακα' : 'Άθροισμα_πίνακα', vars: { ΑΚΕΡΑΙΕΣ: `Α[${SIZE}], i, Σ`, ...(mean ? { ΠΡΑΓΜΑΤΙΚΕΣ: 'ΜΟ' } : {}) }, arrays: { given: 'Α' },
  body: `Σ ← 0\nΓια i από 1 μέχρι Ν\nΣ ← Σ + Α[i]\nΤέλος_επανάληψης\n${mean ? 'ΜΟ ← Σ / Ν\nΕμφάνισε ΜΟ' : 'Εμφάνισε Σ'}`,
  python: `a = [5, 8, 3, 12, 7]\ntotal = 0\nfor x in a:\n    total = total + x\nprint(${mean ? 'total / len(a)' : 'total'})`,
});
const BUBBLE = (up: boolean): Ready => ({
  name: 'Φυσαλίδα', vars: { ΑΚΕΡΑΙΕΣ: `Α[${SIZE}], i, j, temp` }, arrays: { given: 'Α', gives: 'Α' },
  body: `Για i από 2 μέχρι Ν\nΓια j από Ν μέχρι i με_βήμα -1\nΑν Α[j-1] ${up ? '>' : '<'} Α[j] τότε\ntemp ← Α[j-1]\nΑ[j-1] ← Α[j]\nΑ[j] ← temp\nΤέλος_αν\nΤέλος_επανάληψης\nΤέλος_επανάληψης`,
  python: `a = [5, 8, 3, 12, 7]\nn = len(a)\nfor i in range(1, n):\n    for j in range(n - 1, i - 1, -1):\n        if a[j-1] ${up ? '>' : '<'} a[j]:\n            a[j-1], a[j] = a[j], a[j-1]\nprint(a)`,
});
const SELECTION: Ready = {
  name: 'Επιλογή', vars: { ΑΚΕΡΑΙΕΣ: `Α[${SIZE}], i, j, θέση, temp` }, arrays: { given: 'Α', gives: 'Α' },
  body: 'Για i από 1 μέχρι Ν - 1\nθέση ← i\nΓια j από i + 1 μέχρι Ν\nΑν Α[j] < Α[θέση] τότε\nθέση ← j\nΤέλος_αν\nΤέλος_επανάληψης\ntemp ← Α[i]\nΑ[i] ← Α[θέση]\nΑ[θέση] ← temp\nΤέλος_επανάληψης',
  python: 'a = [5, 8, 3, 12, 7]\nn = len(a)\nfor i in range(n - 1):\n    position = i\n    for j in range(i + 1, n):\n        if a[j] < a[position]:\n            position = j\n    a[i], a[position] = a[position], a[i]\nprint(a)',
};
const SERIAL: Ready = {
  name: 'Σειριακή_αναζήτηση', vars: { ΑΚΕΡΑΙΕΣ: `Α[${SIZE}], i, key, θέση`, ΛΟΓΙΚΕΣ: 'βρέθηκε' }, arrays: { given: 'Α', more: 'key' },
  body: 'βρέθηκε ← ψευδής\nθέση ← 0\ni ← 1\nΌσο βρέθηκε = ψευδής και i <= Ν επανάλαβε\nΑν Α[i] = key τότε\nβρέθηκε ← αληθής\nθέση ← i\nΑλλιώς\ni ← i + 1\nΤέλος_αν\nΤέλος_επανάληψης\nΕμφάνισε βρέθηκε, θέση',
  python: 'a = [5, 8, 3, 12, 7]\nkey = int(input())\nfound = False\nposition = -1\ni = 0\nwhile not found and i < len(a):\n    if a[i] == key:\n        found = True\n        position = i\n    else:\n        i = i + 1\nprint(found, position)',
};
const BINARY: Ready = {
  name: 'Δυαδική_αναζήτηση', vars: { ΑΚΕΡΑΙΕΣ: `Α[${SIZE}], i, key, πρώτο, τελευταίο, μέσο, θέση`, ΛΟΓΙΚΕΣ: 'βρέθηκε' }, arrays: { given: 'Α', more: 'key' },
  body: 'πρώτο ← 1\nτελευταίο ← Ν\nβρέθηκε ← ψευδής\nθέση ← 0\nΌσο πρώτο <= τελευταίο και βρέθηκε = ψευδής επανάλαβε\nμέσο ← (πρώτο + τελευταίο) div 2\nΑν Α[μέσο] = key τότε\nβρέθηκε ← αληθής\nθέση ← μέσο\nΑλλιώς_αν Α[μέσο] < key τότε\nπρώτο ← μέσο + 1\nΑλλιώς\nτελευταίο ← μέσο - 1\nΤέλος_αν\nΤέλος_επανάληψης\nΕμφάνισε βρέθηκε, θέση',
  python: 'a = [3, 5, 7, 8, 12]\nkey = int(input())\nfirst = 0\nlast = len(a) - 1\nfound = False\nwhile first <= last and not found:\n    middle = (first + last) // 2\n    if a[middle] == key:\n        found = True\n    elif a[middle] < key:\n        first = middle + 1\n    else:\n        last = middle - 1\nprint(found)',
};
const MERGE: Ready = (() => {
  const core = 'i ← 1\nj ← 1\nk ← 1\nΌσο i <= Ν και j <= Μ επανάλαβε\nΑν Α[i] < Β[j] τότε\nΓ[k] ← Α[i]\ni ← i + 1\nΑλλιώς\nΓ[k] ← Β[j]\nj ← j + 1\nΤέλος_αν\nk ← k + 1\nΤέλος_επανάληψης\nΌσο i <= Ν επανάλαβε\nΓ[k] ← Α[i]\ni ← i + 1\nk ← k + 1\nΤέλος_επανάληψης\nΌσο j <= Μ επανάλαβε\nΓ[k] ← Β[j]\nj ← j + 1\nk ← k + 1\nΤέλος_επανάληψης';
  return {
    name: 'Συγχώνευση', vars: {}, arrays: { given: 'Α, Β, Μ', gives: 'Γ' }, body: core,
    program: `ΠΡΟΓΡΑΜΜΑ Συγχώνευση\nΜΕΤΑΒΛΗΤΕΣ\nΑΚΕΡΑΙΕΣ: Α[5], Β[5], Γ[10], i, j, k\nΑΡΧΗ\nΓΙΑ i ΑΠΟ 1 ΜΕΧΡΙ 5\nΔΙΑΒΑΣΕ Α[i], Β[i]\nΤΕΛΟΣ_ΕΠΑΝΑΛΗΨΗΣ\n${core.replace(/<= [ΝΜ]/g, '<= 5').split('\n').map(loud).join('\n')}\nΓΙΑ k ΑΠΟ 1 ΜΕΧΡΙ 10\nΓΡΑΨΕ Γ[k]\nΤΕΛΟΣ_ΕΠΑΝΑΛΗΨΗΣ\nΤΕΛΟΣ_ΠΡΟΓΡΑΜΜΑΤΟΣ`,
    python: 'a = [3, 5, 8]\nb = [1, 4, 9, 12]\nc = []\ni = 0\nj = 0\nwhile i < len(a) and j < len(b):\n    if a[i] < b[j]:\n        c.append(a[i])\n        i = i + 1\n    else:\n        c.append(b[j])\n        j = j + 1\nprint(c + a[i:] + b[j:])',
  };
})();
const SWAP: Ready = {
  name: 'Αντιμετάθεση', vars: { ΑΚΕΡΑΙΕΣ: 'α, β, temp' },
  body: 'Διάβασε α, β\ntemp ← α\nα ← β\nβ ← temp\nΕμφάνισε α, β',
  python: 'a = int(input())\nb = int(input())\ntemp = a\na = b\nb = temp\nprint(a, b)',
};
const EVEN: Ready = {
  name: 'Άρτιος_ή_περιττός', vars: { ΑΚΕΡΑΙΕΣ: 'x' },
  body: "Διάβασε x\nΑν x mod 2 = 0 τότε\nΕμφάνισε 'Άρτιος'\nΑλλιώς\nΕμφάνισε 'Περιττός'\nΤέλος_αν",
  python: 'x = int(input())\nif x % 2 == 0:\n    print("Άρτιος")\nelse:\n    print("Περιττός")',
};
const SIGN: Ready = {
  name: 'Πρόσημο', vars: { ΠΡΑΓΜΑΤΙΚΕΣ: 'x' },
  body: "Διάβασε x\nΑν x > 0 τότε\nΕμφάνισε 'Θετικός'\nΑλλιώς_αν x < 0 τότε\nΕμφάνισε 'Αρνητικός'\nΑλλιώς\nΕμφάνισε 'Μηδέν'\nΤέλος_αν",
  python: 'x = float(input())\nif x > 0:\n    print("Θετικός")\nelif x < 0:\n    print("Αρνητικός")\nelse:\n    print("Μηδέν")',
};
const FACTORIAL: Ready = {
  name: 'Παραγοντικό', vars: { ΑΚΕΡΑΙΕΣ: 'Ν, i, γινόμενο' },
  body: 'Διάβασε Ν\nγινόμενο ← 1\nΓια i από 2 μέχρι Ν\nγινόμενο ← γινόμενο * i\nΤέλος_επανάληψης\nΕμφάνισε γινόμενο',
  python: 'n = int(input())\nproduct = 1\nfor i in range(2, n + 1):\n    product = product * i\nprint(product)',
};
const EUCLID: Ready = {
  name: 'Ευκλείδης', vars: { ΑΚΕΡΑΙΕΣ: 'x, y, z' },
  body: 'Διάβασε x, y\nz ← y\nΌσο z <> 0 επανάλαβε\nz ← x mod y\nx ← y\ny ← z\nΤέλος_επανάληψης\nΕμφάνισε x',
  python: 'x = int(input())\ny = int(input())\nwhile y != 0:\n    x, y = y, x % y\nprint(x)',
};
const PRIME: Ready = {
  name: 'Πρώτος_αριθμός', vars: { ΑΚΕΡΑΙΕΣ: 'x, i, διαιρέτες' },
  body: "Διάβασε x\nδιαιρέτες ← 0\nΓια i από 1 μέχρι x\nΑν x mod i = 0 τότε\nδιαιρέτες ← διαιρέτες + 1\nΤέλος_αν\nΤέλος_επανάληψης\nΑν διαιρέτες = 2 τότε\nΕμφάνισε 'Πρώτος'\nΑλλιώς\nΕμφάνισε 'Όχι πρώτος'\nΤέλος_αν",
  python: 'x = int(input())\ndivisors = 0\nfor i in range(1, x + 1):\n    if x % i == 0:\n        divisors = divisors + 1\nif divisors == 2:\n    print("Πρώτος")\nelse:\n    print("Όχι πρώτος")',
};
/** A stack or a queue in an array: one step of it, and in ΓΛΩΣΣΑ a program that calls it. */
const pileStep = (name: string, array: string, more: string, body: string, program: string, python: string): Ready => ({ name, vars: {}, arrays: { given: array, more, gives: `${array}, ${more.replace(/, x$/, '')}` }, body, program, python });
const PUSH = pileStep('Ώθηση', 'Στοίβα', 'top, x',
  "Αν top < Ν τότε\ntop ← top + 1\nΣτοίβα[top] ← x\nΑλλιώς\nΕμφάνισε 'Υπερχείλιση'\nΤέλος_αν",
  `ΠΡΟΓΡΑΜΜΑ Παράδειγμα\nΜΕΤΑΒΛΗΤΕΣ\nΑΚΕΡΑΙΕΣ: Στοίβα[10], top, x\nΑΡΧΗ\ntop ← 0\nΔΙΑΒΑΣΕ x\nΚΑΛΕΣΕ Ώθηση(Στοίβα, top, x)\nΓΡΑΨΕ Στοίβα[top]\nΤΕΛΟΣ_ΠΡΟΓΡΑΜΜΑΤΟΣ\n\nΔΙΑΔΙΚΑΣΙΑ Ώθηση(Στοίβα, top, x)\nΜΕΤΑΒΛΗΤΕΣ\nΑΚΕΡΑΙΕΣ: Στοίβα[10], top, x\nΑΡΧΗ\nΑΝ top < 10 ΤΟΤΕ\ntop ← top + 1\nΣτοίβα[top] ← x\nΑΛΛΙΩΣ\nΓΡΑΨΕ 'Υπερχείλιση'\nΤΕΛΟΣ_ΑΝ\nΤΕΛΟΣ_ΔΙΑΔΙΚΑΣΙΑΣ`,
  'stack = [5, 8]\nx = int(input())\nstack.append(x)\nprint(stack)');
const POP = pileStep('Απώθηση', 'Στοίβα', 'top',
  "Αν top > 0 τότε\nx ← Στοίβα[top]\ntop ← top - 1\nΕμφάνισε x\nΑλλιώς\nΕμφάνισε 'Υποχείλιση'\nΤέλος_αν",
  `ΠΡΟΓΡΑΜΜΑ Παράδειγμα\nΜΕΤΑΒΛΗΤΕΣ\nΑΚΕΡΑΙΕΣ: Στοίβα[10], top, x\nΑΡΧΗ\nΔΙΑΒΑΣΕ Στοίβα[1], Στοίβα[2]\ntop ← 2\nΚΑΛΕΣΕ Απώθηση(Στοίβα, top, x)\nΓΡΑΨΕ x\nΤΕΛΟΣ_ΠΡΟΓΡΑΜΜΑΤΟΣ\n\nΔΙΑΔΙΚΑΣΙΑ Απώθηση(Στοίβα, top, x)\nΜΕΤΑΒΛΗΤΕΣ\nΑΚΕΡΑΙΕΣ: Στοίβα[10], top, x\nΑΡΧΗ\nΑΝ top > 0 ΤΟΤΕ\nx ← Στοίβα[top]\ntop ← top - 1\nΑΛΛΙΩΣ\nΓΡΑΨΕ 'Υποχείλιση'\nΤΕΛΟΣ_ΑΝ\nΤΕΛΟΣ_ΔΙΑΔΙΚΑΣΙΑΣ`,
  'stack = [5, 8]\nif len(stack) > 0:\n    x = stack.pop()\n    print(x)\nelse:\n    print("Υποχείλιση")');
const ENQUEUE = pileStep('Εισαγωγή_σε_ουρά', 'Ουρά', 'front, rear, x',
  "Αν rear < Ν τότε\nΑν front = 0 τότε\nfront ← 1\nΤέλος_αν\nrear ← rear + 1\nΟυρά[rear] ← x\nΑλλιώς\nΕμφάνισε 'Η ουρά είναι γεμάτη'\nΤέλος_αν",
  `ΠΡΟΓΡΑΜΜΑ Παράδειγμα\nΜΕΤΑΒΛΗΤΕΣ\nΑΚΕΡΑΙΕΣ: Ουρά[10], front, rear, x\nΑΡΧΗ\nfront ← 0\nrear ← 0\nΔΙΑΒΑΣΕ x\nΚΑΛΕΣΕ Εισαγωγή(Ουρά, front, rear, x)\nΓΡΑΨΕ Ουρά[front]\nΤΕΛΟΣ_ΠΡΟΓΡΑΜΜΑΤΟΣ\n\nΔΙΑΔΙΚΑΣΙΑ Εισαγωγή(Ουρά, front, rear, x)\nΜΕΤΑΒΛΗΤΕΣ\nΑΚΕΡΑΙΕΣ: Ουρά[10], front, rear, x\nΑΡΧΗ\nΑΝ rear < 10 ΤΟΤΕ\nΑΝ front = 0 ΤΟΤΕ\nfront ← 1\nΤΕΛΟΣ_ΑΝ\nrear ← rear + 1\nΟυρά[rear] ← x\nΑΛΛΙΩΣ\nΓΡΑΨΕ 'Η ουρά είναι γεμάτη'\nΤΕΛΟΣ_ΑΝ\nΤΕΛΟΣ_ΔΙΑΔΙΚΑΣΙΑΣ`,
  'queue = [5, 8]\nx = int(input())\nqueue.append(x)\nprint(queue)');
const DEQUEUE = pileStep('Εξαγωγή_από_ουρά', 'Ουρά', 'front, rear',
  "Αν front > 0 τότε\nx ← Ουρά[front]\nΑν front = rear τότε\nfront ← 0\nrear ← 0\nΑλλιώς\nfront ← front + 1\nΤέλος_αν\nΕμφάνισε x\nΑλλιώς\nΕμφάνισε 'Η ουρά είναι άδεια'\nΤέλος_αν",
  `ΠΡΟΓΡΑΜΜΑ Παράδειγμα\nΜΕΤΑΒΛΗΤΕΣ\nΑΚΕΡΑΙΕΣ: Ουρά[10], front, rear, x\nΑΡΧΗ\nΔΙΑΒΑΣΕ Ουρά[1], Ουρά[2]\nfront ← 1\nrear ← 2\nΚΑΛΕΣΕ Εξαγωγή(Ουρά, front, rear, x)\nΓΡΑΨΕ x\nΤΕΛΟΣ_ΠΡΟΓΡΑΜΜΑΤΟΣ\n\nΔΙΑΔΙΚΑΣΙΑ Εξαγωγή(Ουρά, front, rear, x)\nΜΕΤΑΒΛΗΤΕΣ\nΑΚΕΡΑΙΕΣ: Ουρά[10], front, rear, x\nΑΡΧΗ\nΑΝ front > 0 ΤΟΤΕ\nx ← Ουρά[front]\nΑΝ front = rear ΤΟΤΕ\nfront ← 0\nrear ← 0\nΑΛΛΙΩΣ\nfront ← front + 1\nΤΕΛΟΣ_ΑΝ\nΑΛΛΙΩΣ\nΓΡΑΨΕ 'Η ουρά είναι άδεια'\nΤΕΛΟΣ_ΑΝ\nΤΕΛΟΣ_ΔΙΑΔΙΚΑΣΙΑΣ`,
  'queue = [5, 8]\nif len(queue) > 0:\n    x = queue.pop(0)\n    print(x)\nelse:\n    print("Η ουρά είναι άδεια")');
const TIMES = (k: number | null): Ready => ({
  name: 'Προπαίδεια', vars: { ΑΚΕΡΑΙΕΣ: k ? 'i' : 'α, i' },
  body: `${k ? '' : 'Διάβασε α\n'}Για i από 1 μέχρι 10\nΕμφάνισε ${k ?? 'α'}, '*', i, '=', ${k ?? 'α'} * i\nΤέλος_επανάληψης`,
  python: `${k ? '' : 'a = int(input())\n'}for i in range(1, 11):\n    print(${k ?? 'a'}, "*", i, "=", ${k ?? 'a'} * i)`,
});
const COUNT_TO = (from: number, to: number): Ready => ({
  name: 'Αριθμοί', vars: { ΑΚΕΡΑΙΕΣ: 'i' },
  body: `Για i από ${from} μέχρι ${to}${from > to ? ' με_βήμα -1' : ''}\nΕμφάνισε i\nΤέλος_επανάληψης`,
  python: `for i in range(${from}, ${from > to ? `${to - 1}, -1` : to + 1}):\n    print(i)`,
});

/** What is asked for, after «γράψε τον αλγόριθμο …», folded and with its numbers as digits. */
const READY: Array<[RegExp, (m: RegExpExecArray) => Ready | null]> = [
  [new RegExp(`^${THE}(?:συγχωνευσησ?|συγχωνευει|merge)(?: (?:των |σε εναν )?(?:2 )?(?:ταξινομημεν(?:ων|ουσ) )?πινακ(?:ων|εσ)(?: (?:α|a) και (?:β|b))?)?(?: σε εναν(?: τριτο)?(?: ταξινομημενο)?)?$`), () => MERGE],
  [new RegExp(`^${THE}(?:ταξινομησησ? )?(?:τησ |με )?(?:τη )?(?:ευθειασ ανταλλαγησ|φυσαλιδασ?|bubble sort)( (?:σε |με |κατα )?φθινουσα(?: σειρα)?)?$`), (m) => BUBBLE(!m[1])],
  [new RegExp(`^${THE}(?:ταξινομησησ?|sorting)(?: (?:ενοσ |του )?πινακα)?( (?:σε |με |κατα )?(?:φθινουσα|αυξουσα)(?: σειρα)?)?$`), (m) => BUBBLE(!/φθιν/.test(m[1] ?? ''))],
  [new RegExp(`^${THE}(?:ταξινομησησ? )?(?:τησ |με )?(?:ευθειασ? )?(?:επιλογησ?|selection sort)$`), () => SELECTION],
  [new RegExp(`^${THE}(?:σειριακη|γραμμικη|σειριακησ|γραμμικησ|linear|serial)(?: αναζητησησ?| search)?(?: σε πινακα)?$`), () => SERIAL],
  [new RegExp(`^${THE}(?:αναζητησησ?)(?: σε (?:εναν )?πινακα)?$`), () => SERIAL],
  [new RegExp(`^${THE}(?:δυαδικησ?|binary)(?: αναζητησησ?| search)(?: σε (?:ταξινομημενο )?πινακα)?$`), () => BINARY],
  [new RegExp(`^${THE}(?:αντιμεταθεσησ?|ανταλλαγησ?|αντιμεταθετει|ανταλλασσει)(?: (?:των |τισ )?(?:τιμων |τιμεσ |περιεχομενων )?(?:2 )?(?:των )?(?:μεταβλητων|τιμων|αριθμων|μεταβλητεσ|τιμεσ))?$`), () => SWAP],
  [/^(?:την? |τησ |για την? )?(?:(?:λειτουργιασ? |διαδικασιασ? |πραξησ? )(?:τησ )?)?(?:ωθησησ?|push)(?: (?:ενοσ )?στοιχειου)?(?: (?:σε|στη|στην|τησ) (?:μια )?στοιβασ?)?$/, () => PUSH],
  [/^(?:την? |τησ |για την? )?(?:(?:λειτουργιασ? |διαδικασιασ? |πραξησ? )(?:τησ )?)?(?:απωθησησ?|pop)(?: (?:ενοσ )?στοιχειου)?(?: (?:σε|απο|απο τη|απο την|στη|στην|τησ) (?:μια )?στοιβασ?)?$/, () => POP],
  [/^(?:την? |τησ |για την? )?(?:(?:λειτουργιασ? |διαδικασιασ? |πραξησ? )(?:τησ )?)?εισαγωγησ?(?: (?:ενοσ )?στοιχειου)? (?:σε|στη|στην) (?:μια )?ουρα$/, () => ENQUEUE],
  [/^(?:την? |τησ |για την? )?(?:(?:λειτουργιασ? |διαδικασιασ? |πραξησ? )(?:τησ )?)?εξαγωγησ?(?: (?:ενοσ )?στοιχειου)? (?:σε|απο|απο τη|απο την|στη|στην) (?:μια )?ουρα$/, () => DEQUEUE],
  [new RegExp(`^${THE}(?:μεγιστου?|μεγαλυτερο|μεγαλυτερου|ελαχιστου?|μικροτερου?|μεγιστησ? τιμησ?|ελαχιστησ? τιμησ?|max|min) (?:απο |αναμεσα σε )?(?:εναν? )?(?:των |του |τουσ |ενοσ )?(?:2|3|δυο|τρεισ|τριων)(?: αριθμ(?:ουσ|ων))?$`), (m) => { const big = !/ελαχ|μικρ|min/.test(m[0]); return /3|τρεισ|τριων/.test(m[0]) ? ofThree(big) : ofTwo(big); }],
  [new RegExp(`^${THE}(?:μεγιστου?|μεγαλυτερου?|ελαχιστου?|μικροτερου?|μεγιστησ? τιμησ?|ελαχιστησ? τιμησ?|max|min)(?: στοιχειου?)? (?:απο |σε |στοιχειο )?(?:εναν? |ενοσ |του )?(?:μονοδιαστατου |μονοδιαστατο )?πινακα$`), (m) => ofArray(!/ελαχ|μικρ|min/.test(m[0]))],
  [new RegExp(`^${THE}(?:μεγιστου?|μεγαλυτερου?|ελαχιστου?|μικροτερου?|max|min) (?:απο |των )?${N} (?:αριθμ(?:ουσ|ων)|βαθμ(?:ουσ|ων))$`), (m) => (amount(m[1]) === 1 ? null : most(!/ελαχ|μικρ|min/.test(m[0]), amount(m[1])))],
  [new RegExp(`^${THE}μεσου? ορου? (?:απο |των )?${N} (?:αριθμ(?:ουσ|ων)|βαθμ(?:ουσ|ων))$`), (m) => average(amount(m[1]))],
  [new RegExp(`^${THE}αθροισμα(?:τοσ)? ${ALL}(αρτιων |ζυγων |περιττων |μονων )${FROM_TO}$`), (m) => {
    const odd = parity(m[1]), from = Number(m[2]), to = amount(m[3]);
    return odd === null ? null : sum(from % 2 === odd ? from : from + 1, to ?? 'Ν', 2, odd ? 'Άθροισμα_περιττών' : 'Άθροισμα_άρτιων');
  }],
  [new RegExp(`^${THE}αθροισμα(?:τοσ)? ${ALL}${ANY}${FROM_TO}$`), (m) => { const from = Number(m[1]), to = amount(m[2]); return to !== null && to <= from ? null : sum(from, to ?? 'Ν'); }],
  [new RegExp(`^${THE}αθροισμα(?:τοσ)? των ${N} πρωτων (?:φυσικων |ακεραιων |θετικων )?(?:αριθμων|ακεραιων|φυσικων)$`), (m) => sum(1, amount(m[1]) ?? 'Ν')],
  [new RegExp(`^${THE}(?:αν )?(?:ενασ αριθμοσ |ο αριθμοσ )?(?:ειναι )?(?:αρτιοσ|ζυγοσ|περιττοσ|μονοσ|αρτιου|περιττου) (?:η|ή|ειτε|και) (?:αρτιοσ|ζυγοσ|περιττοσ|μονοσ|αρτιου|περιττου)(?: αριθμοσ| αριθμου)?$`), () => EVEN],
  [/^(?:αν )(?:ενασ αριθμοσ |ο αριθμοσ )?(?:ειναι )?(?:αρτιοσ|ζυγοσ|περιττοσ|μονοσ)$/, () => EVEN],
  [/^(?:αν )(?:ενασ αριθμοσ |ο αριθμοσ )?(?:ειναι )?θετικοσ(?: |,)+(?:η )?αρνητικοσ(?: η μηδεν)?$/, () => SIGN],
  [new RegExp(`^${THE}παραγοντικου?(?: (?:ενοσ αριθμου|του ν|του n))?$`), () => FACTORIAL],
  [new RegExp(`^${THE}(?:ευκλειδη|αλγοριθμο του ευκλειδη|μεγιστου? κοινου? διαιρετη|μκδ)(?: (?:2|των 2) αριθμων)?$`), () => EUCLID],
  [/^(?:αν )(?:ενασ αριθμοσ |ο αριθμοσ )?(?:ειναι )?πρωτοσ$/, () => PRIME],
  [new RegExp(`^(?:την |τησ )?προπαιδειασ?(?: του (\\d+)| ενοσ αριθμου)?$`), (m) => TIMES(amount(m[1]))],
  [/^(?:ολουσ )?(?:τουσ )?(?:ακεραιουσ |φυσικουσ )?(?:αριθμουσ )?(?:απο )(?:το |τον )?(\d+) (?:εωσ|ωσ|μεχρι)(?: και)?(?: το| τον)? (\d+)$/, (m) => (m[1] === m[2] ? null : COUNT_TO(Number(m[1]), Number(m[2])))],
];

/** «Που διαβάζει δέκα αριθμούς σε έναν πίνακα και βρίσκει τον μεγαλύτερο»: the array is read one by one, in every form. */
export function readInArray(rest: string, form: ProgramForm): { text: string; code: ProgramLang } | null {
  const m = /^(?:που |το οποιο |ο οποιοσ )?(?:να |θα )?(?:διαβαζει|διαβασει|δεχεται|παιρνει|ζηταει) (\d+) (?:ακεραιουσ(?: αριθμουσ)?|αριθμουσ|στοιχεια) (?:και (?:να )?(?:τουσ |τα )?(?:βαζει|αποθηκευει|καταχωρει|καταχωριζει) )?(?:σε|στον) (?:εναν? )?(?:μονοδιαστατο )?πινακα(?: [a-zα-ω])? και (?:να |θα |μετα |στο τελοσ )*(.+)$/.exec(rest);
  const n = Number(m?.[1]);
  if (!m || n < 2 || n > 100) return null;
  const FIND = '(?:βρισκει|βρει|υπολογιζει|υπολογισει|εμφανιζει|εμφανισει|τυπωνει|γραφει) ', OF = '(?: τουσ| αριθμο| στοιχειο| απο αυτουσ| του πινακα| των στοιχειων(?: του)?)*';
  const is = (what: string) => new RegExp(`^(?:${FIND})(?:και (?:${FIND}))?(?:τον |το |τη |την )?${what}${OF}$`).test(m[2]);
  const p = is('(?:μεγιστο|μεγαλυτερο|μεγιστη τιμη|μεγαλυτερη τιμη)') ? ofArray(true) : is('(?:ελαχιστο|μικροτερο|ελαχιστη τιμη|μικροτερη τιμη)') ? ofArray(false)
    : is('αθροισμα') ? overArray(false) : is('(?:μεσο ορο|μεση τιμη)') ? overArray(true)
    : /^(?:τουσ |τα |τον )?ταξινομει(?: τουσ| τα| τον)?(?: (?:σε|κατα) (?:αυξουσα|φθινουσα) (?:σειρα|διαταξη))?$/.test(m[2]) ? BUBBLE(!/φθινουσα/.test(m[2])) : null;
  if (!p) return null;
  const size = (s: string) => s.replace(/(?<![\p{L}_])Ν(?![\p{L}_])/gu, String(n)), { given, gives } = p.arrays!;
  return written({
    name: p.name, vars: Object.fromEntries(Object.entries(p.vars).map(([k, v]) => [k, v.replace(`[${SIZE}]`, `[${n}]`)])),
    body: size(`Για i από 1 μέχρι Ν\nΔιάβασε ${given}[i]\nΤέλος_επανάληψης\n${p.body}${gives ? `\nΓια i από 1 μέχρι Ν\nΕμφάνισε ${gives}[i]\nΤέλος_επανάληψης` : ''}`),
    python: p.python.replace('a = [5, 8, 3, 12, 7]', `a = [int(input()) for i in range(${n})]`),
  }, form);
}

/** The ready program for a topic said in Greek (folded, numbers as digits), or null: then it is written for the occasion. */
export function readyProgram(topic: string, form: ProgramForm): { text: string; code: ProgramLang; name: string } | null {
  for (const [re, of] of READY) {
    const m = re.exec(topic), p = m && of(m);
    if (p) return { ...written(p, form), name: p.name.replace(/_/g, ' ') };
  }
  return null;
}
export const everyReady = (): Ready[] => [
  sum(1, 100), sum(2, 'Ν', 2), average(10), average(null), most(true, 10), most(false, null), ofTwo(true), ofTwo(false), ofThree(true), ofThree(false), ofArray(true), ofArray(false), overArray(true), overArray(false),
  BUBBLE(true), BUBBLE(false), SELECTION, SERIAL, BINARY, SWAP, EVEN, SIGN, FACTORIAL, EUCLID, PRIME, TIMES(7), TIMES(null), COUNT_TO(1, 10), COUNT_TO(10, 1), PUSH, POP, ENQUEUE, DEQUEUE, MERGE,
];

/* ---------- The form of each command ---------- */

const IF = 'Αν συνθήκη τότε\nεντολές\nΤέλος_αν', IF_ELSE = 'Αν συνθήκη τότε\nεντολές_1\nΑλλιώς\nεντολές_2\nΤέλος_αν';
const IF_MANY = 'Αν συνθήκη_1 τότε\nεντολές_1\nΑλλιώς_αν συνθήκη_2 τότε\nεντολές_2\nΑλλιώς\nεντολές_ν\nΤέλος_αν';
const SELECT = 'Επίλεξε έκφραση\nΠερίπτωση τιμή_1\nεντολές_1\nΠερίπτωση τιμή_2\nεντολές_2\nΠερίπτωση αλλιώς\nεντολές_αλλιώς\nΤέλος_επιλογών';
const WHILE = 'Όσο συνθήκη επανάλαβε\nεντολές\nΤέλος_επανάληψης', UNTIL = 'Αρχή_επανάληψης\nεντολές\nΜέχρις_ότου συνθήκη', FOR = 'Για μεταβλητή από τιμή_1 μέχρι τιμή_2 με_βήμα β\nεντολές\nΤέλος_επανάληψης';
const PROGRAM = 'ΠΡΟΓΡΑΜΜΑ όνομα\nΣΤΑΘΕΡΕΣ\nόνομα = τιμή\nΜΕΤΑΒΛΗΤΕΣ\nΑΚΕΡΑΙΕΣ: i, πλήθος\nΠΡΑΓΜΑΤΙΚΕΣ: μέσος_όρος\nΧΑΡΑΚΤΗΡΕΣ: όνομα_μαθητή\nΛΟΓΙΚΕΣ: βρέθηκε\nΑΡΧΗ\nεντολές\nΤΕΛΟΣ_ΠΡΟΓΡΑΜΜΑΤΟΣ';
const FUNCTION = 'ΣΥΝΑΡΤΗΣΗ όνομα(παράμετροι): ΤΥΠΟΣ\nΜΕΤΑΒΛΗΤΕΣ\nδηλώσεις\nΑΡΧΗ\nεντολές\nόνομα ← έκφραση\nΤΕΛΟΣ_ΣΥΝΑΡΤΗΣΗΣ', PROCEDURE = 'ΔΙΑΔΙΚΑΣΙΑ όνομα(παράμετροι)\nΜΕΤΑΒΛΗΤΕΣ\nδηλώσεις\nΑΡΧΗ\nεντολές\nΤΕΛΟΣ_ΔΙΑΔΙΚΑΣΙΑΣ';

const PY: Record<string, string> = {
  [IF]: 'if συνθήκη:\n    εντολές', [IF_ELSE]: 'if συνθήκη:\n    εντολές_1\nelse:\n    εντολές_2', [IF_MANY]: 'if συνθήκη_1:\n    εντολές_1\nelif συνθήκη_2:\n    εντολές_2\nelse:\n    εντολές_3',
  [WHILE]: 'while συνθήκη:\n    εντολές', [FOR]: 'for μεταβλητή in range(αρχή, τέλος, βήμα):\n    εντολές', [FUNCTION]: 'def όνομα(παράμετροι):\n    εντολές\n    return τιμή',
};
const HOW = '(?:(?:τη |την )?(?:συνταξη|γενικη μορφη|μορφη|δομη|εντολη|χρηση)(?: συνταξησ)?(?: (?:για |τησ |του |με )?(?:τη |την |το )?(?:εντολησ? |δομησ? |βροχου? )?)?|(?:τη |την )?εντολη |(?:τη )?δομη )';
const FORMS: Array<[RegExp, string]> = [
  [new RegExp(`^${HOW}(?:εκχωρησησ?|αποδοσησ? τιμησ?)$`), 'μεταβλητή ← έκφραση'],
  [new RegExp(`^${HOW}(?:εισοδου|διαβασε|input)$`), 'Διάβασε μεταβλητή_1, μεταβλητή_2'],
  [new RegExp(`^${HOW}(?:εξοδου|εμφανισε|γραψε|print)$`), "Εμφάνισε 'μήνυμα', μεταβλητή"],
  [/^(?:τισ )?(?:3 )?(?:δομεσ|εντολεσ|μορφεσ) (?:τησ )?επαναληψησ$|^(?:τη )?δομη (?:τησ )?επαναληψησ$/, `${WHILE}\n\n${UNTIL}\n\n${FOR}`],
  [/^(?:τισ )?(?:3 )?(?:δομεσ|εντολεσ|μορφεσ) (?:τησ )?επιλογησ$|^(?:τη )?δομη (?:τησ )?επιλογησ$/, `${IF}\n\n${IF_ELSE}\n\n${IF_MANY}`],
  [new RegExp(`^${HOW}(?:απλησ? )(?:επιλογησ?|αν)$`), IF],
  [new RegExp(`^${HOW}(?:αν|if)$`), IF_ELSE],
  [new RegExp(`^${HOW}(?:συνθετησ? επιλογησ?|αν[ .…]*(?:τοτε )?αλλιωσ|if[ .…]*else)$`), IF_ELSE],
  [new RegExp(`^${HOW}(?:πολλαπλησ? επιλογησ?|αν[ .…]*αλλιωσ[ _]αν|if[ .…]*elif)$`), IF_MANY],
  [new RegExp(`^${HOW}(?:επιλεξε)$`), SELECT],
  [new RegExp(`^${HOW}(?:οσο(?:[ .…]*επαναλαβε)?|while)$`), WHILE],
  [new RegExp(`^${HOW}(?:(?:αρχη[ _]επαναληψησ[ .…]*)?μεχρισ[ _]?οτου|repeat[ .…]*until)$`), UNTIL],
  [new RegExp(`^${HOW}(?:για(?:[ .…]*απο[ .…]*μεχρι)?|for)$`), FOR],
  [new RegExp(`^(?:τη )?(?:δομη|μορφη|γενικη μορφη|συνταξη) (?:ενοσ |του )?προγραμματοσ$`), PROGRAM],
  [new RegExp(`^${HOW}(?:μιασ )?(?:συναρτησησ?|function)$`), FUNCTION],
  [new RegExp(`^${HOW}(?:μιασ )?διαδικασιασ?$`), PROCEDURE],
];

/** «Έλεγχο εγκυρότητας για βαθμό από 0 έως 20»: asked again until the value is a right one. */
export function validCheck(what: string): { text: string; code: ProgramLang } | null {
  const m = /^(?:τον |εναν? |την |μια )?(?:ελεγχο (?:τησ )?εγκυροτητασ|εγκυρη εισοδο|ελεγχο (?:τησ )?εισοδου)(?: (?:των )?(?:δεδομενων|εισοδου|τιμων|τιμησ))?(?: (?:για|του|τησ|ενοσ|σε|μιασ)(?: (?:εναν?|μια|τον|την?|το))?(?: (θετικ(?:ου?|ησ?)))? (βαθμου?|ηλικιασ?|αριθμου?|τιμησ?|μηνα|ωρασ?|ποσοστου?|μισθου?))?(?: (?:(?:που ειναι |να ειναι )?(?:απο|αναμεσα σε|μεταξυ)(?: το)? (-?\d+(?:\.\d+)?) (?:εωσ|ωσ|μεχρι|και)(?: και)?(?: το)? (-?\d+(?:\.\d+)?)|(θετικ(?:ο|η|ου|ησ)?)))?$/.exec(what);
  if (!m) return null;
  const said = (m[2] ?? '').replace(/[υσ]$/, ''), name = ({ βαθμο: 'βαθμός', ηλικια: 'ηλικία', μηνα: 'μήνας', ωρα: 'ώρα', ποσοστο: 'ποσοστό', μισθο: 'μισθός' } as Record<string, string>)[said] ?? 'x';
  const range = m[3] !== undefined ? [m[3], m[4]] : m[1] || m[5] ? null : ({ βαθμο: ['0', '20'], μηνα: ['1', '12'], ποσοστο: ['0', '100'] } as Record<string, string[]>)[said] ?? null;
  if (range && Number(range[0]) >= Number(range[1])) return null;
  const right = range ? `${name} >= ${range[0]} και ${name} <= ${range[1]}` : `${name} > 0`;
  return { text: tidyProgram(`Αρχή_επανάληψης\nΕμφάνισε '${range ? `Δώσε τιμή από ${range[0]} έως ${range[1]}:` : 'Δώσε θετική τιμή:'}'\nΔιάβασε ${name}\nΜέχρις_ότου ${right}`, 'glossa'), code: 'glossa' };
}

/** «Τη σύνταξη της Αν», «τις τρεις δομές επανάληψης». `informatics`: words such as «δομή προγράμματος» or «μορφή συνάρτησης» mean this only in that lesson. */
export function commandForm(topic: string, form: ProgramForm, informatics: boolean): { text: string; code: ProgramLang } | null {
  topic = topic.replace(/^(?:τη |την )?(?:δομη|εντολη) (?:τησ )?(?:επαναληψησ|επιλογησ) (?=\S)/, 'τη δομη ');
  for (const [re, text] of FORMS) {
    if (!re.test(topic) || (!informatics && text === FUNCTION)) continue;
    if (form === 'python') return PY[text] ? { text: PY[text], code: 'python' } : text.includes('\n\n') ? { text: text.split('\n\n').map((t) => PY[t]).filter(Boolean).join('\n\n'), code: 'python' } : null;
    return { text: tidyProgram(form === 'program' ? text.split('\n').map(loud).join('\n') : text, 'glossa'), code: 'glossa' };
  }
  return null;
}

import type { SimSpec, Text } from './spec';

/**
 * Ready simulations of the studio. They are also what Lumina is shown when she writes one, so every
 * one must pass the checks in model.ts (tests/sim.test.ts).
 */
const T = (el: string, en: string): Text => ({ el, en });

/** The ready one that was named, of the text without accents: «πτώση με αντίσταση του αέρα». */
const NAMED: Array<[string, RegExp]> = [
  ['drag', /αντισταση (?:του |απο τον )?αερα|οριακη ταχυτητα|αλεξιπτωτ|air resistance|terminal (?:speed|velocity)|parachut|sky ?div/],
  ['cooling', /(?<![α-ω])(?:καφεσ?|ψυξησ?)(?![α-ω])|coffee|(?<![a-z])cooling/],
  ['epidemic', /γριπη|επιδημια|epidemic|(?:a|the) flu(?![a-z])/],
  ['capacitor', /πυκνωτ|capacitor/],
  ['damped', /φθινουσ\S* ταλαντωσ|damped oscillat/],
];
export const exampleNamed = (folded: string): SimSpec | undefined => SIM_EXAMPLES[NAMED.find(([, words]) => words.test(folded))?.[0] ?? ''];

export const SIM_EXAMPLES: Record<string, SimSpec> = {
  damped: {
    title: T('Φθίνουσα ταλάντωση', 'Damped oscillation'),
    params: [
      { id: 'm', name: T('Μάζα m', 'Mass m'), unit: 'kg', value: 1, min: 0.5, max: 4, step: 0.1 },
      { id: 'k', name: T('Σταθερά ελατηρίου k', 'Spring constant k'), unit: 'N/m', value: 20, min: 5, max: 60, step: 1 },
      { id: 'b', name: T('Σταθερά απόσβεσης b', 'Damping constant b'), unit: 'kg/s', value: 0.4, min: 0, max: 4, step: 0.1 },
      { id: 'A0', name: T('Αρχικό πλάτος A₀', 'First amplitude A₀'), unit: 'cm', value: 20, min: 5, max: 30, step: 1 },
    ],
    time: { max: 12 },
    state: [
      { id: 'x', name: 'x', unit: 'm', start: 'A0', rate: 'v' },
      { id: 'v', name: 'υ', unit: 'm/s', start: '0', rate: '-(k*x + b*v)/m' },
      { id: 'W', name: T('Θερμότητα', 'Heat'), unit: 'J', start: '0', rate: 'b*v^2' },
    ],
    outputs: [
      { id: 'xc', name: T('Απομάκρυνση x', 'Displacement x'), unit: 'cm', expr: 'x', digits: 1 },
      { id: 'E', name: T('Ενέργεια ταλάντωσης', 'Energy of the oscillation'), unit: 'J', expr: 'k*x^2/2 + m*v^2/2', digits: 3 },
      { id: 'T0', name: T('Περίοδος χωρίς απόσβεση', 'Period without damping'), unit: 's', expr: '2*pi*sqrt(m/k)', digits: 2 },
      { id: 'env', name: T('Πλάτος τώρα', 'Amplitude now'), unit: 'cm', expr: 'A0*exp(-b*t/(2*m))', digits: 1 },
    ],
    views: [
      {
        kind: 'scene', x: ['-0.5', '0.5'], y: ['-0.12', '0.16'],
        items: [
          { kind: 'line', x1: '-0.5', y1: '-0.055', x2: '0.5', y2: '-0.055' },
          { kind: 'spring', x1: '-0.5', y1: '0', x2: 'x - 0.05', y2: '0' },
          { kind: 'box', x: 'x', y: '0', w: '0.1', h: '0.1', tone: 'indigo', name: 'm' },
          { kind: 'arrow', x: 'x', y: '0.08', dx: '-k*x', dy: '0', tone: 'rose', name: 'F' },
        ],
      },
      { kind: 'time', y: { name: 'x', unit: 'cm' }, curves: [{ name: 'x', expr: 'x' }, { expr: 'env', tone: 'amber', dash: true }, { expr: '-env', tone: 'amber', dash: true }] },
    ],
    checks: [{ name: T('ενέργεια + θερμότητα = αρχική ενέργεια', 'energy + heat = the first energy'), expr: 'E + W', equals: 'k*A0^2/2' }],
    limits: T('Αντίσταση ανάλογη με την ταχύτητα (F = −bυ), χωρίς τριβή με το έδαφος.', 'Resistance in proportion to the speed (F = −bv), no friction with the floor.'),
  },

  drag: {
    title: T('Πτώση με αντίσταση του αέρα', 'Falling with air resistance'),
    params: [
      { id: 'm', name: T('Μάζα m', 'Mass m'), unit: 'kg', value: 80, min: 40, max: 120, step: 5 },
      { id: 'c', name: T('Συντελεστής αντίστασης c', 'Drag factor c'), unit: 'kg/m', value: 0.25, min: 0.1, max: 2, step: 0.05 },
      { id: 'h', name: T('Αρχικό ύψος h', 'First height h'), unit: 'm', value: 1000, min: 500, max: 2000, step: 50 },
    ],
    consts: [{ id: 'g', name: T('Επιτάχυνση της βαρύτητας', 'Acceleration of gravity'), unit: 'm/s^2', value: 9.8 }],
    time: { max: 15 },
    state: [
      { id: 'y', name: 'y', unit: 'm', start: 'h', rate: 'if(y > 0, -v, 0)' },
      { id: 'v', name: 'υ', unit: 'm/s', start: '0', rate: 'g - c*v^2/m' },
    ],
    outputs: [
      { id: 'V', name: T('Ταχύτητα υ', 'Speed v'), unit: 'm/s', expr: 'v', digits: 1 },
      { id: 'vt', name: T('Οριακή ταχύτητα', 'Terminal speed'), unit: 'm/s', expr: 'sqrt(m*g/c)', digits: 1 },
      { id: 'a', name: T('Επιτάχυνση', 'Acceleration'), unit: 'm/s^2', expr: 'g - c*v^2/m', digits: 2 },
      { id: 'Y', name: T('Ύψος', 'Height'), unit: 'm', expr: 'y', digits: 0 },
    ],
    views: [
      { kind: 'time', y: { name: 'υ', unit: 'm/s' }, curves: [{ name: T('με αέρα', 'with air'), expr: 'v' }, { name: T('οριακή', 'terminal'), expr: 'vt', tone: 'amber', dash: true }] },
      { kind: 'time', y: { name: T('Δυνάμεις', 'Forces'), unit: 'N' }, curves: [{ name: T('βάρος', 'weight'), expr: 'm*g', tone: 'green' }, { name: T('αντίσταση', 'drag'), expr: 'c*v^2', tone: 'rose' }] },
    ],
    limits: T('Αντίσταση ανάλογη με το τετράγωνο της ταχύτητας, σταθερή πυκνότητα του αέρα.', 'Resistance in proportion to the square of the speed, the air equally dense everywhere.'),
  },

  cooling: {
    title: T('Ψύξη ενός καφέ', 'A coffee cooling down'),
    params: [
      { id: 'T0', name: T('Αρχική θερμοκρασία', 'First temperature'), unit: '°C', value: 85, min: 50, max: 100, step: 1 },
      { id: 'Ta', name: T('Θερμοκρασία δωματίου', 'Temperature of the room'), unit: '°C', value: 20, min: 0, max: 35, step: 1 },
      { id: 'tau', name: T('Σταθερά χρόνου', 'Time constant'), unit: 'min', value: 25, min: 5, max: 60, step: 1 },
    ],
    time: { max: 90, unit: 'min' },
    state: [{ id: 'th', name: 'θ', unit: '°C', start: 'T0', rate: '-(th - Ta)/tau' }],
    outputs: [
      { id: 'now', name: T('Θερμοκρασία', 'Temperature'), unit: '°C', expr: 'th', digits: 1 },
      { id: 'half', name: T('Χρόνος για το μισό της διαφοράς', 'Time to halve the difference'), unit: 'min', expr: 'tau*ln(2)', digits: 1 },
    ],
    views: [{ kind: 'time', y: { name: 'θ', unit: '°C' }, curves: [{ name: T('καφές', 'coffee'), expr: 'th', tone: 'rose' }, { name: T('δωμάτιο', 'room'), expr: 'Ta', tone: 'sky', dash: true }] }],
    checks: [{ name: T('συμφωνεί με την ακριβή λύση', 'agrees with the exact solution'), expr: 'th', equals: 'Ta + (T0 - Ta)*exp(-t/tau)' }],
    limits: T('Νόμος ψύξης του Νεύτωνα: ο ρυθμός είναι ανάλογος με τη διαφορά θερμοκρασίας.', 'Newton’s law of cooling: the rate is in proportion to the difference in temperature.'),
  },

  epidemic: {
    title: T('Διάδοση μιας γρίπης στο σχολείο', 'A flu spreading in a school'),
    params: [
      { id: 'N', name: T('Μαθητές', 'Students'), value: 400, min: 100, max: 1000, step: 50 },
      { id: 'I0', name: T('Αρχικά άρρωστοι', 'Ill at first'), value: 2, min: 1, max: 20, step: 1 },
      { id: 'beta', name: T('Ρυθμός μετάδοσης', 'Rate of passing it on'), unit: '1/d', value: 0.6, min: 0.1, max: 1.5, step: 0.05 },
      { id: 'days', name: T('Ημέρες ασθένειας', 'Days of illness'), unit: 'd', value: 4, min: 2, max: 10, step: 1 },
    ],
    time: { max: 60, unit: 'd' },
    state: [
      { id: 'S', name: 'S', start: 'N - I0', rate: '-beta*S*I/N' },
      { id: 'I', name: 'I', start: 'I0', rate: 'beta*S*I/N - I/days' },
      { id: 'R', name: 'R', start: '0', rate: 'I/days' },
    ],
    outputs: [
      { id: 'ill', name: T('Άρρωστοι τώρα', 'Ill now'), expr: 'I', digits: 0 },
      { id: 'had', name: T('Πόσοι έχουν νοσήσει', 'Have been ill'), expr: 'I + R', digits: 0 },
      { id: 'R0', name: 'R₀', expr: 'beta*days', digits: 2 },
    ],
    views: [{ kind: 'time', y: { name: T('Μαθητές', 'Students') }, curves: [{ name: T('υγιείς', 'healthy'), expr: 'S', tone: 'sky' }, { name: T('άρρωστοι', 'ill'), expr: 'I', tone: 'rose' }, { name: T('ανάρρωσαν', 'recovered'), expr: 'R', tone: 'green' }] }],
    checks: [{ name: T('το σύνολο των μαθητών μένει ίδιο', 'the number of students stays the same'), expr: 'S + I + R', equals: 'N' }],
    limits: T('Όλοι συναντιούνται το ίδιο συχνά και κανείς δεν αρρωσταίνει δεύτερη φορά.', 'Everyone meets everyone equally often and nobody falls ill twice.'),
  },

  capacitor: {
    title: T('Φόρτιση πυκνωτή', 'Charging a capacitor'),
    params: [
      { id: 'E', name: T('Τάση της πηγής', 'Source voltage'), unit: 'V', value: 9, min: 1, max: 24, step: 0.5 },
      { id: 'R', name: T('Αντίσταση R', 'Resistance R'), unit: 'kΩ', value: 10, min: 1, max: 50, step: 1 },
      { id: 'C', name: T('Χωρητικότητα C', 'Capacitance C'), unit: 'μF', value: 100, min: 10, max: 500, step: 10 },
    ],
    time: { max: 10 },
    state: [{ id: 'q', name: 'q', unit: 'C', start: '0', rate: '(E - q/C)/R' }],
    outputs: [
      { id: 'Vc', name: T('Τάση του πυκνωτή', 'Voltage of the capacitor'), unit: 'V', expr: 'q/C', digits: 2 },
      { id: 'i', name: T('Ρεύμα', 'Current'), unit: 'mA', expr: '(E - q/C)/R', digits: 3 },
      { id: 'tau', name: T('Σταθερά χρόνου RC', 'Time constant RC'), unit: 's', expr: 'R*C', digits: 2 },
    ],
    views: [
      { kind: 'time', y: { name: 'V', unit: 'V' }, curves: [{ name: T('πυκνωτής', 'capacitor'), expr: 'q/C' }, { name: T('πηγή', 'source'), expr: 'E', tone: 'amber', dash: true }] },
      { kind: 'time', y: { name: 'i', unit: 'mA' }, curves: [{ expr: '(E - q/C)/R', tone: 'rose' }] },
    ],
    limits: T('Ιδανικός πυκνωτής και πηγή χωρίς εσωτερική αντίσταση.', 'An ideal capacitor and a source without internal resistance.'),
  },
};

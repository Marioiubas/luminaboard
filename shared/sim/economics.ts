import type { SimSpec, Text } from './spec';

/**
 * The economics experiments, for «Αρχές Οικονομικής Θεωρίας» of the Γ΄ Λυκείου. Quantities have no
 * unit and prices are in euro per item, as the book writes them; the price is on the vertical axis.
 */
const T = (el: string, en: string): Text => ({ el, en });
const P = T('Τιμή P', 'Price P');
const Q = T('Ποσότητα Q', 'Quantity Q');

export const ECONOMICS: Record<string, SimSpec> = {
  ppf: {
    title: T('Παραγωγικές δυνατότητες', 'Production possibilities'),
    about: T('Δύο αγαθά, περιορισμένοι συντελεστές: τι θυσιάζουμε για κάθε μονάδα παραπάνω;', 'Two goods, limited resources: what do we give up for one more unit?'),
    params: [
      { id: 'Xm', name: T('Μέγιστη ποσότητα του Χ', 'Most of X'), value: 100, min: 40, max: 200, step: 5 },
      { id: 'Ym', name: T('Μέγιστη ποσότητα του Ψ', 'Most of Y'), value: 80, min: 40, max: 200, step: 5 },
      { id: 'n', name: T('Καμπυλότητα (1 = ευθεία)', 'Bend (1 = straight line)'), value: 2, min: 1, max: 3, step: 0.1 },
      { id: 'X', name: T('Παραγωγή του Χ', 'Output of X'), value: 50, min: 0, max: 200, step: 1 },
      { id: 'Y', name: T('Παραγωγή του Ψ', 'Output of Y'), value: 40, min: 0, max: 200, step: 1 },
      { id: 'dX', name: T('Επιπλέον μονάδες του Χ', 'More units of X'), value: 10, min: 1, max: 40, step: 1 },
    ],
    outputs: [
      { id: 'x1', name: 'x1', expr: 'min(X, Xm)', quiet: true },
      { id: 'x2', name: 'x2', expr: 'min(x1 + dX, Xm)', quiet: true },
      { id: 'most', name: T('Μέγιστο Ψ γι’ αυτό το Χ', 'Most Y for this X'), expr: 'Ym*max(0, 1 - (x1/Xm)^n)^(1/n)', digits: 1 },
      { id: 'y2', name: 'y2', expr: 'Ym*max(0, 1 - (x2/Xm)^n)^(1/n)', quiet: true },
      { id: 'lost', name: T('Ψ που θυσιάζεται', 'Y given up'), expr: 'most - y2', digits: 1 },
      { id: 'cost', name: T('Κόστος ευκαιρίας του Χ (σε Ψ)', 'Opportunity cost of X (in Y)'), expr: 'if(x2 > x1, lost/max(x2 - x1, 0.000001), 0)', digits: 2 },
      { id: 'spare', name: T('Ψ που λείπει ως την καμπύλη', 'Y missing up to the curve'), expr: 'most - Y', digits: 1 },
    ],
    views: [{
      kind: 'sweep',
      over: { id: 'q', name: T('Αγαθό Χ', 'Good X'), from: '0', to: '210' },
      y: { name: T('Αγαθό Ψ', 'Good Y'), from: '0', to: '210' },
      curves: [{ name: T('ΚΠΔ', 'PPF'), expr: 'if(q < Xm + 1, Ym*max(0, 1 - (q/Xm)^n)^(1/n), 0 - 999)' }],
      points: [
        { name: T('Συνδυασμός', 'Combination'), x: 'X', y: 'Y', tone: 'rose', drop: true },
        { name: 'A', x: 'x1', y: 'most', tone: 'green' },
        { name: 'B', x: 'x2', y: 'y2', tone: 'amber' },
      ],
    }],
    limits: T('Κάτω από την καμπύλη: εφικτός συνδυασμός, με συντελεστές που δεν αξιοποιούνται. Πάνω από αυτήν: ανέφικτος.', 'Below the curve: possible, with idle resources. Above it: not possible.'),
  },

  demand: {
    title: T('Ζήτηση και μετατόπιση', 'Demand and its shift'),
    about: T('Κίνηση πάνω στην καμπύλη ή μετατόπιση ολόκληρης της καμπύλης;', 'A move along the curve or a shift of the whole curve?'),
    params: [
      { id: 'a', name: T('α (ζήτηση για P = 0)', 'α (demand at P = 0)'), value: 100, min: 40, max: 160, step: 5 },
      { id: 'b', name: T('β (κλίση, χωρίς το −)', 'β (slope, without −)'), unit: '1/€', value: 4, min: 1, max: 10, step: 0.5 },
      { id: 'P1', name: T('Αρχική τιμή P₁', 'First price P₁'), unit: '€', value: 10, min: 1, max: 40, step: 0.5 },
      { id: 'P2', name: T('Νέα τιμή P₂', 'New price P₂'), unit: '€', value: 15, min: 1, max: 40, step: 0.5 },
      { id: 's', name: T('Μεταβολή της ζήτησης', 'Change in demand'), unit: '%', value: 0, min: -60, max: 60, step: 5 },
    ],
    outputs: [
      { id: 'Q1', name: 'Q₁', expr: 'max(0, a - b*P1)', digits: 1 },
      { id: 'Q2', name: 'Q₂', expr: 'max(0, a - b*P2)', digits: 1 },
      { id: 'Q3', name: T('Q στην τιμή P₁ μετά τη μετατόπιση', 'Q at P₁ after the shift'), expr: '(1 + s)*Q1', digits: 1 },
      { id: 'S1', name: T('Συνολική δαπάνη στο P₁', 'Total spending at P₁'), unit: '€', expr: 'P1*Q1', digits: 1 },
      { id: 'S2', name: T('Συνολική δαπάνη στο P₂', 'Total spending at P₂'), unit: '€', expr: 'P2*Q2', digits: 1 },
    ],
    views: [{
      kind: 'sweep', upright: true,
      over: { id: 'p', name: P, unit: '€', from: '0', to: '45' },
      y: { name: Q, from: '0', to: '200' },
      curves: [
        { name: 'D', expr: 'max(0, a - b*p)' },
        { name: 'D′', expr: '(1 + s)*max(0, a - b*p)', tone: 'rose', dash: true },
      ],
      points: [
        { name: 'A', x: 'P1', y: 'Q1', tone: 'green', drop: true },
        { name: 'B', x: 'P2', y: 'Q2', tone: 'amber', drop: true },
      ],
    }],
    limits: T('Αλλάζει μόνο η τιμή: κίνηση από το Α στο Β. Αλλάζει το εισόδημα, οι προτιμήσεις ή οι τιμές άλλων αγαθών: μετατόπιση από D σε D′.', 'Only the price changes: a move from A to B. Income, tastes or other prices change: a shift from D to D′.'),
  },

  elasticity: {
    title: T('Ελαστικότητα ζήτησης', 'Elasticity of demand'),
    about: T('Σημείου και τόξου, και τι παθαίνει η συνολική δαπάνη όταν αλλάζει η τιμή.', 'At a point and over an arc, and what happens to total spending when the price changes.'),
    params: [
      { id: 'a', name: T('α (ζήτηση για P = 0)', 'α (demand at P = 0)'), value: 100, min: 60, max: 160, step: 5 },
      { id: 'b', name: T('β (κλίση, χωρίς το −)', 'β (slope, without −)'), unit: '1/€', value: 5, min: 1, max: 5, step: 0.5 },
      { id: 'P1', name: T('Αρχική τιμή P₁', 'First price P₁'), unit: '€', value: 4, min: 0.5, max: 11, step: 0.5 },
      { id: 'P2', name: T('Νέα τιμή P₂', 'New price P₂'), unit: '€', value: 6, min: 0.5, max: 11, step: 0.5 },
    ],
    outputs: [
      { id: 'Q1', name: 'Q₁', expr: 'a - b*P1', digits: 1 },
      { id: 'Q2', name: 'Q₂', expr: 'a - b*P2', digits: 1 },
      { id: 'E1', name: T('E_D στο Α (P₁)', 'E_D at A (P₁)'), expr: '-b*P1/Q1', digits: 2 },
      { id: 'E2', name: T('E_D στο Β (P₂)', 'E_D at B (P₂)'), expr: '-b*P2/Q2', digits: 2 },
      { id: 'Ea', name: T('E_D τόξου ΑΒ', 'E_D of the arc AB'), expr: '-b*(P1 + P2)/(Q1 + Q2)', digits: 2 },
      { id: 'S1', name: T('Συνολική δαπάνη στο Α', 'Total spending at A'), unit: '€', expr: 'P1*Q1', digits: 1 },
      { id: 'S2', name: T('Συνολική δαπάνη στο Β', 'Total spending at B'), unit: '€', expr: 'P2*Q2', digits: 1 },
      { id: 'Pm', name: T('Τιμή με |E_D| = 1', 'Price where |E_D| = 1'), unit: '€', expr: 'a/(2*b)', digits: 2 },
    ],
    views: [
      {
        kind: 'sweep', upright: true,
        over: { id: 'p', name: P, unit: '€', from: '0', to: '32' },
        y: { name: Q, from: '0', to: '165' },
        curves: [{ name: 'D', expr: 'max(0, a - b*p)' }],
        points: [
          { name: 'A', x: 'P1', y: 'Q1', tone: 'green', drop: true },
          { name: 'B', x: 'P2', y: 'Q2', tone: 'amber', drop: true },
          { name: '|E| = 1', x: 'Pm', y: 'a/2', tone: 'violet' },
        ],
      },
      {
        kind: 'sweep', title: T('Συνολική δαπάνη', 'Total spending'),
        over: { id: 'p', name: P, unit: '€', from: '0', to: '32' },
        y: { name: T('ΣΔ', 'TE'), unit: '€', from: '0', to: '1.15*max(a*a/(4*b), S1)' },
        curves: [{ expr: 'p*max(0, a - b*p)', tone: 'rose' }],
        points: [{ name: 'A', x: 'P1', y: 'S1', tone: 'green' }, { name: 'B', x: 'P2', y: 'S2', tone: 'amber' }],
      },
    ],
    checks: [{ name: T('Στο |E_D| = 1 η δαπάνη είναι η μέγιστη', 'Spending is greatest where |E_D| = 1'), expr: 'Pm*(a - b*Pm)', equals: 'a^2/(4*b)' }],
    limits: T('|E_D| > 1: ελαστική ζήτηση, η δαπάνη μειώνεται όταν ανεβαίνει η τιμή. |E_D| < 1: ανελαστική, η δαπάνη αυξάνεται.', '|E_D| > 1: elastic, spending falls as the price rises. |E_D| < 1: inelastic, spending rises.'),
  },

  production: {
    title: T('Συνολικό, μέσο και οριακό προϊόν', 'Total, average and marginal product'),
    about: T('Προσθέτουμε εργασία σε σταθερό εξοπλισμό: πότε αρχίζει η φθίνουσα απόδοση;', 'Adding labour to fixed equipment: when do returns start to fall?'),
    params: [
      { id: 'L', name: T('Εργασία L', 'Labour L'), value: 6, min: 1, max: 14, step: 1 },
      { id: 'g', name: T('Πόσο βοηθά η συνεργασία', 'Gain from working together'), value: 6, min: 3, max: 8, step: 0.5 },
      { id: 'd', name: T('Πόσο στενεύει ο χώρος', 'How crowded it gets'), value: 0.4, min: 0.3, max: 0.6, step: 0.05 },
    ],
    outputs: [
      { id: 'TP', name: T('Συνολικό προϊόν TP', 'Total product TP'), expr: 'max(0, g*L^2 - d*L^3)', digits: 1 },
      { id: 'AP', name: T('Μέσο προϊόν AP', 'Average product AP'), expr: 'TP/L', digits: 2 },
      { id: 'MP', name: T('Οριακό προϊόν MP (κλίση του TP)', 'Marginal product MP (slope of TP)'), expr: '2*g*L - 3*d*L^2', digits: 2 },
      { id: 'La', name: T('L με μέγιστο AP', 'L where AP is greatest'), expr: 'g/(2*d)', digits: 2 },
      { id: 'Lm', name: T('L με μέγιστο MP', 'L where MP is greatest'), expr: 'g/(3*d)', digits: 2 },
      { id: 'Lt', name: T('L με μέγιστο TP', 'L where TP is greatest'), expr: '2*g/(3*d)', digits: 2 },
    ],
    views: [
      {
        kind: 'sweep', over: { id: 'q', name: T('Εργασία L', 'Labour L'), from: '0', to: '15' },
        y: { name: 'TP', from: '0', to: '1.15*4*g^3/(27*d^2)' },
        curves: [{ name: 'TP', expr: 'max(0, g*q^2 - d*q^3)' }],
        points: [{ x: 'L', y: 'TP', tone: 'green', drop: true }],
      },
      {
        kind: 'sweep', over: { id: 'q', name: T('Εργασία L', 'Labour L'), from: '0', to: '15' },
        y: { name: 'AP, MP', from: '0 - 0.4*g^2/(3*d)', to: '1.25*g^2/(3*d)' },
        curves: [{ name: 'AP', expr: 'g*q - d*q^2', tone: 'sky' }, { name: 'MP', expr: '2*g*q - 3*d*q^2', tone: 'rose' }],
        points: [{ name: 'AP = MP', x: 'La', y: 'g^2/(4*d)', tone: 'violet' }],
      },
    ],
    checks: [{ name: T('Στο μέγιστο του AP: MP = AP', 'Where AP is greatest, MP = AP'), expr: '2*g*La - 3*d*La^2', equals: 'g*La - d*La^2' }],
    limits: T('Ομαλή καμπύλη στη θέση του πίνακα του βιβλίου: εκεί το MP βρίσκεται με διαφορές, ΔTP/ΔL.', 'A smooth curve in place of the book’s table, where MP is found from differences, ΔTP/ΔL.'),
  },

  costs: {
    title: T('Κόστος και προσφορά της επιχείρησης', 'Costs and what a firm supplies'),
    about: T('Σταθερό, μεταβλητό, μέσο και οριακό κόστος, και πόσο συμφέρει να παραχθεί σε μια τιμή.', 'Fixed, variable, average and marginal cost, and how much it pays to make at a price.'),
    params: [
      { id: 'FC', name: T('Σταθερό κόστος FC', 'Fixed cost FC'), unit: '€', value: 100, min: 20, max: 300, step: 10 },
      { id: 'c1', name: T('Κόστος της πρώτης μονάδας', 'Cost of the first unit'), unit: '€', value: 30, min: 24, max: 50, step: 1 },
      { id: 'P', name: P, unit: '€', value: 30, min: 0, max: 80, step: 1 },
      { id: 'Q', name: Q, value: 10, min: 1, max: 20, step: 1 },
    ],
    consts: [
      { id: 'c2', name: 'c₂', unit: '€', value: 3 },
      { id: 'c3', name: 'c₃', unit: '€', value: 0.15 },
    ],
    outputs: [
      { id: 'VC', name: T('Μεταβλητό κόστος VC', 'Variable cost VC'), unit: '€', expr: 'c1*Q - c2*Q^2 + c3*Q^3', digits: 1 },
      { id: 'TC', name: T('Συνολικό κόστος TC', 'Total cost TC'), unit: '€', expr: 'FC + VC', digits: 1 },
      { id: 'AVC', name: T('Μέσο μεταβλητό AVC', 'Average variable AVC'), unit: '€', expr: 'VC/Q', digits: 2 },
      { id: 'ATC', name: T('Μέσο συνολικό ATC', 'Average total ATC'), unit: '€', expr: 'TC/Q', digits: 2 },
      { id: 'MC', name: T('Οριακό κόστος MC (κλίση του TC)', 'Marginal cost MC (slope of TC)'), unit: '€', expr: 'c1 - 2*c2*Q + 3*c3*Q^2', digits: 2 },
      { id: 'Qv', name: T('Q με ελάχιστο AVC', 'Q where AVC is least'), expr: 'c2/(2*c3)', digits: 1 },
      { id: 'Pv', name: T('Ελάχιστο AVC', 'Least AVC'), unit: '€', expr: 'c1 - c2^2/(4*c3)', digits: 2 },
      { id: 'Qs', name: T('Ποσότητα που προσφέρει στην τιμή P', 'Quantity it supplies at price P'), expr: 'if(P >= Pv, (2*c2 + sqrt(max(0, 4*c2^2 - 12*c3*(c1 - P))))/(6*c3), 0)', digits: 1 },
      { id: 'win', name: T('Κέρδος στην ποσότητα Q', 'Profit at quantity Q'), unit: '€', expr: 'P*Q - TC', digits: 1 },
    ],
    views: [{
      kind: 'sweep', over: { id: 'q', name: Q, from: '0', to: '21' },
      y: { name: '€', unit: '€', from: '0', to: '100' },
      curves: [
        { name: 'ATC', expr: 'FC/max(q, 0.01) + c1 - c2*q + c3*q^2', tone: 'indigo' },
        { name: 'AVC', expr: 'c1 - c2*q + c3*q^2', tone: 'sky' },
        { name: 'MC', expr: 'c1 - 2*c2*q + 3*c3*q^2', tone: 'rose' },
        { name: 'P', expr: 'P', tone: 'green', dash: true },
      ],
      points: [
        { x: 'Q', y: 'MC', tone: 'rose', drop: true },
        { name: T('προσφορά', 'supply'), x: 'Qs', y: 'P', tone: 'green' },
      ],
    }],
    checks: [{ name: T('Στο ελάχιστο του AVC: MC = AVC', 'Where AVC is least, MC = AVC'), expr: 'c1 - 2*c2*Qv + 3*c3*Qv^2', equals: 'Pv' }],
    limits: T('Βραχυχρόνια η επιχείρηση προσφέρει στο ανερχόμενο τμήμα του MC, από το ελάχιστο του AVC και πάνω.', 'In the short run the firm supplies along the rising MC, from the least AVC upwards.'),
  },

  market: {
    title: T('Αγορά και ισορροπία', 'Market and equilibrium'),
    about: T('Ζήτηση, προσφορά, μετατοπίσεις, έλλειμμα και πλεόνασμα, ανώτατη και κατώτατη τιμή.', 'Demand, supply, shifts, shortage and surplus, a highest or lowest price.'),
    params: [
      { id: 'a', name: T('Ζήτηση: α', 'Demand: α'), value: 120, min: 80, max: 160, step: 5 },
      { id: 'b', name: T('Ζήτηση: β (χωρίς το −)', 'Demand: β (without −)'), unit: '1/€', value: 4, min: 1, max: 6, step: 0.5 },
      { id: 'c', name: T('Προσφορά: γ', 'Supply: γ'), value: 20, min: -20, max: 40, step: 5 },
      { id: 'd', name: T('Προσφορά: δ', 'Supply: δ'), unit: '1/€', value: 6, min: 2, max: 10, step: 0.5 },
      { id: 'sD', name: T('Μεταβολή ζήτησης', 'Change in demand'), unit: '%', value: 0, min: -30, max: 60, step: 5 },
      { id: 'sS', name: T('Μεταβολή προσφοράς', 'Change in supply'), unit: '%', value: 0, min: -30, max: 60, step: 5 },
      { id: 'P', name: T('Τιμή στην αγορά', 'Price in the market'), unit: '€', value: 10, min: 0, max: 40, step: 0.5 },
    ],
    outputs: [
      { id: 'P0', name: T('Αρχική τιμή ισορροπίας', 'First equilibrium price'), unit: '€', expr: '(a - c)/(b + d)', digits: 2 },
      { id: 'Q0', name: T('Αρχική ποσότητα ισορροπίας', 'First equilibrium quantity'), expr: 'a - b*P0', digits: 1 },
      { id: 'Pe', name: T('Νέα τιμή ισορροπίας', 'New equilibrium price'), unit: '€', expr: '((1 + sD)*a - (1 + sS)*c)/((1 + sD)*b + (1 + sS)*d)', digits: 2 },
      { id: 'Qe', name: T('Νέα ποσότητα ισορροπίας', 'New equilibrium quantity'), expr: '(1 + sD)*(a - b*Pe)', digits: 1 },
      { id: 'QD', name: T('Ζητούμενη ποσότητα στην τιμή P', 'Demanded at price P'), expr: '(1 + sD)*max(0, a - b*P)', digits: 1 },
      { id: 'QS', name: T('Προσφερόμενη ποσότητα στην τιμή P', 'Supplied at price P'), expr: '(1 + sS)*max(0, c + d*P)', digits: 1 },
      { id: 'short', name: T('Έλλειμμα', 'Shortage'), expr: 'max(0, QD - QS)', digits: 1 },
      { id: 'extra', name: T('Πλεόνασμα', 'Surplus'), expr: 'max(0, QS - QD)', digits: 1 },
    ],
    views: [{
      kind: 'sweep', upright: true,
      over: { id: 'p', name: P, unit: '€', from: '0', to: '42' },
      y: { name: Q, from: '0', to: '260' },
      curves: [
        { name: 'D', expr: 'max(0, a - b*p)', tone: 'soft', dash: true },
        { name: 'S', expr: 'max(0, c + d*p)', tone: 'soft', dash: true },
        { name: 'D′', expr: '(1 + sD)*max(0, a - b*p)', tone: 'indigo' },
        { name: 'S′', expr: '(1 + sS)*max(0, c + d*p)', tone: 'rose' },
      ],
      points: [
        { name: 'E', x: 'Pe', y: 'Qe', tone: 'green', drop: true },
        { x: 'P', y: 'QD', tone: 'indigo' },
        { x: 'P', y: 'QS', tone: 'rose' },
      ],
    }],
    checks: [{ name: T('Στην ισορροπία Q_D = Q_S', 'At equilibrium Q_D = Q_S'), expr: 'Qe', equals: '(1 + sS)*(c + d*Pe)' }],
    limits: T('Τιμή κάτω από την ισορροπία (ανώτατη τιμή): έλλειμμα. Πάνω από αυτήν (κατώτατη τιμή): πλεόνασμα.', 'A price below equilibrium (a price ceiling) leaves a shortage; above it (a price floor), a surplus.'),
  },

  gdp: {
    title: T('Ονομαστικό και πραγματικό ΑΕΠ', 'Nominal and real GDP'),
    about: T('Μεγάλωσε η παραγωγή ή μόνο οι τιμές; Μια οικονομία με δύο αγαθά και δύο έτη.', 'Did output grow, or only prices? An economy with two goods and two years.'),
    params: [
      { id: 'Qa1', name: T('Αγαθό Α: ποσότητα, έτος βάσης', 'Good A: quantity, base year'), value: 100, min: 10, max: 300, step: 10 },
      { id: 'Qa2', name: T('Αγαθό Α: ποσότητα, τρέχον έτος', 'Good A: quantity, current year'), value: 110, min: 10, max: 300, step: 10 },
      { id: 'Pa1', name: T('Αγαθό Α: τιμή, έτος βάσης', 'Good A: price, base year'), unit: '€', value: 10, min: 1, max: 40, step: 1 },
      { id: 'Pa2', name: T('Αγαθό Α: τιμή, τρέχον έτος', 'Good A: price, current year'), unit: '€', value: 12, min: 1, max: 40, step: 1 },
      { id: 'Qb1', name: T('Αγαθό Β: ποσότητα, έτος βάσης', 'Good B: quantity, base year'), value: 50, min: 10, max: 300, step: 10 },
      { id: 'Qb2', name: T('Αγαθό Β: ποσότητα, τρέχον έτος', 'Good B: quantity, current year'), value: 60, min: 10, max: 300, step: 10 },
      { id: 'Pb1', name: T('Αγαθό Β: τιμή, έτος βάσης', 'Good B: price, base year'), unit: '€', value: 20, min: 1, max: 40, step: 1 },
      { id: 'Pb2', name: T('Αγαθό Β: τιμή, τρέχον έτος', 'Good B: price, current year'), unit: '€', value: 22, min: 1, max: 40, step: 1 },
    ],
    outputs: [
      { id: 'N1', name: T('ΑΕΠ έτους βάσης', 'GDP of the base year'), unit: '€', expr: 'Qa1*Pa1 + Qb1*Pb1', digits: 0 },
      { id: 'N2', name: T('Ονομαστικό ΑΕΠ (τρέχουσες τιμές)', 'Nominal GDP (current prices)'), unit: '€', expr: 'Qa2*Pa2 + Qb2*Pb2', digits: 0 },
      { id: 'R2', name: T('Πραγματικό ΑΕΠ (τιμές έτους βάσης)', 'Real GDP (base-year prices)'), unit: '€', expr: 'Qa2*Pa1 + Qb2*Pb1', digits: 0 },
      { id: 'I', name: T('Δείκτης τιμών (έτος βάσης = 100)', 'Price index (base year = 100)'), expr: '100*N2/R2', digits: 1 },
      { id: 'gN', name: T('Μεταβολή ονομαστικού ΑΕΠ', 'Change in nominal GDP'), unit: '%', expr: '(N2 - N1)/N1', digits: 1 },
      { id: 'gR', name: T('Μεταβολή πραγματικού ΑΕΠ', 'Change in real GDP'), unit: '%', expr: '(R2 - N1)/N1', digits: 1 },
    ],
    views: [{
      kind: 'sweep', over: { id: 'q', name: T('Έτος βάσης → τρέχον έτος', 'Base year → current year'), from: '0', to: '1' },
      y: { name: '€', unit: '€', from: '0', to: '1.2*max(N1, max(N2, R2))' },
      curves: [
        { name: T('ονομαστικό', 'nominal'), expr: 'N1 + q*(N2 - N1)', tone: 'rose' },
        { name: T('πραγματικό', 'real'), expr: 'N1 + q*(R2 - N1)', tone: 'indigo' },
      ],
      points: [{ x: '0', y: 'N1', tone: 'ink' }, { x: '1', y: 'N2', tone: 'rose' }, { x: '1', y: 'R2', tone: 'indigo' }],
    }],
    checks: [{ name: T('Πραγματικό = ονομαστικό · 100 / δείκτης', 'Real = nominal · 100 / index'), expr: 'R2', equals: '100*N2/I' }],
  },

  labour: {
    title: T('Πληθωρισμός και ανεργία', 'Inflation and unemployment'),
    about: T('Ποσοστό ανεργίας από το εργατικό δυναμικό, ρυθμός πληθωρισμού από δύο δείκτες τιμών.', 'The unemployment rate from the labour force, the inflation rate from two price indices.'),
    params: [
      { id: 'N', name: T('Πληθυσμός (χιλιάδες)', 'Population (thousands)'), value: 10000, min: 5000, max: 15000, step: 100 },
      { id: 'E', name: T('Απασχολούμενοι (χιλιάδες)', 'Employed (thousands)'), value: 4000, min: 1000, max: 4500, step: 50 },
      { id: 'U', name: T('Άνεργοι (χιλιάδες)', 'Unemployed (thousands)'), value: 500, min: 0, max: 500, step: 10 },
      { id: 'I1', name: T('Δείκτης τιμών, προηγούμενο έτος', 'Price index, last year'), value: 120, min: 50, max: 200, step: 1 },
      { id: 'I2', name: T('Δείκτης τιμών, τρέχον έτος', 'Price index, this year'), value: 126, min: 50, max: 200, step: 1 },
      { id: 'W', name: T('Μισθός που μένει ίδιος', 'A wage that stays the same'), unit: '€', value: 1000, min: 500, max: 3000, step: 50 },
    ],
    outputs: [
      { id: 'F', name: T('Εργατικό δυναμικό (χιλιάδες)', 'Labour force (thousands)'), expr: 'E + U', digits: 0 },
      { id: 'u', name: T('Ποσοστό ανεργίας', 'Unemployment rate'), unit: '%', expr: 'U/F', digits: 1 },
      { id: 'out', name: T('Εκτός εργατικού δυναμικού (χιλιάδες)', 'Outside the labour force (thousands)'), expr: 'N - F', digits: 0 },
      { id: 'inf', name: T('Ρυθμός πληθωρισμού', 'Inflation rate'), unit: '%', expr: '(I2 - I1)/I1', digits: 1 },
      { id: 'real', name: T('Τι αγοράζει ο μισθός, σε περσινές τιμές', 'What the wage buys, at last year’s prices'), unit: '€', expr: 'W*I1/I2', digits: 0 },
    ],
    views: [{
      kind: 'sweep', over: { id: 'q', name: T('Δείκτης τιμών αυτού του έτους', 'This year’s price index'), from: '50', to: '200' },
      y: { name: T('Αγοραστική δύναμη του μισθού', 'Buying power of the wage'), unit: '€', from: '0', to: '1.1*W*I1/50' },
      curves: [{ expr: 'W*I1/q' }],
      points: [{ name: T('φέτος', 'this year'), x: 'I2', y: 'real', tone: 'rose', drop: true }, { name: T('πέρσι', 'last year'), x: 'I1', y: 'W', tone: 'green' }],
    }],
    limits: T('Οι άνεργοι είναι μέρος του εργατικού δυναμικού: το ποσοστό βγαίνει επί του εργατικού δυναμικού, όχι επί του πληθυσμού.', 'The unemployed are part of the labour force: the rate is out of the labour force, not the population.'),
  },
};

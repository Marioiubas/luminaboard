import { ECONOMICS } from '../sim/economics';
import { buildSim, type SimModel } from '../sim/model';
import { KS, REACTIONS, equilibrium, phWork } from './chem';
import type { Find, Goal, Inside, Say, Template, V } from './exercises';
import { circuit, circular, collide, conic, equivalenceVolume, express, freeFall, idealGas, incline, oscillator, pendulum, projectile, reactionRate, refraction, riemann, select, sortSteps, titrationPh, waves, integral } from './models';
import {
  EARTH, METALS, SOLIDS, SOLUTES, buffer, calorimeter, carnot, chances, cross, dilute, doppler, field, generator, inMagneticField, linearSystem, mix, motion, orbit, organic, organicName, photoelectric,
  progression, quadratic, readNumbers, rolling, searchTree, statistics, toBase, treePath, truthTable, vectors, type Family, type SolidId,
} from './models2';

/**
 * The exercises of each experiment. `value` always asks the experiment's own model; `how` says how
 * it is done on paper. See exercises.ts for what the fields mean.
 */
const N = (x: V[string]) => Number(x);
const RAD = Math.PI / 180;
const find = (t: Find): Find => t;
const goal = (t: Goal): Goal => t;
/** The clock at the start. */
const still = { playing: false, t: 0 };

/* ---------- Physics ---------- */

const G: Record<string, number> = { earth: 10, moon: 1.6, mars: 3.7 };
const shot = (v: V) => projectile({ v0: N(v.v0), angle: N(v.angle), h: N(v.h), g: G[String(v.planet)] });
const drop = (v: V) => freeFall(N(v.h), N(v.v0), G[String(v.planet)], N(v.m));
const swing = (v: V) => pendulum(N(v.L), N(v.a), G[String(v.planet)], N(v.m));
const round = (v: V) => circular(N(v.r), N(v.v), N(v.m));
const line = (v: V) => motion(N(v.x0), N(v.v0), N(v.a));
const slopeOf = (v: V) => incline(N(v.m), N(v.angle), N(v.mus), N(v.muk));
const loop = (v: V) => circuit(N(v.E), N(v.r), N(v.r1), N(v.r2), v.parallel === true);
const crash = (v: V) => collide(N(v.m1), N(v.u1), N(v.m2), N(v.u2), N(v.e));
const spring = (v: V) => oscillator(N(v.D), N(v.m), N(v.b), N(v.A));
const INDEX: Record<string, number> = { air: 1, water: 1.33, glass: 1.5, diamond: 2.42 };
const MEDIUM: Record<string, [string, string]> = { air: ['αέρα', 'air'], water: ['νερό', 'water'], glass: ['γυαλί', 'glass'], diamond: ['διαμάντι', 'diamond'] };
const charges = (v: V) => String(v.set).split(';').map((c) => { const [x, y, q] = c.split(',').map(Number); return { x, y, q }; });
/** One of the two charges, which the experiment keeps in one text. */
const charge = (i: 0 | 1): Inside => ({
  range: [-5, 5, 0.5],
  get: (v) => charges(v)[i].q,
  set: (v, x) => ({ ...v, set: charges(v).map((c, j) => [c.x, c.y, j === i ? x : c.q].join(',')).join(';') }),
});
const magnet = (v: V) => inMagneticField(N(v.q), N(v.m), N(v.v), N(v.B));
const coil = (v: V) => generator(N(v.N), N(v.B), N(v.A), N(v.f), N(v.R));
const rolls = (v: V) => rolling(SOLIDS[v.body as SolidId], N(v.angle), N(v.L));
const metal = (v: V) => METALS.find((m) => m.id === v.metal)!;
const light = (v: V) => photoelectric(N(v.l), metal(v).work);
const engine = (v: V) => carnot(N(v.n), N(v.Th), N(v.Tc), 10, N(v.ratio));
const BODY: Record<string, [string, string, string]> = { sphere: ['Μια συμπαγής σφαίρα', 'solid sphere', '\\frac{2}{5}'], disc: ['Ένας συμπαγής δίσκος', 'solid disc', '\\frac{1}{2}'], ring: ['Ένας δακτύλιος', 'ring', '1'] };

const PHYSICS: Template[] = [
  find({
    id: 'motion-stop', lab: 'motion', unit: 'm',
    end: (v) => N(v.v0) / -N(v.a),
    make: (r) => { const v0 = r.step(8, 20, 2), a = -r.pick([1, 2, 2.5, 4, 5]); return { x0: 0, v0, a, T: Math.max(2, Math.ceil(v0 / -a)), ...still }; },
    value: (v) => line(v).x(line(v).turn!),
    fit: (v, s) => { const t = N(v.v0) / -N(v.a); return t > 20 ? s.t('Με αυτούς τους αριθμούς το κινητό σταματά αργότερα από τα 20 s που δείχνει το πείραμα.', 'With these numbers it stops later than the 20 s the experiment shows.') : { ...v, T: Math.max(2, Math.ceil(t)) }; },
    ask: (v, s) => s.t(`Ένα αυτοκίνητο κινείται με ${s.n(N(v.v0))} m/s και φρενάρει με σταθερή επιβράδυνση ${s.n(-N(v.a))} m/s². Σε πόσα μέτρα σταματά;`, `A car moves at ${s.n(N(v.v0))} m/s and brakes with a constant deceleration of ${s.n(-N(v.a))} m/s². In how many metres does it stop?`),
    how: (v, s, x) => { const t = -N(v.v0) / N(v.a); return [
      s.t(`Σταματά όταν μηδενιστεί η ταχύτητα: $${s.v} = ${s.v}_0 - |a|t = 0$, άρα $t = \\dfrac{${s.m(N(v.v0))}}{${s.m(-N(v.a))}} = ${s.m(t)}$ s.`, `It stops when its speed is zero: $${s.v} = ${s.v}_0 - |a|t = 0$, so $t = \\dfrac{${s.m(N(v.v0))}}{${s.m(-N(v.a))}} = ${s.m(t)}$ s.`),
      `$\\Delta x = ${s.v}_0 t - \\frac{1}{2}|a|t^2 = ${s.m(N(v.v0))} \\cdot ${s.m(t)} - \\frac{1}{2} \\cdot ${s.m(-N(v.a))} \\cdot ${s.m(t)}^2 = ${s.m(x)}$ m`]; },
    slips: (v, s) => [
      { v: N(v.v0) ** 2 / -N(v.a), say: s.t('Αυτό είναι το υ₀·t, σαν να μη φρέναρε. Λείπει ο όρος −½|α|t².', 'That is v₀·t, as if it did not brake. The term −½|a|t² is missing.') },
      { v: -N(v.v0) / N(v.a), say: s.t('Αυτός είναι ο χρόνος, σε δευτερόλεπτα. Ζητείται η απόσταση.', 'That is the time, in seconds. The distance is asked.') }],
  }),
  find({
    id: 'motion-move', lab: 'motion', unit: 'm',
    end: (v) => N(v.T),
    make: (r) => ({ x0: 0, v0: r.int(2, 10), a: r.pick([0.5, 1, 2, 3, 4]), T: r.int(3, 10), ...still }),
    value: (v) => line(v).x(N(v.T)),
    ask: (v, s) => s.t(`Ένα κινητό έχει αρχική ταχύτητα ${s.n(N(v.v0))} m/s και σταθερή επιτάχυνση ${s.n(N(v.a))} m/s². Πόση είναι η μετατόπισή του σε ${s.n(N(v.T))} s;`, `A body starts at ${s.n(N(v.v0))} m/s and speeds up by a steady ${s.n(N(v.a))} m/s². What is its displacement in ${s.n(N(v.T))} s?`),
    how: (v, s, x) => [`$\\Delta x = ${s.v}_0 t + \\frac{1}{2}at^2 = ${s.m(N(v.v0))} \\cdot ${s.m(N(v.T))} + \\frac{1}{2} \\cdot ${s.m(N(v.a))} \\cdot ${s.m(N(v.T))}^2 = ${s.m(x)}$ m`],
    slips: (v, s) => [
      { v: N(v.v0) * N(v.T), say: s.t('Τόσο θα προχωρούσε χωρίς επιτάχυνση.', 'That is how far it would go without speeding up.') },
      { v: N(v.v0) * N(v.T) + N(v.a) * N(v.T) ** 2, say: s.t('Ξεχάστηκε το ½ στον όρο ½αt².', 'The ½ of the term ½at² was left out.') },
      { v: N(v.v0) + N(v.a) * N(v.T), say: s.t('Αυτή είναι η τελική ταχύτητα. Ζητείται η μετατόπιση.', 'That is the final speed. The displacement is asked.') }],
  }),
  find({
    id: 'motion-road', lab: 'motion', unit: 'm',
    end: (v) => N(v.T),
    make: (r) => { const a = r.pick([1, 2, 4]), v0 = a * r.int(2, 5); return { x0: 0, v0, a: -a, T: v0 / a + r.int(1, 4), ...still }; },
    value: (v) => line(v).path(N(v.T)),
    fit: (v, s) => (N(v.T) > N(v.v0) / -N(v.a) ? v : s.t('Σε τόσο χρόνο το κινητό δεν προλαβαίνει να γυρίσει. Δώστε περισσότερα δευτερόλεπτα.', 'In that time it does not turn back. Give it more seconds.')),
    ask: (v, s) => s.t(`Ένα κινητό ξεκινά με ταχύτητα ${s.n(N(v.v0))} m/s και έχει σταθερή επιτάχυνση ${s.n(N(v.a))} m/s². Πόσο διάστημα διανύει σε ${s.n(N(v.T))} s; Προσέξτε: διάστημα, όχι μετατόπιση.`, `A body starts at ${s.n(N(v.v0))} m/s with a constant acceleration of ${s.n(N(v.a))} m/s². What distance does it cover in ${s.n(N(v.T))} s? The distance, not the displacement.`),
    how: (v, s, x) => { const m = line(v), t = m.turn!, go = m.x(t); return [
      s.t(`Η ταχύτητα μηδενίζεται στο $t_1 = ${s.m(t)}$ s. Ως τότε προχωρά $${s.m(go)}$ m.`, `Its speed is zero at $t_1 = ${s.m(t)}$ s. Until then it goes $${s.m(go)}$ m forward.`),
      s.t(`Μετά γυρίζει πίσω κατά $\\frac{1}{2}|a|(t - t_1)^2 = ${s.m(x - go)}$ m.`, `Then it comes back by $\\frac{1}{2}|a|(t - t_1)^2 = ${s.m(x - go)}$ m.`),
      `$s = ${s.m(go)} + ${s.m(x - go)} = ${s.m(x)}$ m`]; },
    slips: (v, s) => [{ v: line(v).x(N(v.T)), say: s.t('Αυτή είναι η μετατόπιση: το κινητό αλλάζει φορά στο ενδιάμεσο.', 'That is the displacement: the body turns back on the way.') }],
  }),
  goal({
    id: 'motion-brake', lab: 'motion', keep: ['x0', 'v0'],
    end: (v) => N(v.v0) / -N(v.a),
    make: (r) => { const v0 = r.step(8, 20, 4), a = -r.pick([1, 2, 4]); return { x0: 0, v0, a, T: 20, ...still }; },
    free: () => ({ a: -3 }),
    tests: (v) => { const m = line(v); return [m.turn === null ? NaN : m.x(m.turn)]; },
    fit: (v, s) => (N(v.v0) / -N(v.a) > 20 ? s.t('Με αυτούς τους αριθμούς το κινητό σταματά αργότερα από τα 20 s που δείχνει το πείραμα.', 'With these numbers it stops later than the 20 s the experiment shows.') : v),
    ask: (v, s) => { const m = line(v), d = m.x(m.turn!); return s.t(`Ένα αυτοκίνητο κινείται με ${s.n(N(v.v0))} m/s. Ρυθμίστε την επιτάχυνση ώστε να σταματήσει ακριβώς στα ${s.n(d)} m.`, `A car moves at ${s.n(N(v.v0))} m/s. Set the acceleration so that it stops at exactly ${s.n(d)} m.`); },
    how: (v, s, d) => [`$0 = ${s.v}_0^2 - 2|a|\\Delta x \\Rightarrow |a| = \\dfrac{${s.v}_0^2}{2\\Delta x} = \\dfrac{${s.m(N(v.v0) ** 2)}}{2 \\cdot ${s.m(d)}} = ${s.m(-N(v.a))}\\ \\mathrm{m/s^2}$`, s.t(`Η επιτάχυνση είναι $a = ${s.m(N(v.a))}\\ \\mathrm{m/s^2}$: αρνητική, γιατί φρενάρει.`, `The acceleration is $a = ${s.m(N(v.a))}\\ \\mathrm{m/s^2}$: negative, because it brakes.`)],
  }),

  find({
    id: 'throw-range', lab: 'projectile', unit: 'm',
    end: (v) => shot(v).flight,
    make: (r) => ({ v0: r.step(5, 30, 5), angle: 0, h: r.pick([5, 20, 45, 80]), planet: 'earth', twin: false, ...still }),
    value: (v) => shot(v).range,
    ask: (v, s) => s.t(`Ένα σώμα εκτοξεύεται οριζόντια με ${s.n(N(v.v0))} m/s από ύψος ${s.n(N(v.h))} m. Πόσο είναι το βεληνεκές; (g = 10 m/s², χωρίς αέρα)`, `A body is thrown horizontally at ${s.n(N(v.v0))} m/s from a height of ${s.n(N(v.h))} m. What is its range? (g = 10 m/s², no air)`),
    how: (v, s, x) => { const t = shot(v).flight; return [
      s.t(`Κατακόρυφα είναι ελεύθερη πτώση: $h = \\frac{1}{2}gt^2 \\Rightarrow t = \\sqrt{\\dfrac{2 \\cdot ${s.m(N(v.h))}}{10}} = ${s.m(t)}$ s.`, `Downwards it is a free fall: $h = \\frac{1}{2}gt^2 \\Rightarrow t = \\sqrt{\\dfrac{2 \\cdot ${s.m(N(v.h))}}{10}} = ${s.m(t)}$ s.`),
      s.t(`Οριζόντια η ταχύτητα μένει σταθερή: $x = ${s.v}_0 t = ${s.m(N(v.v0))} \\cdot ${s.m(t)} = ${s.m(x)}$ m.`, `Sideways the speed stays the same: $x = ${s.v}_0 t = ${s.m(N(v.v0))} \\cdot ${s.m(t)} = ${s.m(x)}$ m.`)]; },
    slips: (v, s) => [
      { v: shot(v).flight, say: s.t('Αυτός είναι ο χρόνος πτήσης, σε δευτερόλεπτα.', 'That is the time of flight, in seconds.') },
      { v: N(v.v0) * Math.sqrt(N(v.h) / 10), say: s.t('Από το h = ½gt² βγαίνει t² = 2h/g: λείπει το 2.', 'From h = ½gt² comes t² = 2h/g: the 2 is missing.') }],
  }),
  find({
    id: 'throw-speed', lab: 'projectile', unit: 'm/s',
    end: (v) => shot(v).flight,
    make: (r) => ({ ...r.pick([{ v0: 15, h: 20 }, { v0: 30, h: 80 }, { v0: 40, h: 45 }, { v0: 10, h: 5 }, { v0: 20, h: 20 }, { v0: 30, h: 20 }, { v0: 10, h: 45 }]), angle: 0, planet: 'earth', twin: false, ...still }),
    value: (v) => { const p = shot(v), e = p.at(p.flight); return Math.hypot(e.vx, e.vy); },
    ask: (v, s) => s.t(`Ένα σώμα εκτοξεύεται οριζόντια με ${s.n(N(v.v0))} m/s από ύψος ${s.n(N(v.h))} m. Με ποια ταχύτητα (μέτρο) φτάνει στο έδαφος; (g = 10 m/s²)`, `A body is thrown horizontally at ${s.n(N(v.v0))} m/s from a height of ${s.n(N(v.h))} m. How fast is it when it reaches the ground? (g = 10 m/s²)`),
    how: (v, s, x) => { const p = shot(v), y = Math.abs(p.at(p.flight).vy); return [
      `$${s.v}_y = gt = 10 \\cdot ${s.m(p.flight)} = ${s.m(y)}$ m/s`,
      `$${s.v} = \\sqrt{${s.v}_0^2 + ${s.v}_y^2} = \\sqrt{${s.m(N(v.v0))}^2 + ${s.m(y)}^2} = ${s.m(x)}$ m/s`]; },
    slips: (v, s) => { const y = 10 * shot(v).flight; return [
      { v: y, say: s.t('Αυτή είναι μόνο η κατακόρυφη συνιστώσα.', 'That is the vertical component only.') },
      { v: y + N(v.v0), say: s.t('Οι δύο συνιστώσες είναι κάθετες: προστίθενται με το Πυθαγόρειο θεώρημα.', 'The two components are at right angles: they add up by Pythagoras’ theorem.') }]; },
  }),
  goal({
    id: 'throw-hit', lab: 'projectile', keep: ['h', 'angle', 'planet'],
    end: (v) => shot(v).flight,
    make: (r) => ({ v0: r.step(6, 24, 3), angle: 0, h: r.pick([5, 20, 45, 80]), planet: 'earth', twin: false, ...still }),
    free: () => ({ v0: 40 }),
    tests: (v) => [shot(v).range],
    ask: (v, s) => s.t(`Από ύψος ${s.n(N(v.h))} m, με οριζόντια βολή, θέλουμε να πετύχουμε στόχο στο έδαφος σε οριζόντια απόσταση ${s.n(shot(v).range)} m. Ρυθμίστε την αρχική ταχύτητα.`, `From a height of ${s.n(N(v.h))} m, throwing horizontally, we want to hit a target on the ground ${s.n(shot(v).range)} m away. Set the initial speed.`),
    how: (v, s, x) => { const t = shot(v).flight; return [`$t = \\sqrt{\\dfrac{2h}{g}} = ${s.m(t)}$ s`, `$${s.v}_0 = \\dfrac{x}{t} = \\dfrac{${s.m(x)}}{${s.m(t)}} = ${s.m(N(v.v0))}$ m/s`]; },
  }),

  find({
    id: 'slope-slides', lab: 'incline', unit: 'm/s²',
    make: (r) => ({ m: r.int(1, 8), angle: r.pick([30, 37, 45, 53]), mus: r.pick([0.4, 0.5]), muk: r.pick([0.1, 0.2, 0.3]), ...still }),
    value: (v) => slopeOf(v).a,
    fit: (v, s) => { const t = Math.tan(N(v.angle) * RAD); return t <= N(v.muk) ? s.t('Με τόση τριβή το σώμα δεν γλιστρά. Μικρύνετε τον συντελεστή ή μεγαλώστε τη γωνία.', 'With that much friction it does not slide. Make the coefficient smaller or the angle bigger.') : { ...v, mus: Math.max(N(v.muk), Math.min(N(v.mus), Math.floor(t * 20 - 1e-6) / 20)) }; },
    ask: (v, s) => s.t(`Σώμα ${s.n(N(v.m))} kg αφήνεται σε κεκλιμένο επίπεδο γωνίας ${s.n(N(v.angle))}° και γλιστρά. Συντελεστής τριβής ολίσθησης ${s.n(N(v.muk))}. Πόση είναι η επιτάχυνσή του; (g = 10 m/s²)`, `A body of ${s.n(N(v.m))} kg is let go on a slope of ${s.n(N(v.angle))}° and slides. Its kinetic friction coefficient is ${s.n(N(v.muk))}. What is its acceleration? (g = 10 m/s²)`),
    how: (v, s, x) => { const f = `${s.m(N(v.angle))}^\\circ`, r = slopeOf(v); return [
      `$N = mg\\,${s.cos}${f} = ${s.m(r.normal)}$ N, $${s.t('T', 'f')} = \\mu N = ${s.m(r.friction)}$ N`,
      `$a = \\dfrac{mg\\,${s.sin}${f} - ${s.t('T', 'f')}}{m} = \\dfrac{${s.m(r.along)} - ${s.m(r.friction)}}{${s.m(N(v.m))}} = ${s.m(x)}\\ \\mathrm{m/s^2}$`,
      s.t('Η μάζα απλοποιείται: το αποτέλεσμα είναι ίδιο για κάθε σώμα.', 'The mass cancels out: it is the same for every body.')]; },
    slips: (v, s) => [
      { v: 10 * Math.sin(N(v.angle) * RAD), say: s.t('Τόση θα ήταν χωρίς τριβή.', 'That is what it would be without friction.') },
      { v: 10 * (Math.sin(N(v.angle) * RAD) - N(v.muk)), say: s.t('Η κάθετη δύναμη δεν είναι ίση με το βάρος: N = mg·συνφ.', 'The normal force is not the weight: N = mg·cosφ.') },
      { v: 10 * (Math.cos(N(v.angle) * RAD) - N(v.muk) * Math.sin(N(v.angle) * RAD)), say: s.t('Μπερδεύτηκαν το ημίτονο και το συνημίτονο.', 'Sine and cosine were swapped.') }],
  }),
  find({
    id: 'slope-stays', lab: 'incline', unit: 'N',
    make: (r) => ({ m: r.int(1, 8), angle: r.pick([15, 20, 25, 30]), mus: r.pick([0.7, 0.8, 0.9]), muk: 0.4, ...still }),
    value: (v) => slopeOf(v).friction,
    fit: (v, s) => (Math.tan(N(v.angle) * RAD) > N(v.mus) ? s.t('Σε τόση κλίση το σώμα γλιστρά. Μεγαλώστε τον συντελεστή ή μικρύνετε τη γωνία.', 'On that slope it slides. Make the coefficient bigger or the angle smaller.') : { ...v, muk: Math.min(N(v.muk), N(v.mus)) }),
    ask: (v, s) => s.t(`Σώμα ${s.n(N(v.m))} kg αφήνεται σε κεκλιμένο επίπεδο γωνίας ${s.n(N(v.angle))}°. Συντελεστής στατικής τριβής ${s.n(N(v.mus))}. Πόση τριβή ασκείται πάνω του; (g = 10 m/s²)`, `A body of ${s.n(N(v.m))} kg is put on a slope of ${s.n(N(v.angle))}°. Its static friction coefficient is ${s.n(N(v.mus))}. How large is the friction on it? (g = 10 m/s²)`),
    how: (v, s, x) => { const f = `${s.m(N(v.angle))}^\\circ`, r = slopeOf(v); return [
      s.t(`Η μεγαλύτερη δυνατή στατική τριβή είναι $\\mu_s mg\\,${s.cos}${f} = ${s.m(r.maxStatic)}$ N. Το βάρος σπρώχνει προς τα κάτω με $mg\\,${s.sin}${f} = ${s.m(r.along)}$ N, λιγότερο: το σώμα μένει ακίνητο.`, `The greatest static friction possible is $\\mu_s mg\\,${s.cos}${f} = ${s.m(r.maxStatic)}$ N. The weight pushes it down with $mg\\,${s.sin}${f} = ${s.m(r.along)}$ N, which is less: the body stays still.`),
      s.t(`Ισορροπεί, άρα $T = mg\\,${s.sin}${f} = ${s.m(x)}$ N.`, `The forces balance, so $f = mg\\,${s.sin}${f} = ${s.m(x)}$ N.`)]; },
    slips: (v, s) => [
      { v: slopeOf(v).maxStatic, say: s.t('Αυτή είναι η μέγιστη στατική τριβή. Το σώμα μένει ακίνητο με λιγότερη.', 'That is the greatest static friction. The body stays still with less.') },
      { v: N(v.muk) * slopeOf(v).normal, say: s.t('Αυτή είναι η τριβή ολίσθησης, αλλά το σώμα δεν γλιστρά.', 'That is the friction of a sliding body, and this one does not slide.') }],
  }),
  goal({
    id: 'slope-half', lab: 'incline', keep: ['m', 'angle'],
    make: (r) => ({ m: 2, angle: r.pick([30, 45]), mus: 0.3, muk: r.pick([0.1, 0.2, 0.25]), ...still }),
    free: () => ({ mus: 0.3, muk: 0 }),
    tests: (v) => [slopeOf(v).a],
    fit: (v, s) => { const t = Math.tan(N(v.angle) * RAD); return t <= N(v.muk) ? s.t('Με τόση τριβή το σώμα δεν γλιστρά. Μικρύνετε τον συντελεστή ή μεγαλώστε τη γωνία.', 'With that much friction it does not slide. Make the coefficient smaller or the angle bigger.') : { ...v, mus: Math.max(N(v.muk), Math.min(0.3, Math.floor(t * 20 - 1e-6) / 20)) }; },
    ask: (v, s) => s.t(`Το επίπεδο έχει γωνία ${s.n(N(v.angle))}°. Ρυθμίστε τον συντελεστή τριβής ολίσθησης ώστε το σώμα να κατεβαίνει με επιτάχυνση ${s.n(slopeOf(v).a)} m/s².`, `The slope is at ${s.n(N(v.angle))}°. Set the kinetic friction coefficient so that the body goes down with an acceleration of ${s.n(slopeOf(v).a)} m/s².`),
    how: (v, s, a) => { const f = `${s.m(N(v.angle))}^\\circ`; return [`$a = g(${s.sin}${f} - \\mu\\,${s.cos}${f}) \\Rightarrow \\mu = \\dfrac{g\\,${s.sin}${f} - a}{g\\,${s.cos}${f}} = \\dfrac{${s.m(10 * Math.sin(N(v.angle) * RAD))} - ${s.m(a)}}{${s.m(10 * Math.cos(N(v.angle) * RAD))}} = ${s.m(N(v.muk))}$`]; },
  }),

  find({
    id: 'circuit-current', lab: 'circuit', unit: 'A',
    make: (r) => ({ E: r.pick([6, 9, 12, 18, 24]), r: r.pick([0.5, 1, 2]), r1: r.pick([4, 6, 10, 12, 20, 30]), r2: r.pick([3, 6, 12, 15, 20]), parallel: r.pick([true, false]), on: true }),
    ranges: { r: [0, 5, 0.5] },
    value: (v) => loop(v).I,
    ask: (v, s) => s.t(`Πηγή με ΗΕΔ ${s.n(N(v.E))} V και ${N(v.r) ? `εσωτερική αντίσταση ${s.n(N(v.r))} Ω` : 'αμελητέα εσωτερική αντίσταση'} τροφοδοτεί δύο αντιστάτες, ${s.n(N(v.r1))} Ω και ${s.n(N(v.r2))} Ω, συνδεδεμένους ${v.parallel ? 'παράλληλα' : 'σε σειρά'}. Πόσο ρεύμα διαρρέει την πηγή;`, `A source with an EMF of ${s.n(N(v.E))} V and ${N(v.r) ? `an internal resistance of ${s.n(N(v.r))} Ω` : 'negligible internal resistance'} feeds two resistors, ${s.n(N(v.r1))} Ω and ${s.n(N(v.r2))} Ω, connected in ${v.parallel ? 'parallel' : 'series'}. What current passes through the source?`),
    how: (v, s, x) => { const R = loop(v).outer; return [
      v.parallel ? `$R_{12} = \\dfrac{R_1 R_2}{R_1 + R_2} = \\dfrac{${s.m(N(v.r1))} \\cdot ${s.m(N(v.r2))}}{${s.m(N(v.r1))} + ${s.m(N(v.r2))}} = ${s.m(R)}\\ \\Omega$` : `$R_{12} = R_1 + R_2 = ${s.m(R)}\\ \\Omega$`,
      `$I = \\dfrac{E}{R_{12} + r} = \\dfrac{${s.m(N(v.E))}}{${s.m(R)} + ${s.m(N(v.r))}} = ${s.m(x)}$ A`]; },
    slips: (v, s) => [
      { v: loop({ ...v, r: 0 }).I, say: s.t('Λείπει η εσωτερική αντίσταση της πηγής.', 'The internal resistance of the source is missing.') },
      { v: loop({ ...v, parallel: !v.parallel }).I, say: v.parallel ? s.t('Αυτό βγαίνει αν ήταν σε σειρά. Εδώ είναι παράλληλα.', 'That is for resistors in series. These are in parallel.') : s.t('Αυτό βγαίνει αν ήταν παράλληλα. Εδώ είναι σε σειρά.', 'That is for resistors in parallel. These are in series.') }],
  }),
  find({
    id: 'circuit-power', lab: 'circuit', unit: 'W',
    make: (r) => ({ E: r.pick([6, 12, 18, 24]), r: r.pick([1, 2]), r1: r.pick([4, 6, 10, 12, 20]), r2: r.pick([3, 6, 12, 15]), parallel: r.pick([true, false]), on: true }),
    ranges: { r: [0, 5, 0.5] },
    value: (v) => loop(v).p1,
    ask: (v, s) => s.t(`Πηγή με ΗΕΔ ${s.n(N(v.E))} V και ${N(v.r) ? `εσωτερική αντίσταση ${s.n(N(v.r))} Ω` : 'αμελητέα εσωτερική αντίσταση'} τροφοδοτεί τους R₁ = ${s.n(N(v.r1))} Ω και R₂ = ${s.n(N(v.r2))} Ω, συνδεδεμένους ${v.parallel ? 'παράλληλα' : 'σε σειρά'}. Πόση ισχύ καταναλώνει ο R₁;`, `A source with an EMF of ${s.n(N(v.E))} V and ${N(v.r) ? `an internal resistance of ${s.n(N(v.r))} Ω` : 'negligible internal resistance'} feeds R₁ = ${s.n(N(v.r1))} Ω and R₂ = ${s.n(N(v.r2))} Ω in ${v.parallel ? 'parallel' : 'series'}. How much power does R₁ use?`),
    how: (v, s, x) => { const c = loop(v); return [
      `$I = \\dfrac{E}{R_{12} + r} = \\dfrac{${s.m(N(v.E))}}{${s.m(c.outer)} + ${s.m(N(v.r))}} = ${s.m(c.I)}$ A`,
      v.parallel ? s.t(`Η τάση είναι κοινή: $V = I R_{12} = ${s.m(c.V)}$ V, άρα $P_1 = \\dfrac{V^2}{R_1} = ${s.m(x)}$ W.`, `Both have the same voltage: $V = I R_{12} = ${s.m(c.V)}$ V, so $P_1 = \\dfrac{V^2}{R_1} = ${s.m(x)}$ W.`) : `$P_1 = I^2 R_1 = ${s.m(c.I)}^2 \\cdot ${s.m(N(v.r1))} = ${s.m(x)}$ W`]; },
    slips: (v, s) => { const c = loop(v); return [
      { v: c.p2, say: s.t('Αυτή είναι η ισχύς του R₂.', 'That is the power of R₂.') },
      { v: N(v.E) ** 2 / N(v.r1), say: s.t('Ο R₁ δεν έχει στα άκρα του όλη την ΗΕΔ.', 'R₁ does not have the whole EMF across it.') },
      { v: c.p1 + c.p2, say: s.t('Αυτή είναι η ισχύς και των δύο μαζί.', 'That is the power of both together.') }]; },
  }),
  goal({
    id: 'circuit-set', lab: 'circuit', keep: ['E', 'r', 'r1', 'parallel', 'on'],
    make: (r) => { const E = r.pick([12, 18, 24]), I = r.pick([0.5, 1, 1.5]), r1 = r.pick([2, 3, 4]); return { E, r: 1, r1, r2: E / I - 1 - r1 > 30 ? 30 : E / I - 1 - r1, parallel: false, on: true }; },
    free: () => ({ r2: 1 }),
    tests: (v) => [loop(v).I],
    ask: (v, s) => s.t(`Πηγή ${s.n(N(v.E))} V με εσωτερική αντίσταση ${s.n(N(v.r))} Ω τροφοδοτεί σε σειρά τους R₁ = ${s.n(N(v.r1))} Ω και R₂. Ρυθμίστε τον R₂ ώστε το κύκλωμα να διαρρέεται από ρεύμα ${s.n(loop(v).I)} A.`, `A source of ${s.n(N(v.E))} V with an internal resistance of ${s.n(N(v.r))} Ω feeds R₁ = ${s.n(N(v.r1))} Ω and R₂ in series. Set R₂ so that a current of ${s.n(loop(v).I)} A passes through the circuit.`),
    how: (v, s, I) => [`$R_{12} + r = \\dfrac{E}{I} = \\dfrac{${s.m(N(v.E))}}{${s.m(I)}} = ${s.m(N(v.E) / I)}\\ \\Omega$`, `$R_2 = ${s.m(N(v.E) / I)} - ${s.m(N(v.r))} - ${s.m(N(v.r1))} = ${s.m(N(v.r2))}\\ \\Omega$`],
  }),

  find({
    id: 'gas-pressure', lab: 'gas', unit: 'atm',
    make: (r) => ({ n: r.step(0.5, 1.2, 0.1), T: r.pick([200, 250, 300, 350, 400, 500]), V: r.pick([10, 15, 20, 25, 30, 40]), gas: r.pick(['he', 'n2', 'co2']), change: 'iso-t' }),
    value: (v) => idealGas(N(v.n), N(v.T), N(v.V), 28).p,
    ask: (v, s) => s.t(`Δοχείο ${s.n(N(v.V))} L περιέχει ${s.n(N(v.n))} mol ιδανικού αερίου σε θερμοκρασία ${s.n(N(v.T) - 273)} °C. Πόση είναι η πίεση; (R = 0,082 L·atm/(mol·K))`, `A ${s.n(N(v.V))} L container holds ${s.n(N(v.n))} mol of an ideal gas at ${s.n(N(v.T) - 273)} °C. What is its pressure? (R = 0.082 L·atm/(mol·K))`),
    how: (v, s, x) => [`$T = ${s.m(N(v.T) - 273)} + 273 = ${s.m(N(v.T))}$ K`, `$p = \\dfrac{nRT}{V} = \\dfrac{${s.m(N(v.n))} \\cdot ${s.m(0.082)} \\cdot ${s.m(N(v.T))}}{${s.m(N(v.V))}} = ${s.m(x)}$ atm`],
    slips: (v, s) => [{ v: idealGas(N(v.n), N(v.T) - 273, N(v.V), 28).p, say: s.t('Η θερμοκρασία πρέπει να είναι σε K: προσθέστε 273.', 'The temperature has to be in K: add 273.') }],
  }),
  goal({
    id: 'gas-volume', lab: 'gas', keep: ['n', 'T', 'change'],
    make: (r) => ({ n: r.pick([0.5, 1, 1.2]), T: r.pick([250, 300, 400]), V: r.step(10, 40, 5), gas: 'n2', change: 'iso-t' }),
    free: () => ({ V: 50 }),
    tests: (v) => [idealGas(N(v.n), N(v.T), N(v.V), 28).p],
    ask: (v, s) => s.t(`Έχουμε ${s.n(N(v.n))} mol αερίου στους ${s.n(N(v.T))} K. Ρυθμίστε τον όγκο ώστε η πίεση να γίνει ${s.n(idealGas(N(v.n), N(v.T), N(v.V), 28).p)} atm. (R = 0,082 L·atm/(mol·K))`, `There are ${s.n(N(v.n))} mol of gas at ${s.n(N(v.T))} K. Set the volume so that the pressure is ${s.n(idealGas(N(v.n), N(v.T), N(v.V), 28).p)} atm. (R = 0.082 L·atm/(mol·K))`),
    how: (v, s, p) => [`$V = \\dfrac{nRT}{p} = \\dfrac{${s.m(N(v.n))} \\cdot ${s.m(0.082)} \\cdot ${s.m(N(v.T))}}{${s.m(p)}} = ${s.m(N(v.V))}$ L`],
  }),

  find({
    id: 'crash-together', lab: 'collision', unit: 'm/s',
    make: (r) => ({ m1: r.int(1, 5), m2: r.int(1, 5), u1: r.int(2, 5), u2: -r.int(1, 5), e: 0, ...still }),
    ranges: { u1: [0.5, 20, 0.5], u2: [-20, 0, 0.5] },
    value: (v) => crash(v).v1,
    fit: (v, s) => (N(v.u1) > N(v.u2) ? v : s.t('Με αυτές τις ταχύτητες τα σώματα δεν συγκρούονται.', 'With these velocities the bodies do not collide.')),
    ask: (v, s) => s.t(`Σώμα ${s.n(N(v.m1))} kg κινείται προς τα δεξιά με ${s.n(N(v.u1))} m/s και συγκρούεται πλαστικά με σώμα ${s.n(N(v.m2))} kg που ${N(v.u2) ? `κινείται προς τα αριστερά με ${s.n(-N(v.u2))} m/s` : 'είναι ακίνητο'}. Ποια είναι η κοινή ταχύτητα; (θετική προς τα δεξιά)`, `A body of ${s.n(N(v.m1))} kg moves right at ${s.n(N(v.u1))} m/s, hits one of ${s.n(N(v.m2))} kg that ${N(v.u2) ? `moves left at ${s.n(-N(v.u2))} m/s` : 'is at rest'}, and they stick together. What is their common velocity? (positive to the right)`),
    how: (v, s, x) => [s.t('Η ορμή διατηρείται:', 'Momentum is conserved:'), `$V = \\dfrac{m_1${s.v}_1 + m_2${s.v}_2}{m_1 + m_2} = \\dfrac{${s.m(N(v.m1))} \\cdot ${s.m(N(v.u1))} + ${s.m(N(v.m2))} \\cdot ${s.p(N(v.u2))}}{${s.m(N(v.m1) + N(v.m2))}} = ${s.m(x)}$ m/s`],
    slips: (v, s) => [{ v: crash({ ...v, u2: -N(v.u2) }).v1, say: s.t('Το δεύτερο σώμα κινείται αντίθετα: η ταχύτητά του είναι αρνητική.', 'The second body moves the other way: its velocity is negative.') }],
  }),
  find({
    id: 'crash-lost', lab: 'collision', unit: 'J',
    make: (r) => ({ m1: r.int(1, 5), m2: r.int(1, 5), u1: r.int(2, 5), u2: r.pick([0, 0, -1, -2]), e: 0, ...still }),
    value: (v) => crash(v).lost,
    fit: (v, s) => (N(v.u1) > N(v.u2) ? v : s.t('Με αυτές τις ταχύτητες τα σώματα δεν συγκρούονται.', 'With these velocities the bodies do not collide.')),
    ask: (v, s) => s.t(`Σώμα ${s.n(N(v.m1))} kg με ταχύτητα ${s.n(N(v.u1))} m/s συγκρούεται πλαστικά με σώμα ${s.n(N(v.m2))} kg που ${N(v.u2) ? `έρχεται αντίθετα με ${s.n(-N(v.u2))} m/s` : 'είναι ακίνητο'}. Πόση κινητική ενέργεια χάνεται;`, `A body of ${s.n(N(v.m1))} kg at ${s.n(N(v.u1))} m/s hits one of ${s.n(N(v.m2))} kg that ${N(v.u2) ? `comes the other way at ${s.n(-N(v.u2))} m/s` : 'is at rest'}, and they stick together. How much kinetic energy is lost?`),
    how: (v, s, x) => { const c = crash(v); return [
      s.t(`Από τη διατήρηση της ορμής $V = ${s.m(c.v1)}$ m/s.`, `Momentum gives $V = ${s.m(c.v1)}$ m/s.`),
      s.t(`$K_{\\text{πριν}} = ${s.m(c.before)}$ J, $K_{\\text{μετά}} = \\frac{1}{2}(m_1 + m_2)V^2 = ${s.m(c.after)}$ J`, `$K_{\\text{before}} = ${s.m(c.before)}$ J, $K_{\\text{after}} = \\frac{1}{2}(m_1 + m_2)V^2 = ${s.m(c.after)}$ J`),
      s.t(`Χάνονται $${s.m(c.before)} - ${s.m(c.after)} = ${s.m(x)}$ J: γίνονται θερμότητα και παραμόρφωση.`, `$${s.m(c.before)} - ${s.m(c.after)} = ${s.m(x)}$ J are lost: they turn into heat and bending.`)]; },
    slips: (v, s) => [{ v: crash(v).after, say: s.t('Αυτή είναι η ενέργεια που απομένει μετά.', 'That is the energy left afterwards.') }],
  }),
  goal({
    id: 'crash-stop', lab: 'collision', keep: ['m1', 'm2', 'u1', 'e'], abs: 0.02,
    make: (r) => { const [m1, u1, m2] = r.pick([[1, 4, 2], [2, 3, 3], [3, 2, 4], [2, 5, 4], [2, 4, 4], [3, 4, 6], [2, 2, 1], [5, 2, 4]]); return { m1, u1, m2, u2: (-m1 * u1) / m2, e: 0, ...still }; },
    free: () => ({ u2: 0 }),
    tests: (v) => [crash(v).v1],
    fit: (v) => ({ ...v, u2: (-N(v.m1) * N(v.u1)) / N(v.m2) }),
    ask: (v, s) => s.t(`Τα σώματα κολλάνε όταν συγκρουστούν. Ρυθμίστε την ταχύτητα του δεύτερου ώστε μετά τη σύγκρουση να μείνουν και τα δύο ακίνητα. (m₁ = ${s.n(N(v.m1))} kg, υ₁ = ${s.n(N(v.u1))} m/s, m₂ = ${s.n(N(v.m2))} kg)`, `The bodies stick together when they collide. Set the velocity of the second so that both are at rest afterwards. (m₁ = ${s.n(N(v.m1))} kg, v₁ = ${s.n(N(v.u1))} m/s, m₂ = ${s.n(N(v.m2))} kg)`),
    how: (v, s) => [s.t('Η συνολική ορμή πρέπει να είναι μηδέν:', 'The total momentum has to be zero:'), `$m_1${s.v}_1 + m_2${s.v}_2 = 0 \\Rightarrow ${s.v}_2 = -\\dfrac{${s.m(N(v.m1))} \\cdot ${s.m(N(v.u1))}}{${s.m(N(v.m2))}} = ${s.m(N(v.u2))}$ m/s`],
  }),

  find({
    id: 'fall-time', lab: 'freefall', unit: 's',
    end: (v) => drop(v).flight,
    make: (r) => ({ h: r.pick([5, 20, 45, 80, 125, 180]), v0: 0, m: 1, planet: 'earth', twin: false, ...still }),
    value: (v) => drop(v).flight,
    ask: (v, s) => s.t(`Αφήνουμε ένα σώμα να πέσει από ύψος ${s.n(N(v.h))} m. Σε πόσο χρόνο φτάνει στο έδαφος; (g = 10 m/s², χωρίς αέρα)`, `A body is let go from a height of ${s.n(N(v.h))} m. How long does it take to reach the ground? (g = 10 m/s², no air)`),
    how: (v, s, x) => [`$h = \\frac{1}{2}gt^2 \\Rightarrow t = \\sqrt{\\dfrac{2h}{g}} = \\sqrt{\\dfrac{2 \\cdot ${s.m(N(v.h))}}{10}} = ${s.m(x)}$ s`],
    slips: (v, s) => [
      { v: Math.sqrt(N(v.h) / 10), say: s.t('Από το h = ½gt² βγαίνει t² = 2h/g: λείπει το 2.', 'From h = ½gt² comes t² = 2h/g: the 2 is missing.') },
      { v: (2 * N(v.h)) / 10, say: s.t('Αυτό είναι το t². Μένει η ρίζα.', 'That is t². The root is still to be taken.') },
      { v: N(v.h) / 10, say: s.t('Η ταχύτητα δεν είναι σταθερή: το ύψος είναι ½gt², όχι g·t.', 'The speed is not constant: the height is ½gt², not g·t.') }],
  }),
  find({
    id: 'fall-speed', lab: 'freefall', unit: 'm/s',
    end: (v) => drop(v).flight,
    make: (r) => ({ ...r.pick([{ h: 20, v0: 0 }, { h: 45, v0: 0 }, { h: 80, v0: 0 }, { h: 15, v0: -10 }, { h: 40, v0: -10 }, { h: 25, v0: -20 }, { h: 60, v0: -20 }, { h: 15, v0: 10 }, { h: 25, v0: 20 }]), m: 1, planet: 'earth', twin: false, ...still }),
    value: (v) => drop(v).impact,
    ask: (v, s) => { const u = N(v.v0), n = s.n(Math.abs(u)), h = s.n(N(v.h)); return u === 0
      ? s.t(`Ένα σώμα αφήνεται από ύψος ${h} m. Με ποια ταχύτητα φτάνει στο έδαφος; (g = 10 m/s²)`, `A body is let go from a height of ${h} m. How fast is it when it reaches the ground? (g = 10 m/s²)`)
      : s.t(`Από ύψος ${h} m ρίχνουμε ένα σώμα κατακόρυφα προς τα ${u > 0 ? 'πάνω' : 'κάτω'} με ${n} m/s. Με ποια ταχύτητα (μέτρο) φτάνει στο έδαφος; (g = 10 m/s²)`, `From a height of ${h} m a body is thrown straight ${u > 0 ? 'up' : 'down'} at ${n} m/s. How fast is it when it reaches the ground? (g = 10 m/s²)`); },
    how: (v, s, x) => [
      s.t('Διατήρηση της μηχανικής ενέργειας, από την αρχή ως λίγο πριν το έδαφος:', 'Conservation of mechanical energy, from the start to just before the ground:'),
      `$mgh + \\frac{1}{2}m${s.v}_0^2 = \\frac{1}{2}m${s.v}^2$`,
      `$${s.v} = \\sqrt{${s.v}_0^2 + 2gh} = \\sqrt{${s.m(Math.abs(N(v.v0)))}^2 + 2 \\cdot 10 \\cdot ${s.m(N(v.h))}} = ${s.m(x)}$ m/s`],
    slips: (v, s) => [
      ...(N(v.v0) ? [{ v: Math.sqrt(20 * N(v.h)), say: s.t('Έτσι θα ήταν αν το αφήναμε χωρίς αρχική ταχύτητα.', 'That is as if it were let go with no initial speed.') },
        { v: Math.abs(N(v.v0)) + Math.sqrt(20 * N(v.h)), say: s.t('Οι ταχύτητες δεν προστίθενται έτσι: στις ενέργειες προστίθενται τα τετράγωνα.', 'The speeds do not add up like this: in the energies it is the squares that do.') }] : []),
      { v: Math.sqrt(10 * N(v.h)), say: s.t('Λείπει το 2: είναι υ² = 2gh.', 'The 2 is missing: it is v² = 2gh.') }],
  }),
  goal({
    id: 'fall-height', lab: 'freefall', keep: ['v0', 'planet'],
    end: (v) => drop(v).flight,
    make: (r) => ({ h: r.pick([5, 20, 45, 80, 125, 180]), v0: 0, m: 1, planet: 'earth', twin: false, ...still }),
    free: (v) => ({ h: N(v.h) === 45 ? 20 : 45 }),
    tests: (v) => [drop(v).flight],
    ask: (v, s) => s.t(`Ρυθμίστε το ύψος ώστε το σώμα, που αφήνεται χωρίς αρχική ταχύτητα, να κάνει ακριβώς ${s.n(drop(v).flight)} s ως το έδαφος.`, `Set the height so that the body, let go with no initial speed, takes exactly ${s.n(drop(v).flight)} s to reach the ground.`),
    how: (v, s, t) => [`$h = \\frac{1}{2}gt^2 = \\frac{1}{2} \\cdot 10 \\cdot ${s.m(t)}^2 = ${s.m(N(v.h))}$ m`],
  }),

  find({
    id: 'swing-period', lab: 'pendulum', unit: 's',
    make: (r) => ({ L: r.pick([0.4, 0.5, 0.9, 1, 1.6, 2, 2.5, 3.6, 4]), a: 5, m: r.pick([0.5, 1, 2]), planet: 'earth', curve: 'a', forces: false, ...still }),
    value: (v) => swing(v).small,
    ask: (v, s) => s.t(`Απλό εκκρεμές με νήμα ${s.n(N(v.L))} m και σώμα ${s.n(N(v.m))} kg κάνει μικρές ταλαντώσεις. Πόση είναι η περίοδός του; (g = 10 m/s²)`, `A simple pendulum with a string of ${s.n(N(v.L))} m and a body of ${s.n(N(v.m))} kg makes small swings. What is its period? (g = 10 m/s²)`),
    how: (v, s, x) => [`$T = 2\\pi\\sqrt{\\dfrac{L}{g}} = 2\\pi\\sqrt{\\dfrac{${s.m(N(v.L))}}{10}} = ${s.m(x)}$ s`, s.t('Η μάζα δεν μπαίνει στον τύπο.', 'The mass does not enter the formula.')],
    slips: (v, s) => [
      { v: 2 * Math.PI * Math.sqrt(10 / N(v.L)), say: s.t('Το κλάσμα μπήκε ανάποδα: μέσα στη ρίζα είναι L/g.', 'The fraction is upside down: inside the root it is L/g.') },
      { v: Math.sqrt(N(v.L) / 10), say: s.t('Λείπει το 2π.', 'The 2π is missing.') },
      { v: 1 / swing(v).small, say: s.t('Αυτή είναι η συχνότητα.', 'That is the frequency.') }],
  }),
  find({
    id: 'swing-speed', lab: 'pendulum', unit: 'm/s',
    end: (v) => swing(v).period / 4,
    make: (r) => ({ L: r.pick([0.4, 0.9, 1.6, 2.5, 3.6]), a: 60, m: r.pick([0.5, 1, 2]), planet: 'earth', curve: 'e', forces: false, ...still }),
    value: (v) => swing(v).fastest,
    ask: (v, s) => s.t(`Σώμα κρέμεται από νήμα ${s.n(N(v.L))} m. Το εκτρέπουμε κατά ${s.n(N(v.a))}° και το αφήνουμε. Με ποια ταχύτητα περνά από το χαμηλότερο σημείο; (g = 10 m/s²)`, `A body hangs from a string of ${s.n(N(v.L))} m. It is pulled aside by ${s.n(N(v.a))}° and let go. How fast does it pass the lowest point? (g = 10 m/s²)`),
    how: (v, s, x) => { const h = N(v.L) * (1 - Math.cos(N(v.a) * RAD)); return [
      s.t(`Ξεκινά πιο ψηλά κατά $h = L(1 - ${s.cos}\\theta) = ${s.m(h)}$ m.`, `It starts higher by $h = L(1 - ${s.cos}\\theta) = ${s.m(h)}$ m.`),
      `$mgh = \\frac{1}{2}m${s.v}^2 \\Rightarrow ${s.v} = \\sqrt{2gh} = \\sqrt{2 \\cdot 10 \\cdot ${s.m(h)}} = ${s.m(x)}$ m/s`]; },
    slips: (v, s) => [
      { v: Math.sqrt(20 * N(v.L)), say: s.t('Το σώμα δεν κατεβαίνει όλο το μήκος του νήματος: το ύψος είναι L(1 − συνθ).', 'The body does not come down the whole length of the string: the height is L(1 − cos θ).') },
      { v: 20 * N(v.L) * (1 - Math.cos(N(v.a) * RAD)), say: s.t('Αυτό είναι το υ². Μένει η ρίζα.', 'That is v². The root is still to be taken.') }],
  }),
  goal({
    id: 'pendulum-tune', lab: 'pendulum', keep: ['a', 'planet'],
    make: (r) => ({ L: r.pick([0.4, 0.6, 0.9, 1.6, 2, 2.5, 3.6]), a: 5, m: 1, planet: 'earth', curve: 'a', forces: false, ...still }),
    free: () => ({ L: 1 }),
    tests: (v) => [swing(v).small],
    ask: (v, s) => s.t(`Ρυθμίστε το μήκος του νήματος ώστε το εκκρεμές να έχει περίοδο ${s.n(swing(v).small)} s. (g = 10 m/s²)`, `Set the length of the string so that the pendulum has a period of ${s.n(swing(v).small)} s. (g = 10 m/s²)`),
    how: (v, s, T) => [`$T = 2\\pi\\sqrt{\\dfrac{L}{g}} \\Rightarrow L = \\dfrac{gT^2}{4\\pi^2} = \\dfrac{10 \\cdot ${s.m(T)}^2}{4\\pi^2} \\approx ${s.m(N(v.L))}$ m`],
  }),

  find({
    id: 'spring-period', lab: 'oscillation', unit: 's',
    make: (r) => ({ D: r.step(20, 200, 20), m: r.pick([0.5, 1, 2, 3, 4, 5]), b: 0, A: 0.2, ...still }),
    value: (v) => spring(v).period,
    ask: (v, s) => s.t(`Σώμα ${s.n(N(v.m))} kg ταλαντώνεται χωρίς τριβές σε ελατήριο σταθεράς ${s.n(N(v.D))} N/m. Πόση είναι η περίοδος;`, `A body of ${s.n(N(v.m))} kg oscillates without friction on a spring of ${s.n(N(v.D))} N/m. What is its period?`),
    how: (v, s, x) => [`$T = 2\\pi\\sqrt{\\dfrac{m}{k}} = 2\\pi\\sqrt{\\dfrac{${s.m(N(v.m))}}{${s.m(N(v.D))}}} = ${s.m(x)}$ s`],
    slips: (v, s) => [
      { v: spring(v).omega, say: s.t('Αυτή είναι η γωνιακή συχνότητα ω. Η περίοδος είναι 2π/ω.', 'That is the angular frequency ω. The period is 2π/ω.') },
      { v: 2 * Math.PI * spring(v).omega, say: s.t('Το κλάσμα μπήκε ανάποδα: μέσα στη ρίζα είναι m/k.', 'The fraction is upside down: inside the root it is m/k.') },
      { v: 1 / spring(v).period, say: s.t('Αυτή είναι η συχνότητα.', 'That is the frequency.') }],
  }),
  find({
    id: 'spring-energy', lab: 'oscillation', unit: 'J',
    make: (r) => ({ D: r.step(20, 200, 20), m: r.pick([0.5, 1, 2]), b: 0, A: r.step(0.1, 0.3, 0.05), ...still }),
    value: (v) => spring(v).energy0,
    ask: (v, s) => s.t(`Σώμα σε ελατήριο σταθεράς ${s.n(N(v.D))} N/m ταλαντώνεται με πλάτος ${s.n(N(v.A) * 100)} cm. Πόση είναι η ολική ενέργεια της ταλάντωσης;`, `A body on a spring of ${s.n(N(v.D))} N/m oscillates with an amplitude of ${s.n(N(v.A) * 100)} cm. What is the total energy of the oscillation?`),
    how: (v, s, x) => [`$E = \\frac{1}{2}kA^2 = \\frac{1}{2} \\cdot ${s.m(N(v.D))} \\cdot ${s.m(N(v.A))}^2 = ${s.m(x)}$ J`],
    slips: (v, s) => [{ v: N(v.D) * N(v.A) ** 2, say: s.t('Ξεχάστηκε το ½.', 'The ½ was left out.') }, { v: (N(v.D) * N(v.A)) / 2, say: s.t('Το πλάτος μπαίνει στο τετράγωνο.', 'The amplitude is squared.') }],
  }),
  goal({
    id: 'spring-tune', lab: 'oscillation', keep: ['m', 'b'],
    make: (r) => ({ D: r.step(40, 180, 20), m: r.pick([1, 2, 4]), b: 0, A: 0.2, ...still }),
    free: () => ({ D: 10 }),
    tests: (v) => [spring(v).period],
    ask: (v, s) => s.t(`Το σώμα έχει μάζα ${s.n(N(v.m))} kg. Ρυθμίστε τη σταθερά του ελατηρίου ώστε η περίοδος να είναι ${s.n(spring(v).period)} s.`, `The body has a mass of ${s.n(N(v.m))} kg. Set the spring constant so that the period is ${s.n(spring(v).period)} s.`),
    how: (v, s, T) => [`$T = 2\\pi\\sqrt{\\dfrac{m}{k}} \\Rightarrow k = \\dfrac{4\\pi^2 m}{T^2} = \\dfrac{4\\pi^2 \\cdot ${s.m(N(v.m))}}{${s.m(T)}^2} \\approx ${s.m(N(v.D))}$ N/m`],
  }),

  find({
    id: 'wave-speed', lab: 'waves', unit: 'm/s',
    make: (r) => ({ A: 0.1, f: r.pick([0.4, 0.5, 0.8, 1, 1.6, 2]), L: r.step(1, 6, 0.5), mode: 'one', playing: true, t: 0 }),
    value: (v) => waves(N(v.A), N(v.f), N(v.L)).speed,
    ask: (v, s) => s.t(`Κύμα έχει μήκος κύματος ${s.n(N(v.L))} m και περίοδο ${s.n(1 / N(v.f))} s. Με ποια ταχύτητα διαδίδεται;`, `A wave has a wavelength of ${s.n(N(v.L))} m and a period of ${s.n(1 / N(v.f))} s. How fast does it travel?`),
    how: (v, s, x) => [`$f = \\dfrac{1}{T} = ${s.m(N(v.f))}$ Hz`, `$${s.v} = \\lambda f = ${s.m(N(v.L))} \\cdot ${s.m(N(v.f))} = ${s.m(x)}$ m/s`],
    slips: (v, s) => [{ v: N(v.L) / N(v.f), say: s.t('Πολλαπλασιάσατε με την περίοδο. Η ταχύτητα είναι λ/T.', 'You multiplied by the period. The speed is λ/T.') }],
  }),
  find({
    id: 'wave-nodes', lab: 'waves', unit: 'm',
    make: (r) => ({ A: 0.1, f: r.pick([0.5, 1, 2]), L: r.step(1, 6, 0.5), mode: 'two', playing: true, t: 0 }),
    value: (v) => { const n = waves(N(v.A), N(v.f), N(v.L)).nodes(12); return n[1] - n[0]; },
    ask: (v, s) => s.t(`Σε χορδή τα κύματα διαδίδονται με ${s.n(N(v.L) * N(v.f))} m/s. Σχηματίζεται στάσιμο κύμα συχνότητας ${s.n(N(v.f))} Hz. Πόσο απέχουν δύο διαδοχικοί δεσμοί;`, `Waves travel along a string at ${s.n(N(v.L) * N(v.f))} m/s. A standing wave of ${s.n(N(v.f))} Hz forms. How far apart are two neighbouring nodes?`),
    how: (v, s, x) => [`$\\lambda = \\dfrac{${s.v}}{f} = \\dfrac{${s.m(N(v.L) * N(v.f))}}{${s.m(N(v.f))}} = ${s.m(N(v.L))}$ m`, s.t(`Διαδοχικοί δεσμοί απέχουν $\\dfrac{\\lambda}{2} = ${s.m(x)}$ m.`, `Neighbouring nodes are $\\dfrac{\\lambda}{2} = ${s.m(x)}$ m apart.`)],
    slips: (v, s) => [{ v: N(v.L), say: s.t('Αυτό είναι το μήκος κύματος. Οι δεσμοί απέχουν λ/2.', 'That is the wavelength. Nodes are λ/2 apart.') }, { v: N(v.L) / 4, say: s.t('Τόσο απέχει ένας δεσμός από την επόμενη κοιλία.', 'That is from a node to the next antinode.') }],
  }),
  goal({
    id: 'wave-set', lab: 'waves', keep: ['L'],
    make: (r) => ({ A: 0.1, f: r.step(0.4, 1.8, 0.2), L: r.pick([1.5, 2, 2.5, 3, 4, 5]), mode: 'one', playing: true, t: 0 }),
    free: () => ({ f: 0.1 }),
    tests: (v) => [waves(N(v.A), N(v.f), N(v.L)).speed],
    ask: (v, s) => s.t(`Το μήκος κύματος είναι ${s.n(N(v.L))} m. Ρυθμίστε τη συχνότητα ώστε το κύμα να διαδίδεται με ${s.n(N(v.L) * N(v.f))} m/s.`, `The wavelength is ${s.n(N(v.L))} m. Set the frequency so that the wave travels at ${s.n(N(v.L) * N(v.f))} m/s.`),
    how: (v, s, x) => [`$f = \\dfrac{${s.v}}{\\lambda} = \\dfrac{${s.m(x)}}{${s.m(N(v.L))}} = ${s.m(N(v.f))}$ Hz`],
  }),

  find({
    id: 'light-bends', lab: 'refraction', unit: '°',
    make: (r) => { const [from, to] = r.pick([['air', 'water'], ['air', 'glass'], ['air', 'diamond'], ['water', 'glass'], ['water', 'air'], ['glass', 'water']]); return { from, to, angle: from === 'air' ? r.step(20, 70, 5) : r.step(15, 40, 5) }; },
    value: (v) => refraction(INDEX[String(v.from)], INDEX[String(v.to)], N(v.angle)).out ?? NaN,
    ask: (v, s) => { const [a, b] = [MEDIUM[String(v.from)], MEDIUM[String(v.to)]]; return s.t(`Φως περνά από ${a[0]} (n = ${s.n(INDEX[String(v.from)])}) σε ${b[0]} (n = ${s.n(INDEX[String(v.to)])}) με γωνία πρόσπτωσης ${s.n(N(v.angle))}°. Πόση είναι η γωνία διάθλασης;`, `Light goes from ${a[1]} (n = ${s.n(INDEX[String(v.from)])}) into ${b[1]} (n = ${s.n(INDEX[String(v.to)])}) at an angle of incidence of ${s.n(N(v.angle))}°. What is the angle of refraction?`); },
    how: (v, s, x) => { const a = INDEX[String(v.from)], b = INDEX[String(v.to)], q = `${s.m(N(v.angle))}^\\circ`; return [`$n_1\\,${s.sin}\\theta_1 = n_2\\,${s.sin}\\theta_2 \\Rightarrow ${s.sin}\\theta_2 = \\dfrac{${s.m(a)} \\cdot ${s.sin}${q}}{${s.m(b)}} = ${s.m(Math.sin(x * RAD))}$`, `$\\theta_2 = ${s.m(x)}^\\circ$`]; },
    slips: (v, s) => { const r = refraction(INDEX[String(v.to)], INDEX[String(v.from)], N(v.angle)); return [
      { v: r.out ?? NaN, say: s.t('Οι δείκτες διάθλασης μπήκαν ανάποδα.', 'The refractive indices are the wrong way round.') },
      { v: (INDEX[String(v.from)] / INDEX[String(v.to)]) * N(v.angle), say: s.t('Ανάλογα είναι τα ημίτονα, όχι οι γωνίες.', 'The sines are in proportion, not the angles.') }]; },
  }),
  find({
    id: 'light-critical', lab: 'refraction', unit: '°',
    make: (r) => { const [from, to] = r.pick([['water', 'air'], ['glass', 'air'], ['diamond', 'air'], ['glass', 'water'], ['diamond', 'water'], ['diamond', 'glass']]); return { from, to, angle: 15 }; },
    value: (v) => refraction(INDEX[String(v.from)], INDEX[String(v.to)], 10).critical ?? NaN,
    ask: (v, s) => { const [a, b] = [MEDIUM[String(v.from)], MEDIUM[String(v.to)]]; return s.t(`Φως περνά από ${a[0]} (n = ${s.n(INDEX[String(v.from)])}) σε ${b[0]} (n = ${s.n(INDEX[String(v.to)])}). Πόση είναι η κρίσιμη γωνία, πάνω από την οποία γίνεται ολική ανάκλαση;`, `Light goes from ${a[1]} (n = ${s.n(INDEX[String(v.from)])}) into ${b[1]} (n = ${s.n(INDEX[String(v.to)])}). What is the critical angle, above which all of it is reflected?`); },
    how: (v, s, x) => [s.t('Στην κρίσιμη γωνία η διαθλώμενη είναι στις 90°:', 'At the critical angle the refracted ray is at 90°:'), `$${s.sin}\\theta_c = \\dfrac{n_2}{n_1} = \\dfrac{${s.m(INDEX[String(v.to)])}}{${s.m(INDEX[String(v.from)])}} = ${s.m(Math.sin(x * RAD))} \\Rightarrow \\theta_c = ${s.m(x)}^\\circ$`],
  }),

  find({
    id: 'circle-period', lab: 'circular', unit: 's',
    make: (r) => ({ r: r.pick([0.5, 1, 2, 3, 4, 5, 8]), v: r.pick([2, 4, 5, 8, 10]), m: 1, curve: 'x', velocity: true, force: false, cut: -1, ...still }),
    value: (v) => round(v).period,
    ask: (v, s) => s.t(`Σώμα κάνει ομαλή κυκλική κίνηση ακτίνας ${s.n(N(v.r))} m με ταχύτητα ${s.n(N(v.v))} m/s. Πόση είναι η περίοδος;`, `A body moves uniformly round a circle of radius ${s.n(N(v.r))} m at ${s.n(N(v.v))} m/s. What is its period?`),
    how: (v, s, x) => [
      s.t(`Σε μία περίοδο διανύει ολόκληρο τον κύκλο: $${s.v} = \\dfrac{2\\pi r}{T}$.`, `In one period it covers the whole circle: $${s.v} = \\dfrac{2\\pi r}{T}$.`),
      `$T = \\dfrac{2\\pi r}{${s.v}} = \\dfrac{2\\pi \\cdot ${s.m(N(v.r))}}{${s.m(N(v.v))}} = ${s.m(x)}$ s`],
    slips: (v, s) => [
      { v: round(v).frequency, say: s.t('Αυτή είναι η συχνότητα.', 'That is the frequency.') },
      { v: round(v).omega, say: s.t('Αυτή είναι η γωνιακή ταχύτητα ω. Η περίοδος είναι 2π/ω.', 'That is the angular velocity ω. The period is 2π/ω.') },
      { v: N(v.r) / N(v.v), say: s.t('Λείπει το 2π: το μήκος του κύκλου είναι 2πr.', 'The 2π is missing: the length of the circle is 2πr.') },
      { v: (Math.PI * N(v.r) ** 2) / N(v.v), say: s.t('Το πr² είναι το εμβαδό. Το μήκος του κύκλου είναι 2πr.', 'πr² is the area. The length of the circle is 2πr.') }],
  }),
  find({
    id: 'circle-force', lab: 'circular', unit: 'N',
    make: (r) => ({ r: r.pick([0.5, 1, 2, 4, 5, 10]), v: r.pick([2, 3, 4, 5, 6, 8, 10]), m: r.pick([0.5, 1, 2, 3, 4]), curve: 'v', velocity: true, force: true, cut: -1, ...still }),
    value: (v) => round(v).force,
    ask: (v, s) => s.t(`Σώμα ${s.n(N(v.m))} kg κινείται σε οριζόντιο κύκλο ακτίνας ${s.n(N(v.r))} m με σταθερή ταχύτητα ${s.n(N(v.v))} m/s. Πόση κεντρομόλος δύναμη χρειάζεται;`, `A body of ${s.n(N(v.m))} kg goes round a horizontal circle of radius ${s.n(N(v.r))} m at a steady ${s.n(N(v.v))} m/s. How much centripetal force does it need?`),
    how: (v, s, x) => [`$F = \\dfrac{m${s.v}^2}{r} = \\dfrac{${s.m(N(v.m))} \\cdot ${s.m(N(v.v))}^2}{${s.m(N(v.r))}} = ${s.m(x)}$ N`, s.t('Έχει φορά προς το κέντρο του κύκλου.', 'It points to the centre of the circle.')],
    slips: (v, s) => [
      { v: round(v).a, say: s.t('Αυτή είναι η κεντρομόλος επιτάχυνση. Μένει ο πολλαπλασιασμός με τη μάζα.', 'That is the centripetal acceleration. It is still to be multiplied by the mass.') },
      { v: (N(v.m) * N(v.v)) / N(v.r), say: s.t('Η ταχύτητα μπαίνει στο τετράγωνο.', 'The speed is squared.') },
      { v: N(v.m) * N(v.v) ** 2 * N(v.r), say: s.t('Η ακτίνα μπαίνει στον παρονομαστή.', 'The radius goes in the denominator.') },
      { v: (N(v.m) * N(v.v) ** 2) / (2 * N(v.r)), say: s.t('Το 1/2 ανήκει στην κινητική ενέργεια, όχι εδώ.', 'The 1/2 belongs to the kinetic energy, not here.') }],
  }),
  goal({
    id: 'circle-set', lab: 'circular', keep: ['r', 'm'],
    make: (r) => ({ r: r.pick([1, 2, 4, 5, 8]), v: r.pick([2, 3, 4, 5, 6, 10, 12]), m: r.pick([1, 2, 4]), curve: 'v', velocity: true, force: true, cut: -1, ...still }),
    free: (v) => ({ v: N(v.v) === 8 ? 5 : 8 }),
    tests: (v) => [round(v).force],
    ask: (v, s) => s.t(`Σώμα ${s.n(N(v.m))} kg γυρίζει σε κύκλο ακτίνας ${s.n(N(v.r))} m. Ρυθμίστε την ταχύτητα ώστε η κεντρομόλος δύναμη να είναι ${s.n(round(v).force)} N.`, `A body of ${s.n(N(v.m))} kg goes round a circle of radius ${s.n(N(v.r))} m. Set the speed so that the centripetal force is ${s.n(round(v).force)} N.`),
    how: (v, s, F) => [`$F = \\dfrac{m${s.v}^2}{r} \\Rightarrow ${s.v} = \\sqrt{\\dfrac{F r}{m}} = \\sqrt{\\dfrac{${s.m(F)} \\cdot ${s.m(N(v.r))}}{${s.m(N(v.m))}}} = ${s.m(N(v.v))}$ m/s`],
  }),

  find({
    id: 'orbit-circle', lab: 'orbit', unit: 'km/s',
    make: (r) => ({ h: r.pick([400, 800, 1200, 2000, 5000, 10000, 20000]), v: 7.7, ...still }),
    value: (v) => orbit(N(v.h), 7).circular,
    ask: (v, s) => s.t(`Με ποια ταχύτητα κινείται δορυφόρος σε κυκλική τροχιά, σε ύψος ${s.n(N(v.h))} km από το έδαφος; (GM = 3,986·10¹⁴ N·m²/kg, ακτίνα της Γης 6371 km)`, `How fast does a satellite move on a circular orbit ${s.n(N(v.h))} km above the ground? (GM = 3.986·10¹⁴ N·m²/kg, radius of the Earth 6371 km)`),
    how: (v, s, x) => { const R = EARTH.R + N(v.h) * 1000; return [
      `$r = R + h = ${s.m(R)}$ m`,
      s.t(`Η βαρυτική έλξη είναι η κεντρομόλος: $\\dfrac{GMm}{r^2} = \\dfrac{m${s.v}^2}{r}$, άρα $${s.v} = \\sqrt{\\dfrac{GM}{r}} = ${s.m(x * 1000)}$ m/s $= ${s.m(x)}$ km/s.`, `Gravity is the centripetal force: $\\dfrac{GMm}{r^2} = \\dfrac{m${s.v}^2}{r}$, so $${s.v} = \\sqrt{\\dfrac{GM}{r}} = ${s.m(x * 1000)}$ m/s $= ${s.m(x)}$ km/s.`)]; },
    slips: (v, s) => [
      { v: Math.sqrt(EARTH.GM / (N(v.h) * 1000)) / 1000, say: s.t('Η ακτίνα της τροχιάς μετριέται από το κέντρο της Γης: R + h.', 'The radius of the orbit is measured from the centre of the Earth: R + h.') },
      { v: orbit(N(v.h), 7).escape, say: s.t('Αυτή είναι η ταχύτητα διαφυγής.', 'That is the escape speed.') }],
  }),

  find({
    id: 'charges-field', lab: 'charges', unit: 'N/C',
    make: (r) => { const a = r.step(1, 5, 0.5), b = r.pick([-1, 1]) * r.step(1, 5, 0.5); return { set: `22,20,${a};42,20,${b}`, lines: true, px: 32, py: 20, pick: 0 }; },
    value: (v) => { const e = field(charges(v), N(v.px), N(v.py)).E; return e < 1 ? NaN : e; },
    inside: { q1: charge(0), q2: charge(1) },
    ask: (v, s) => { const [a, b] = charges(v); return s.t(`Δύο σημειακά φορτία, ${s.n(a.q)} μC και ${s.n(b.q)} μC, απέχουν 20 cm. Πόση είναι η ένταση του ηλεκτρικού πεδίου (μέτρο) στο μέσο της απόστασής τους; (k = 9·10⁹ N·m²/C²)`, `Two point charges, ${s.n(a.q)} μC and ${s.n(b.q)} μC, are 20 cm apart. How strong is the electric field halfway between them? (k = 9·10⁹ N·m²/C²)`); },
    how: (v, s, x) => { const [a, b] = charges(v), e = (q: number) => 9e5 * Math.abs(q); return [
      `$E_1 = k\\dfrac{|q_1|}{r^2} = 9 \\cdot 10^9 \\cdot \\dfrac{${s.m(Math.abs(a.q))} \\cdot 10^{-6}}{${s.m(0.1)}^2} = ${s.m(e(a.q))}$ N/C, $E_2 = ${s.m(e(b.q))}$ N/C`,
      a.q * b.q < 0 ? s.t(`Ετερόσημα φορτία: στο μέσο οι εντάσεις έχουν ίδια φορά, άρα $E = E_1 + E_2 = ${s.m(x)}$ N/C.`, `Opposite charges: halfway the two fields point the same way, so $E = E_1 + E_2 = ${s.m(x)}$ N/C.`) : s.t(`Ομόσημα φορτία: στο μέσο οι εντάσεις είναι αντίθετες, άρα $E = |E_1 - E_2| = ${s.m(x)}$ N/C.`, `Charges of the same sign: halfway the two fields point opposite ways, so $E = |E_1 - E_2| = ${s.m(x)}$ N/C.`)]; },
    slips: (v, s) => { const [a, b] = charges(v); return [
      { v: 9e5 * Math.abs(a.q + b.q), say: s.t('Οι εντάσεις είναι διανύσματα: σχεδιάστε τη φορά της καθεμιάς στο μέσο.', 'Fields are vectors: draw which way each one points halfway.') },
      { v: 9e5 * Math.abs(a.q - b.q) / 4, say: s.t('Το μέσο απέχει 10 cm από κάθε φορτίο, όχι 20.', 'The middle is 10 cm from each charge, not 20.') }]; },
  }),
  find({
    id: 'charges-potential', lab: 'charges', unit: 'V',
    make: (r) => { const a = r.step(1, 5, 0.5), b = r.pick([-1, 1]) * r.step(1, 5, 0.5); return { set: `22,20,${a};42,20,${b}`, lines: true, px: 32, py: 20, pick: 0 }; },
    value: (v) => { const p = field(charges(v), N(v.px), N(v.py)).V; return Math.abs(p) < 1 ? NaN : p; },
    inside: { q1: charge(0), q2: charge(1) },
    ask: (v, s) => { const [a, b] = charges(v); return s.t(`Δύο σημειακά φορτία, ${s.n(a.q)} μC και ${s.n(b.q)} μC, απέχουν 20 cm. Πόσο είναι το δυναμικό στο μέσο της απόστασής τους; (k = 9·10⁹ N·m²/C²)`, `Two point charges, ${s.n(a.q)} μC and ${s.n(b.q)} μC, are 20 cm apart. What is the potential halfway between them? (k = 9·10⁹ N·m²/C²)`); },
    how: (v, s, x) => { const [a, b] = charges(v); return [s.t('Το δυναμικό είναι μονόμετρο: προστίθεται με το πρόσημό του.', 'Potential is a number, not a vector: it adds up with its sign.'), `$V = k\\dfrac{q_1}{r} + k\\dfrac{q_2}{r} = 9 \\cdot 10^9 \\cdot \\dfrac{(${s.m(a.q)} ${b.q < 0 ? '-' : '+'} ${s.m(Math.abs(b.q))}) \\cdot 10^{-6}}{${s.m(0.1)}} = ${s.m(x)}$ V`]; },
    slips: (v, s) => { const [a, b] = charges(v); return [{ v: 9e4 * (Math.abs(a.q) + Math.abs(b.q)), say: s.t('Το αρνητικό φορτίο δίνει αρνητικό δυναμικό.', 'The negative charge gives a negative potential.') }]; },
  }),

  find({
    id: 'magnet-radius', lab: 'magnetic', unit: 'm',
    make: (r) => ({ plus: r.pick([true, false]), into: r.pick([true, false]), q: r.pick([1, 2, 4, 5]), m: r.int(1, 8), v: r.step(50, 300, 50), B: r.pick([0.5, 0.8, 1, 1.5, 2]), ...still }),
    value: (v) => magnet(v).radius,
    ask: (v, s) => s.t(`Φορτίο ${s.n(N(v.q))} μC με μάζα ${s.n(N(v.m))} μg μπαίνει κάθετα σε ομογενές μαγνητικό πεδίο ${s.n(N(v.B))} T με ταχύτητα ${s.n(N(v.v))} m/s. Πόση είναι η ακτίνα της κυκλικής τροχιάς;`, `A charge of ${s.n(N(v.q))} μC with a mass of ${s.n(N(v.m))} μg enters a uniform magnetic field of ${s.n(N(v.B))} T at right angles, at ${s.n(N(v.v))} m/s. What is the radius of its circle?`),
    how: (v, s, x) => [s.t(`Η μαγνητική δύναμη είναι η κεντρομόλος: $B|q|${s.v} = \\dfrac{m${s.v}^2}{R}$`, `The magnetic force is the centripetal force: $B|q|${s.v} = \\dfrac{m${s.v}^2}{R}$`), `$R = \\dfrac{m${s.v}}{B|q|} = \\dfrac{${s.m(N(v.m))} \\cdot 10^{-9} \\cdot ${s.m(N(v.v))}}{${s.m(N(v.B))} \\cdot ${s.m(N(v.q))} \\cdot 10^{-6}} = ${s.m(x)}$ m`],
  }),
  goal({
    id: 'magnet-set', lab: 'magnetic', keep: ['q', 'm', 'v'],
    make: (r) => ({ plus: true, into: true, q: 2, m: r.pick([2, 4, 6]), v: r.pick([100, 200]), B: r.step(0.4, 1.8, 0.2), ...still }),
    free: () => ({ B: 0.1 }),
    tests: (v) => [magnet(v).radius],
    ask: (v, s) => s.t(`Φορτίο ${s.n(N(v.q))} μC, μάζας ${s.n(N(v.m))} μg, κινείται με ${s.n(N(v.v))} m/s. Ρυθμίστε το μαγνητικό πεδίο ώστε να κάνει κύκλο ακτίνας ${s.n(magnet(v).radius)} m.`, `A charge of ${s.n(N(v.q))} μC with a mass of ${s.n(N(v.m))} μg moves at ${s.n(N(v.v))} m/s. Set the magnetic field so that it goes round a circle of radius ${s.n(magnet(v).radius)} m.`),
    how: (v, s, R) => [`$B = \\dfrac{m${s.v}}{|q|R} = \\dfrac{${s.m(N(v.m))} \\cdot 10^{-9} \\cdot ${s.m(N(v.v))}}{${s.m(N(v.q))} \\cdot 10^{-6} \\cdot ${s.m(R)}} = ${s.m(N(v.B))}$ T`],
  }),

  find({
    id: 'coil-voltage', lab: 'induction', unit: 'V',
    make: (r) => ({ N: r.step(50, 400, 50), B: r.step(0.2, 1.4, 0.2), A: r.step(100, 500, 50), f: r.pick([0.5, 1, 2, 3]), R: 10, playing: true, t: 0 }),
    value: (v) => coil(v).V,
    ask: (v, s) => s.t(`Πλαίσιο με ${s.n(N(v.N))} σπείρες, εμβαδού ${s.n(N(v.A))} cm², στρέφεται σε πεδίο ${s.n(N(v.B))} T με συχνότητα ${s.n(N(v.f))} Hz. Πόσο είναι το πλάτος της εναλλασσόμενης τάσης;`, `A coil of ${s.n(N(v.N))} turns and ${s.n(N(v.A))} cm² spins in a field of ${s.n(N(v.B))} T at ${s.n(N(v.f))} Hz. What is the amplitude of its alternating voltage?`),
    how: (v, s, x) => [`$\\omega = 2\\pi f = ${s.m(coil(v).w)}$ rad/s, $A = ${s.m(N(v.A) * 1e-4)}\\ \\mathrm{m^2}$`, `$V = N\\omega BA = ${s.m(N(v.N))} \\cdot ${s.m(coil(v).w)} \\cdot ${s.m(N(v.B))} \\cdot ${s.m(N(v.A) * 1e-4)} = ${s.m(x)}$ V`],
    slips: (v, s) => [{ v: coil(v).V / (2 * Math.PI), say: s.t('Στον τύπο μπαίνει η γωνιακή ταχύτητα ω = 2πf, όχι η συχνότητα.', 'The formula takes the angular speed ω = 2πf, not the frequency.') }, { v: coil(v).Vrms, say: s.t('Αυτή είναι η ενεργός τάση. Ζητείται το πλάτος.', 'That is the effective voltage. The amplitude is asked.') }],
  }),

  find({
    id: 'roll-down', lab: 'rolling', unit: 'm/s²',
    make: (r) => ({ angle: r.pick([10, 15, 20, 25, 30]), L: r.int(2, 9), body: r.pick(['sphere', 'disc', 'ring']), ...still }),
    value: (v) => rolls(v).a,
    ask: (v, s) => { const b = BODY[String(v.body)], k = { sphere: '2/5·', disc: '½·', ring: '' }[String(v.body)]; return s.t(`${b[0]} κυλά χωρίς να ολισθαίνει σε κεκλιμένο επίπεδο ${s.n(N(v.angle))}°. Πόση είναι η επιτάχυνση του κέντρου μάζας; (I = ${k}mR², g = 10 m/s²)`, `A ${b[1]} rolls without slipping down a slope of ${s.n(N(v.angle))}°. What is the acceleration of its centre of mass? (I = ${k}mR², g = 10 m/s²)`); },
    how: (v, s, x) => { const f = `${s.m(N(v.angle))}^\\circ`, k = BODY[String(v.body)][2]; return [
      `$mg\\,${s.sin}${f} - ${s.t('T', 'f')} = ma$, $${s.t('T', 'f')}R = I\\dfrac{a}{R}$`,
      `$a = \\dfrac{g\\,${s.sin}${f}}{1 + ${k}} = ${s.m(x)}\\ \\mathrm{m/s^2}$`]; },
    slips: (v, s) => [{ v: 10 * Math.sin(N(v.angle) * RAD), say: s.t('Τόση θα ήταν αν γλιστρούσε χωρίς τριβή. Εδώ μέρος της δύναμης το στρέφει.', 'That is for sliding without friction. Here part of the force makes it turn.') }],
  }),
  find({
    id: 'roll-speed', lab: 'rolling', unit: 'm/s',
    make: (r) => ({ angle: 30, L: r.int(2, 10), body: r.pick(['sphere', 'disc', 'ring']), ...still }),
    value: (v) => rolls(v).speed,
    ask: (v, s) => { const b = BODY[String(v.body)], k = { sphere: '2/5·', disc: '½·', ring: '' }[String(v.body)]; return s.t(`${b[0]} αφήνεται να κυλήσει χωρίς ολίσθηση σε κεκλιμένο επίπεδο 30° και μήκους ${s.n(N(v.L))} m. Με ποια ταχύτητα φτάνει κάτω; (I = ${k}mR², g = 10 m/s²)`, `A ${b[1]} is let go and rolls without slipping down a slope of 30° that is ${s.n(N(v.L))} m long. How fast is it at the bottom? (I = ${k}mR², g = 10 m/s²)`); },
    how: (v, s, x) => { const h = N(v.L) / 2, k = BODY[String(v.body)][2]; return [`$h = L\\,${s.sin}30^\\circ = ${s.m(h)}$ m`, `$mgh = \\frac{1}{2}m${s.v}^2 + \\frac{1}{2}I\\omega^2 = \\frac{1}{2}m${s.v}^2\\left(1 + ${k}\\right)$`, `$${s.v} = ${s.m(x)}$ m/s`]; },
    slips: (v, s) => [{ v: Math.sqrt(10 * N(v.L)), say: s.t('Λείπει η κινητική ενέργεια της περιστροφής.', 'The kinetic energy of turning is missing.') }],
  }),

  find({
    id: 'photo-energy', lab: 'photoelectric', unit: 'eV',
    make: (r) => { const m = r.pick(METALS); return { metal: m.id, l: r.step(150, Math.min(500, Math.floor((1240 / m.work) * 0.09) * 10), 10), I: 5, U: 0, playing: true, t: 0 }; },
    value: (v) => light(v).K,
    ask: (v, s) => s.t(`Ακτινοβολία μήκους κύματος ${s.n(N(v.l))} nm πέφτει σε ${metal(v).symbol}, με έργο εξαγωγής ${s.n(metal(v).work)} eV. Πόση είναι η μέγιστη κινητική ενέργεια των ηλεκτρονίων που βγαίνουν; (hc = 1240 eV·nm)`, `Light of ${s.n(N(v.l))} nm falls on ${metal(v).symbol}, whose work function is ${s.n(metal(v).work)} eV. What is the greatest kinetic energy of the electrons that come out? (hc = 1240 eV·nm)`),
    how: (v, s, x) => [`$E = \\dfrac{hc}{\\lambda} = \\dfrac{1240}{${s.m(N(v.l))}} = ${s.m(light(v).photon)}$ eV`, `$K = E - \\varphi = ${s.m(light(v).photon)} - ${s.m(metal(v).work)} = ${s.m(x)}$ eV`],
    slips: (v, s) => [{ v: light(v).photon, say: s.t('Αυτή είναι η ενέργεια του φωτονίου. Αφαιρέστε το έργο εξαγωγής.', 'That is the energy of the photon. Take the work function away.') }],
  }),
  goal({
    id: 'photo-set', lab: 'photoelectric', keep: ['metal'],
    make: (r) => { const m = r.pick(METALS.slice(0, 3)); return { metal: m.id, l: Math.round(1240 / (m.work + r.pick([0.5, 1, 1.5, 2]))), I: 5, U: 0, playing: true, t: 0 }; },
    free: () => ({ l: 700 }),
    tests: (v) => [light(v).K],
    ask: (v, s) => s.t(`Το μέταλλο έχει έργο εξαγωγής ${s.n(metal(v).work)} eV. Ρυθμίστε το μήκος κύματος ώστε τα ηλεκτρόνια να βγαίνουν με μέγιστη κινητική ενέργεια ${s.n(light(v).K)} eV. (hc = 1240 eV·nm)`, `The metal has a work function of ${s.n(metal(v).work)} eV. Set the wavelength so that electrons come out with at most ${s.n(light(v).K)} eV of kinetic energy. (hc = 1240 eV·nm)`),
    how: (v, s, K) => [`$\\lambda = \\dfrac{hc}{\\varphi + K} = \\dfrac{1240}{${s.m(metal(v).work)} + ${s.m(K)}} = ${s.m(N(v.l))}$ nm`],
  }),

  find({
    id: 'doppler-ahead', lab: 'doppler', unit: 'Hz', tol: 0.01,
    make: (r) => ({ f: r.pick([400, 500, 600, 680, 800, 1000]), vs: r.pick([20, 30, 34, 40, 60, 68, 90]), vo: 0, ...still }),
    value: (v) => doppler(N(v.f), N(v.vs), 0),
    ask: (v, s) => s.t(`Πηγή ήχου ${s.n(N(v.f))} Hz πλησιάζει ακίνητο παρατηρητή με ${s.n(N(v.vs))} m/s. Ποια συχνότητα ακούει; (ταχύτητα του ήχου 340 m/s)`, `A source of ${s.n(N(v.f))} Hz comes towards a listener at rest at ${s.n(N(v.vs))} m/s. What frequency does the listener hear? (speed of sound 340 m/s)`),
    how: (v, s, x) => [`$f_A = \\dfrac{${s.v}${s.t('_{\\text{ηχ}}', '')}}{${s.v}${s.t('_{\\text{ηχ}}', '')} - ${s.v}_s} f_s = \\dfrac{340}{340 - ${s.m(N(v.vs))}} \\cdot ${s.m(N(v.f))} = ${s.m(x)}$ Hz`],
    slips: (v, s) => [
      { v: doppler(N(v.f), -N(v.vs), 0), say: s.t('Αυτό ακούει όταν η πηγή απομακρύνεται.', 'That is heard when the source moves away.') },
      { v: (N(v.f) * (340 + N(v.vs))) / 340, say: s.t('Αυτό ισχύει όταν κινείται ο παρατηρητής. Εδώ κινείται η πηγή.', 'That is for a moving listener. Here the source moves.') }],
  }),
  goal({
    id: 'doppler-set', lab: 'doppler', keep: ['f', 'vo'], tol: 0.004,
    make: (r) => ({ f: r.pick([500, 600, 800]), vs: r.step(40, 160, 20), vo: 0, ...still }),
    free: () => ({ vs: 0 }),
    tests: (v) => [doppler(N(v.f), N(v.vs), 0)],
    ask: (v, s) => s.t(`Η πηγή εκπέμπει ${s.n(N(v.f))} Hz και ο παρατηρητής είναι ακίνητος. Ρυθμίστε την ταχύτητα της πηγής ώστε εκείνος που είναι μπροστά της να ακούει ${s.n(Math.round(doppler(N(v.f), N(v.vs), 0)))} Hz.`, `The source gives out ${s.n(N(v.f))} Hz and the listener is at rest. Set the speed of the source so that whoever is ahead of it hears ${s.n(Math.round(doppler(N(v.f), N(v.vs), 0)))} Hz.`),
    how: (v, s, x) => [`$${s.v}_s = 340\\left(1 - \\dfrac{f_s}{f_A}\\right) = 340\\left(1 - \\dfrac{${s.m(N(v.f))}}{${s.m(Math.round(x))}}\\right) \\approx ${s.m(N(v.vs))}$ m/s`],
  }),

  find({
    id: 'carnot-share', lab: 'carnot', unit: '%',
    make: (r) => ({ Th: r.step(400, 900, 50), Tc: r.pick([200, 250, 300, 320]), ratio: 2.5, n: 1, ...still }),
    value: (v) => engine(v).e * 100,
    ask: (v, s) => s.t(`Μηχανή Carnot λειτουργεί ανάμεσα σε δεξαμενές ${s.n(N(v.Th) - 273)} °C και ${s.n(N(v.Tc) - 273)} °C. Πόση είναι η απόδοσή της, επί τοις εκατό;`, `A Carnot engine works between reservoirs at ${s.n(N(v.Th) - 273)} °C and ${s.n(N(v.Tc) - 273)} °C. What is its efficiency, in per cent?`),
    how: (v, s, x) => [s.t(`Σε kelvin: $T_h = ${s.m(N(v.Th))}$ K, $T_c = ${s.m(N(v.Tc))}$ K.`, `In kelvin: $T_h = ${s.m(N(v.Th))}$ K, $T_c = ${s.m(N(v.Tc))}$ K.`), `$e = 1 - \\dfrac{T_c}{T_h} = 1 - \\dfrac{${s.m(N(v.Tc))}}{${s.m(N(v.Th))}} = ${s.m(x / 100)} = ${s.m(x)}\\%$`],
    slips: (v, s) => [
      { v: 100 * (1 - (N(v.Tc) - 273) / (N(v.Th) - 273)), say: s.t('Οι θερμοκρασίες πρέπει να είναι σε K.', 'The temperatures have to be in K.') },
      { v: 100 * (N(v.Tc) / N(v.Th)), say: s.t('Αυτό είναι το ποσοστό που χάνεται στην ψυχρή δεξαμενή.', 'That is the share lost to the cold reservoir.') }],
  }),
  find({
    id: 'carnot-work', lab: 'carnot', unit: 'J',
    make: (r) => ({ Th: r.step(400, 900, 100), Tc: r.pick([200, 250, 300]), ratio: r.pick([1.5, 2, 2.5, 3]), n: r.pick([0.5, 1, 2]), ...still }),
    value: (v) => engine(v).W,
    ask: (v, s) => s.t(`Μηχανή Carnot λειτουργεί ανάμεσα στους ${s.n(N(v.Th))} K και ${s.n(N(v.Tc))} K. Σε κάθε κύκλο απορροφά ${s.n(Math.round(engine(v).Qh))} J από τη θερμή δεξαμενή. Πόσο έργο δίνει σε κάθε κύκλο;`, `A Carnot engine works between ${s.n(N(v.Th))} K and ${s.n(N(v.Tc))} K. In each cycle it takes ${s.n(Math.round(engine(v).Qh))} J from the hot reservoir. How much work does it give in each cycle?`),
    how: (v, s, x) => { const c = engine(v); return [`$e = 1 - \\dfrac{T_c}{T_h} = ${s.m(c.e)}$`, `$W = e \\cdot Q_h = ${s.m(c.e)} \\cdot ${s.m(Math.round(c.Qh))} = ${s.m(x)}$ J`]; },
    slips: (v, s) => [{ v: engine(v).Qc, say: s.t('Αυτή είναι η θερμότητα που αποβάλλεται.', 'That is the heat given away.') }],
  }),
];

/* ---------- Chemistry ---------- */

const ELEMENTS = [
  { p: 6, n: 8, e: 6, sym: 'C' }, { p: 7, n: 7, e: 7, sym: 'N' }, { p: 8, n: 8, e: 10, sym: 'O', q: '2−' }, { p: 9, n: 10, e: 10, sym: 'F', q: '−' }, { p: 11, n: 12, e: 10, sym: 'Na', q: '+' }, { p: 12, n: 12, e: 10, sym: 'Mg', q: '2+' },
  { p: 13, n: 14, e: 10, sym: 'Al', q: '3+' }, { p: 15, n: 16, e: 15, sym: 'P' }, { p: 16, n: 16, e: 18, sym: 'S', q: '2−' }, { p: 17, n: 18, e: 18, sym: 'Cl', q: '−' }, { p: 19, n: 20, e: 18, sym: 'K', q: '+' }, { p: 20, n: 20, e: 18, sym: 'Ca', q: '2+' },
];
const element = (v: V) => ELEMENTS.find((x) => x.p === N(v.p))!;
const acid = (v: V) => ({ acid: v.acid === 'strong' ? 'strong' as const : 'weak' as const, ca: N(v.ca), va: N(v.va), cb: 0.1, ka: 10 ** -N(v.pka) });
const salt = (v: V) => SOLUTES.find((x) => x.id === v.salt)!;
const heat = (v: V) => { const x = salt(v); return calorimeter(x.dH, x.M, N(v.g), N(v.w), N(v.T0)); };
/** NH4NO3 as it is written. */
const low = (f: string) => f.replace(/\d/g, (d) => '₀₁₂₃₄₅₆₇₈₉'[Number(d)]);
const amount = (v: V) => { const r = REACTIONS[0]; return equilibrium(r, [N(v.n1), N(v.n2), 0], N(v.V), KS[N(v.k)]); };
const flask = (v: V) => phWork('acid', 10 ** -N(v.pk), { what: v.a as 'weak', c: N(v.ca), v: N(v.va) / 1000 }, { what: v.b as 'base', c: N(v.cb), v: N(v.vb) / 1000 });
const pHnear = { tol: 0, abs: 0.06, places: 2 };
const FAMILY: Array<[Family, string, string]> = [['alkane', 'C', 'H'], ['alkene', 'C', 'H'], ['alcohol', 'C', 'H'], ['acid', 'C', 'H']];

const CHEMISTRY: Template[] = [
  find({
    id: 'atom-neutrons', lab: 'atom', tol: 0,
    make: (r) => { const x = r.pick(ELEMENTS); return { p: x.p, n: x.n, e: x.p }; },
    value: (v) => N(v.n),
    cover: () => ({ n: 0 }),
    fit: (v, s) => (element(v) ? v : s.t('Ο συνδυασμός αυτός δεν είναι άτομο ή ιόν της άσκησης.', 'That is not one of the atoms or ions of this exercise.')),
    ask: (v, s) => s.t(`Άτομο ${element(v).sym} έχει ατομικό αριθμό ${v.p} και μαζικό αριθμό ${N(v.p) + N(v.n)}. Πόσα νετρόνια έχει;`, `An atom of ${element(v).sym} has the atomic number ${v.p} and the mass number ${N(v.p) + N(v.n)}. How many neutrons does it have?`),
    how: (v, _s, x) => [`$N = A - Z = ${N(v.p) + N(v.n)} - ${v.p} = ${x}$`],
    slips: (v, s) => [{ v: 2 * N(v.p) + N(v.n), say: s.t('Ο μαζικός αριθμός έχει ήδη μέσα τα πρωτόνια: αφαιρέστε τα.', 'The mass number already counts the protons: take them away.') }],
  }),
  find({
    id: 'atom-ion', lab: 'atom', tol: 0,
    make: (r) => { const x = r.pick(ELEMENTS.filter((q) => q.q)); return { p: x.p, n: x.n, e: x.e }; },
    value: (v) => N(v.e),
    cover: (v) => ({ e: N(v.p) }),
    fit: (v, s) => (element(v) ? v : s.t('Ο συνδυασμός αυτός δεν είναι άτομο ή ιόν της άσκησης.', 'That is not one of the atoms or ions of this exercise.')),
    ask: (v, s) => { const x = element(v); return s.t(`Πόσα ηλεκτρόνια έχει το ιόν ${x.sym} με φορτίο ${x.q}; (ατομικός αριθμός ${x.p})`, `How many electrons does the ion of ${x.sym} with a charge of ${x.q} have? (atomic number ${x.p})`); },
    how: (v, s, x) => { const q = N(v.p) - x; return [s.t(`Το ουδέτερο άτομο έχει ${v.p}. ${q > 0 ? 'Θετικό φορτίο: έχασε' : 'Αρνητικό φορτίο: πήρε'} ${Math.abs(q)}, άρα έχει ${x}.`, `The neutral atom has ${v.p}. ${q > 0 ? 'A positive charge: it lost' : 'A negative charge: it gained'} ${Math.abs(q)}, so it has ${x}.`)]; },
    slips: (v, s) => [
      { v: 2 * N(v.p) - N(v.e), say: s.t('Θετικό φορτίο σημαίνει λιγότερα ηλεκτρόνια, αρνητικό περισσότερα.', 'A positive charge means fewer electrons, a negative one more.') },
      { v: N(v.p), say: s.t('Τόσα έχει το ουδέτερο άτομο.', 'That is the neutral atom.') }],
  }),

  find({
    id: 'rate-start', lab: 'rate', unit: 'mol/(L·s)',
    make: (r) => ({ T: 298, c: r.step(0.2, 2, 0.1), cat: false, ...still }),
    value: (v) => reactionRate(N(v.c), N(v.T), 60).rate(0),
    ask: (v, s) => s.t(`Η αντίδραση Α → Β είναι πρώτης τάξης με k = 0,05 s⁻¹. Η αρχική συγκέντρωση του Α είναι ${s.n(N(v.c))} mol/L. Πόση είναι η αρχική ταχύτητα;`, `The reaction A → B is first order with k = 0.05 s⁻¹. The starting concentration of A is ${s.n(N(v.c))} mol/L. What is the starting rate?`),
    how: (v, s, x) => [`$${s.v} = k[A] = ${s.m(0.05)} \\cdot ${s.m(N(v.c))} = ${s.m(x)}\\ \\mathrm{mol/(L \\cdot s)}$`],
  }),

  find({
    id: 'titration-volume', lab: 'titration', unit: 'mL',
    make: (r) => ({ acid: r.pick(['weak', 'strong']), ca: r.step(0.05, 0.18, 0.01), va: 25, pka: 4.8, ind: 'ph', vb: 0 }),
    value: (v) => equivalenceVolume(acid(v)),
    ask: (v, s) => s.t(`Ογκομετρούμε 25 mL ${v.acid === 'weak' ? 'ασθενούς' : 'ισχυρού'} μονοπρωτικού οξέος ${s.n(N(v.ca))} M με NaOH 0,1 M. Πόσα mL χρειάζονται ως το ισοδύναμο σημείο;`, `25 mL of a ${v.acid} acid with one proton, ${s.n(N(v.ca))} M, are titrated with NaOH 0.1 M. How many mL are needed to reach the equivalence point?`),
    how: (v, s, x) => [`$n_{\\text{${s.t('οξέος', 'acid')}}} = n_{\\mathrm{NaOH}}$`, `$V = \\dfrac{c_1V_1}{c_2} = \\dfrac{${s.m(N(v.ca))} \\cdot 25}{${s.m(0.1)}} = ${s.m(x)}$ mL`, ...(v.acid === 'weak' ? [s.t('Είτε ισχυρό είτε ασθενές το οξύ, ο όγκος είναι ίδιος.', 'Strong acid or weak, the volume is the same.')] : [])],
    slips: (v, s) => [{ v: 25 + equivalenceVolume(acid(v)), say: s.t('Αυτός είναι ο όγκος όλου του διαλύματος στο τέλος.', 'That is the volume of the whole solution at the end.') }, { v: (25 * 0.1) / N(v.ca), say: s.t('Οι συγκεντρώσεις μπήκαν ανάποδα.', 'The concentrations are the wrong way round.') }],
  }),
  find({
    id: 'titration-half', lab: 'titration', ...pHnear,
    make: (r) => { const ca = r.pick([0.08, 0.1, 0.12, 0.16]); return { acid: 'weak', ca, va: 25, pka: r.step(4, 6, 0.2), ind: 'ph', vb: (ca * 25) / 0.1 / 2 }; },
    value: (v) => titrationPh(acid(v), N(v.vb)),
    fit: (v) => ({ ...v, vb: (N(v.ca) * 25) / 0.1 / 2 }),
    ask: (v, s) => s.t(`Ογκομετρούμε 25 mL ασθενούς οξέος ${s.n(N(v.ca))} M (pKa = ${s.n(N(v.pka))}) με NaOH 0,1 M. Πόσο είναι το pH όταν έχουν προστεθεί ${s.n(N(v.vb))} mL;`, `25 mL of a weak acid, ${s.n(N(v.ca))} M (pKa = ${s.n(N(v.pka))}), are titrated with NaOH 0.1 M. What is the pH once ${s.n(N(v.vb))} mL have been added?`),
    how: (v, s, x) => [s.t(`Το ισοδύναμο σημείο είναι στα ${s.n(2 * N(v.vb))} mL: είμαστε στη μέση.`, `The equivalence point is at ${s.n(2 * N(v.vb))} mL: this is half way.`), s.t(`Το μισό οξύ έγινε αλάτι, $[HA] = [A^-]$, άρα $\\mathrm{pH} = \\mathrm{p}K_a \\approx ${s.m(Number(x.toFixed(2)))}$.`, `Half the acid has become salt, $[HA] = [A^-]$, so $\\mathrm{pH} = \\mathrm{p}K_a \\approx ${s.m(Number(x.toFixed(2)))}$.`)],
    slips: (_v, s) => [{ v: 7, say: s.t('pH 7 έχουμε στο ισοδύναμο σημείο ισχυρού οξέος με ισχυρή βάση, όχι εδώ.', 'pH 7 is the equivalence point of a strong acid with a strong base, not this.') }],
  }),

  find({
    id: 'solution-dilute', lab: 'solution', unit: 'M',
    make: (r) => ({ mode: 'dilute', c1: r.step(0.4, 4, 0.2), v1: r.step(50, 300, 50), w: r.step(50, 400, 50), c2: 0.5, v2: 200 }),
    value: (v) => dilute(N(v.c1), N(v.v1), N(v.w)).c2,
    ask: (v, s) => s.t(`Σε ${s.n(N(v.v1))} mL διαλύματος ${s.n(N(v.c1))} M προσθέτουμε ${s.n(N(v.w))} mL νερό. Πόση γίνεται η συγκέντρωση;`, `${s.n(N(v.w))} mL of water are added to ${s.n(N(v.v1))} mL of a ${s.n(N(v.c1))} M solution. What is the concentration now?`),
    how: (v, s, x) => [s.t('Τα mol δεν αλλάζουν:', 'The moles do not change:'), `$c_2 = \\dfrac{c_1V_1}{V_1 + V_{\\text{${s.t('νερού', 'water')}}}} = \\dfrac{${s.m(N(v.c1))} \\cdot ${s.m(N(v.v1))}}{${s.m(N(v.v1) + N(v.w))}} = ${s.m(x)}$ M`],
    slips: (v, s) => [{ v: (N(v.c1) * N(v.v1)) / N(v.w), say: s.t('Ο τελικός όγκος είναι του διαλύματος μαζί με το νερό.', 'The final volume is the solution and the water together.') }],
  }),
  find({
    id: 'solution-mix', lab: 'solution', unit: 'M',
    make: (r) => ({ mode: 'mix', c1: r.step(0.5, 4, 0.5), v1: r.step(100, 400, 100), w: 100, c2: r.step(0.2, 3, 0.2), v2: r.step(100, 400, 50) }),
    value: (v) => mix(N(v.c1), N(v.v1), N(v.c2), N(v.v2)).c,
    ask: (v, s) => s.t(`Αναμειγνύουμε ${s.n(N(v.v1))} mL διαλύματος ${s.n(N(v.c1))} M με ${s.n(N(v.v2))} mL διαλύματος ${s.n(N(v.c2))} M της ίδιας ουσίας. Πόση είναι η τελική συγκέντρωση;`, `${s.n(N(v.v1))} mL of a ${s.n(N(v.c1))} M solution are mixed with ${s.n(N(v.v2))} mL of a ${s.n(N(v.c2))} M solution of the same substance. What is the final concentration?`),
    how: (v, s, x) => [`$c = \\dfrac{c_1V_1 + c_2V_2}{V_1 + V_2} = \\dfrac{${s.m(N(v.c1))} \\cdot ${s.m(N(v.v1))} + ${s.m(N(v.c2))} \\cdot ${s.m(N(v.v2))}}{${s.m(N(v.v1) + N(v.v2))}} = ${s.m(x)}$ M`],
    slips: (v, s) => [{ v: (N(v.c1) + N(v.c2)) / 2, say: s.t('Ο μέσος όρος ισχύει μόνο για ίσους όγκους.', 'The plain average holds only for equal volumes.') }, { v: N(v.c1) + N(v.c2), say: s.t('Οι συγκεντρώσεις δεν προστίθενται. Προστίθενται τα mol.', 'Concentrations do not add up. Moles do.') }],
  }),
  goal({
    id: 'solution-set', lab: 'solution', keep: ['mode', 'c1', 'v1'],
    make: (r) => ({ mode: 'dilute', c1: r.step(1, 4, 0.5), v1: r.pick([50, 100, 200]), w: r.step(50, 400, 50), c2: 0.5, v2: 200 }),
    free: () => ({ w: 0 }),
    tests: (v) => [dilute(N(v.c1), N(v.v1), N(v.w)).c2],
    ask: (v, s) => s.t(`Έχουμε ${s.n(N(v.v1))} mL διαλύματος ${s.n(N(v.c1))} M. Προσθέστε όσο νερό χρειάζεται για να γίνει ${s.n(dilute(N(v.c1), N(v.v1), N(v.w)).c2)} M.`, `There are ${s.n(N(v.v1))} mL of a ${s.n(N(v.c1))} M solution. Add as much water as it takes to make it ${s.n(dilute(N(v.c1), N(v.v1), N(v.w)).c2)} M.`),
    how: (v, s, c) => [`$V_2 = \\dfrac{c_1V_1}{c_2} = \\dfrac{${s.m(N(v.c1))} \\cdot ${s.m(N(v.v1))}}{${s.m(c)}} = ${s.m(N(v.v1) + N(v.w))}$ mL`, s.t(`Άρα χρειάζονται $${s.m(N(v.v1) + N(v.w))} - ${s.m(N(v.v1))} = ${s.m(N(v.w))}$ mL νερό.`, `So it takes $${s.m(N(v.v1) + N(v.w))} - ${s.m(N(v.v1))} = ${s.m(N(v.w))}$ mL of water.`)],
  }),

  find({
    id: 'organic-mass', lab: 'organic', tol: 0,
    make: (r) => ({ family: r.pick(FAMILY)[0], n: r.int(2, 6) }),
    value: (v) => organic(v.family as Family, N(v.n)).mass,
    ask: (v, s) => s.t(`Πόση είναι η σχετική μοριακή μάζα της ένωσης «${organicName(v.family as Family, N(v.n), 'el')}»; (Ar: C 12, H 1, O 16)`, `What is the relative molecular mass of ${organicName(v.family as Family, N(v.n), 'en')}? (Ar: C 12, H 1, O 16)`),
    how: (v, _s, x) => { const o = organic(v.family as Family, N(v.n)); return [`$\\mathrm{${o.formula.replace(/\d+/g, (d) => `_{${d}}`)}}$`, `$M_r = ${v.n} \\cdot 12 + ${o.h} \\cdot 1${o.o ? ` + ${o.o} \\cdot 16` : ''} = ${x}$`]; },
  }),
  find({
    id: 'organic-burn', lab: 'organic', unit: 'mol',
    make: (r) => ({ family: r.pick(FAMILY)[0], n: r.int(2, 6) }),
    value: (v) => { const b = organic(v.family as Family, N(v.n)).burn; return b[1] / b[0]; },
    ask: (v, s) => s.t(`Πόσα mol O₂ χρειάζονται για την πλήρη καύση 1 mol της ένωσης «${organicName(v.family as Family, N(v.n), 'el')}»;`, `How many moles of O₂ does it take to burn 1 mol of ${organicName(v.family as Family, N(v.n), 'en')} completely?`),
    how: (v, s, x) => { const o = organic(v.family as Family, N(v.n)); return [`$\\mathrm{${o.formula.replace(/\d+/g, (d) => `_{${d}}`)}} + x\\,\\mathrm{O_2} \\to ${v.n}\\,\\mathrm{CO_2} + ${s.m(o.h / 2)}\\,\\mathrm{H_2O}$`, s.t(`Άτομα οξυγόνου: $${o.o ? `${o.o} + ` : ''}2x = 2 \\cdot ${v.n} + ${s.m(o.h / 2)} \\Rightarrow x = ${s.m(x)}$`, `Oxygen atoms: $${o.o ? `${o.o} + ` : ''}2x = 2 \\cdot ${v.n} + ${s.m(o.h / 2)} \\Rightarrow x = ${s.m(x)}$`)]; },
    slips: (v, s) => { const o = organic(v.family as Family, N(v.n)); return [{ v: N(v.n) + o.h / 4, say: s.t('Η ένωση έχει και δικό της οξυγόνο: αφαιρέστε το.', 'The compound has oxygen of its own: take it away.') }, { v: 2 * N(v.n) + o.h / 2 - o.o, say: s.t('Αυτά είναι τα άτομα οξυγόνου. Κάθε O₂ έχει δύο.', 'Those are oxygen atoms. Each O₂ has two.') }]; },
  }),

  find({
    id: 'heat-warms', lab: 'calorimetry', unit: '°C',
    make: (r) => ({ salt: r.pick(['naoh', 'cacl2', 'nh4no3', 'kno3']), g: r.pick([2, 4, 5, 8, 10]), w: r.step(100, 250, 50), T0: r.int(18, 25) }),
    value: (v) => Math.abs(heat(v).dT),
    ask: (v, s) => s.t(`Διαλύουμε ${s.n(N(v.g))} g ${low(salt(v).formula)} (Mr = ${salt(v).M}, ΔH διάλυσης ${s.n(salt(v).dH)} kJ/mol) σε ${s.n(N(v.w))} g νερό. Κατά πόσους βαθμούς ${salt(v).dH < 0 ? 'ανεβαίνει' : 'πέφτει'} η θερμοκρασία; (c = 4,18 J/(g·°C) για όλο το διάλυμα)`, `${s.n(N(v.g))} g of ${low(salt(v).formula)} (Mr = ${salt(v).M}, ΔH of solution ${s.n(salt(v).dH)} kJ/mol) are dissolved in ${s.n(N(v.w))} g of water. By how many degrees does the temperature ${salt(v).dH < 0 ? 'rise' : 'fall'}? (c = 4.18 J/(g·°C) for the whole solution)`),
    how: (v, s, x) => { const h = heat(v); return [`$n = \\dfrac{${s.m(N(v.g))}}{${salt(v).M}} = ${s.m(h.n)}$ mol, $|q| = n|\\Delta H| = ${s.m(Math.abs(h.q))}$ kJ`, `$|\\Delta\\theta| = \\dfrac{|q|}{mc} = \\dfrac{${s.m(Math.abs(h.q) * 1000)}}{${s.m(N(v.w) + N(v.g))} \\cdot ${s.m(4.18)}} = ${s.m(x)}\\ ^\\circ\\mathrm{C}$`]; },
    slips: (v, s) => [{ v: N(v.T0) + heat(v).dT, say: s.t('Αυτή είναι η τελική θερμοκρασία. Ζητείται η μεταβολή.', 'That is the final temperature. The change is asked.') }],
  }),

  find({
    id: 'buffer-ph', lab: 'buffer', ...pHnear,
    make: (r) => { const a = r.pick([0.05, 0.1, 0.2]); return { acid: a, salt: Number((a * r.pick([0.5, 1, 2, 2.5])).toFixed(3)), V: 1, add: 0 }; },
    value: (v) => buffer(N(v.acid), N(v.salt), N(v.V), 0).pH,
    ask: (v, s) => s.t(`Διάλυμα 1 L περιέχει ${s.n(N(v.acid))} mol CH₃COOH και ${s.n(N(v.salt))} mol CH₃COONa. Πόσο είναι το pH; (pKa = 4,76)`, `1 L of solution holds ${s.n(N(v.acid))} mol of CH₃COOH and ${s.n(N(v.salt))} mol of CH₃COONa. What is its pH? (pKa = 4.76)`),
    how: (v, s, x) => [`$\\mathrm{pH} = \\mathrm{p}K_a + \\log\\dfrac{[\\mathrm{CH_3COO^-}]}{[\\mathrm{CH_3COOH}]} = ${s.m(4.76)} + \\log\\dfrac{${s.m(N(v.salt))}}{${s.m(N(v.acid))}} = ${s.m(Number(x.toFixed(2)))}$`],
    slips: (v, s) => [{ v: 4.76 - Math.log10(N(v.salt) / N(v.acid)), say: s.t('Το κλάσμα μπήκε ανάποδα: βάση προς οξύ.', 'The fraction is upside down: base over acid.') }],
  }),
  goal({
    id: 'buffer-set', lab: 'buffer', keep: ['acid', 'V', 'add'], tol: 0, abs: 0.04,
    make: (r) => ({ acid: r.pick([0.1, 0.2]), salt: r.pick([0.05, 0.2, 0.4, 0.5]), V: 1, add: 0 }),
    free: () => ({ salt: 0.01 }),
    tests: (v) => [buffer(N(v.acid), N(v.salt), N(v.V), 0).pH],
    ask: (v, s) => s.t(`Το διάλυμα έχει ${s.n(N(v.acid))} mol CH₃COOH σε 1 L. Προσθέστε τόσο CH₃COONa, ώστε το pH να γίνει ${s.n(Number(buffer(N(v.acid), N(v.salt), 1, 0).pH.toFixed(2)))}. (pKa = 4,76)`, `The solution has ${s.n(N(v.acid))} mol of CH₃COOH in 1 L. Add enough CH₃COONa to make its pH ${s.n(Number(buffer(N(v.acid), N(v.salt), 1, 0).pH.toFixed(2)))}. (pKa = 4.76)`),
    how: (v, s, x) => [`$\\log\\dfrac{n_s}{n_a} = ${s.m(Number(x.toFixed(2)))} - ${s.m(4.76)} \\Rightarrow \\dfrac{n_s}{n_a} = ${s.m(N(v.salt) / N(v.acid))}$`, `$n_s = ${s.m(N(v.salt) / N(v.acid))} \\cdot ${s.m(N(v.acid))} = ${s.m(N(v.salt))}$ mol`],
  }),

  find({
    id: 'kc-product', lab: 'equilibrium-table', unit: 'mol',
    make: (r) => { const n = r.pick([0.5, 1, 1.5, 2, 3, 4]); return { r: 'hi', n1: n, n2: n, n3: 0, n4: 0, V: r.pick([1, 2, 5, 10]), k: r.pick([8, 10, 12, 14, 15]) }; },
    value: (v) => amount(v).end[2],
    fit: (v) => ({ ...v, n2: N(v.n1), n3: 0, n4: 0 }),
    ask: (v, s) => s.t(`Σε δοχείο ${s.n(N(v.V))} L βάζουμε ${s.n(N(v.n1))} mol H₂ και ${s.n(N(v.n2))} mol I₂. Για την ισορροπία H₂ + I₂ ⇌ 2HI είναι Kc = ${s.n(KS[N(v.k)])}. Πόσα mol HI υπάρχουν στην ισορροπία;`, `${s.n(N(v.n1))} mol of H₂ and ${s.n(N(v.n2))} mol of I₂ are put in a ${s.n(N(v.V))} L container. For H₂ + I₂ ⇌ 2HI, Kc = ${s.n(KS[N(v.k)])}. How many moles of HI are there at equilibrium?`),
    how: (v, s, y) => { const K = KS[N(v.k)], x = y / 2; return [
      s.t(`Αντιδρούν $x$ mol: μένουν $${s.m(N(v.n1))} - x$ από το καθένα και σχηματίζονται $2x$.`, `$x$ mol react: $${s.m(N(v.n1))} - x$ of each are left and $2x$ are made.`),
      `$K_c = \\dfrac{(2x)^2}{(${s.m(N(v.n1))} - x)^2} = ${s.m(K)} \\Rightarrow \\dfrac{2x}{${s.m(N(v.n1))} - x} = ${s.m(Math.sqrt(K))} \\Rightarrow x = ${s.m(x)}$ mol`,
      `$n(\\mathrm{HI}) = 2x = ${s.m(y)}$ mol`]; },
    slips: (v, s) => [{ v: amount(v).x, say: s.t('Αυτό είναι το x. Το HI είναι 2x.', 'That is x. HI is 2x.') }, { v: 2 * N(v.n1), say: s.t('Τόσο θα ήταν αν η αντίδραση πήγαινε ως το τέλος.', 'That is if the reaction went to the end.') }],
  }),
  find({
    id: 'kc-yield', lab: 'equilibrium-table', unit: '%',
    make: (r) => { const n = r.pick([0.5, 1, 2, 4]); return { r: 'hi', n1: n, n2: n, n3: 0, n4: 0, V: r.pick([1, 2, 5, 10]), k: r.pick([8, 10, 12, 14, 15]) }; },
    value: (v) => 100 * (amount(v).yield ?? NaN),
    fit: (v) => ({ ...v, n2: N(v.n1), n3: 0, n4: 0 }),
    ask: (v, s) => s.t(`Σε δοχείο ${s.n(N(v.V))} L βάζουμε από ${s.n(N(v.n1))} mol H₂ και I₂. Για την H₂ + I₂ ⇌ 2HI είναι Kc = ${s.n(KS[N(v.k)])}. Πόση είναι η απόδοση της αντίδρασης, επί τοις εκατό;`, `${s.n(N(v.n1))} mol each of H₂ and I₂ are put in a ${s.n(N(v.V))} L container. For H₂ + I₂ ⇌ 2HI, Kc = ${s.n(KS[N(v.k)])}. What is the yield of the reaction, in per cent?`),
    how: (v, s, y) => { const K = KS[N(v.k)]; return [`$\\dfrac{2x}{${s.m(N(v.n1))} - x} = \\sqrt{${s.m(K)}} = ${s.m(Math.sqrt(K))} \\Rightarrow x = ${s.m(amount(v).x)}$ mol`, `$\\alpha = \\dfrac{x}{${s.m(N(v.n1))}} = ${s.m(y / 100)} = ${s.m(y)}\\%$`]; },
  }),
  find({
    id: 'kc-find', lab: 'equilibrium-table', tol: 0.03,
    make: (r) => { const n = r.pick([1, 2, 3, 4, 5]); return { r: 'hi', n1: n, n2: n, n3: 0, n4: 0, V: r.pick([1, 2, 5, 10]), k: r.pick([8, 10, 12, 14]) }; },
    value: (v) => KS[N(v.k)],
    cover: () => ({ k: 0 }),
    fit: (v) => ({ ...v, n2: N(v.n1), n3: 0, n4: 0 }),
    ask: (v, s) => s.t(`Σε δοχείο ${s.n(N(v.V))} L βάζουμε από ${s.n(N(v.n1))} mol H₂ και I₂. Στην ισορροπία H₂ + I₂ ⇌ 2HI βρίσκουμε ${s.n(amount(v).end[2])} mol HI. Πόση είναι η σταθερά Kc;`, `${s.n(N(v.n1))} mol each of H₂ and I₂ are put in a ${s.n(N(v.V))} L container. At equilibrium, H₂ + I₂ ⇌ 2HI, there are ${s.n(amount(v).end[2])} mol of HI. What is Kc?`),
    how: (v, s, K) => { const e = amount(v).end; return [s.t(`Σχηματίστηκαν $2x = ${s.m(e[2])}$ mol HI, άρα από το H₂ και το I₂ έμειναν $${s.m(e[0])}$ mol.`, `$2x = ${s.m(e[2])}$ mol of HI were made, so $${s.m(e[0])}$ mol of H₂ and of I₂ are left.`), `$K_c = \\dfrac{[\\mathrm{HI}]^2}{[\\mathrm{H_2}][\\mathrm{I_2}]} = \\left(\\dfrac{${s.m(e[2])}}{${s.m(e[0])}}\\right)^2 = ${s.m(K)}$`]; },
    slips: (v, s) => { const e = amount(v).end; return [
      { v: Math.sqrt(KS[N(v.k)]), say: s.t('Οι συγκεντρώσεις υψώνονται στους συντελεστές: [HI]².', 'Concentrations are raised to the coefficients: [HI]².') },
      { v: (e[2] / N(v.n1)) ** 2, say: s.t('Στον τύπο μπαίνουν οι ποσότητες στην ισορροπία, όχι οι αρχικές.', 'The formula takes the amounts at equilibrium, not the starting ones.') }]; },
  }),

  find({
    id: 'ph-weak', lab: 'acid-table', ...pHnear,
    make: (r) => ({ pair: 'acid', pk: r.pick([4, 5, 6]), a: 'weak', ca: r.pick([0.1, 0.2, 0.4, 0.5, 1]), va: 500, b: 'water', cb: 0.1, vb: 0 }),
    value: (v) => flask(v).pH,
    ask: (v, s) => s.t(`Πόσο είναι το pH διαλύματος ασθενούς οξέος ΗΑ ${s.n(N(v.ca))} M; (Ka = 10${{ 4: '⁻⁴', 5: '⁻⁵', 6: '⁻⁶' }[N(v.pk)]}, 25 °C)`, `What is the pH of a ${s.n(N(v.ca))} M solution of the weak acid HA? (Ka = 10${{ 4: '⁻⁴', 5: '⁻⁵', 6: '⁻⁶' }[N(v.pk)]}, 25 °C)`),
    how: (v, s, x) => [`$K_a = \\dfrac{x^2}{c - x} \\approx \\dfrac{x^2}{c} \\Rightarrow [\\mathrm{H_3O^+}] = \\sqrt{K_a c} = \\sqrt{10^{-${v.pk}} \\cdot ${s.m(N(v.ca))}} = ${s.m(flask(v).conc)}$ M`, `$\\mathrm{pH} = -\\log[\\mathrm{H_3O^+}] = ${s.m(Number(x.toFixed(2)))}$`],
    slips: (v, s) => [{ v: -Math.log10(N(v.ca)), say: s.t('Αυτό θα ίσχυε για ισχυρό οξύ. Το ΗΑ ιοντίζεται λίγο.', 'That would hold for a strong acid. HA ionises only a little.') }, { v: 14 - flask(v).pH, say: s.t('Αυτό είναι το pOH.', 'That is the pOH.') }],
  }),
  find({
    id: 'ph-half', lab: 'acid-table', ...pHnear,
    make: (r) => { const c = r.pick([0.1, 0.2, 0.4]), va = r.pick([200, 400, 500]); const cb = r.pick([0.1, 0.2]);
      // The base turns a share of the acid into salt; whole tens of mL.
      return { pair: 'acid', pk: r.pick([4, 5, 6]), a: 'weak', ca: c, va, b: 'base', cb, vb: Math.max(10, Math.round((c * va * r.pick([1 / 3, 0.5, 2 / 3])) / cb / 10) * 10) }; },
    value: (v) => flask(v).pH,
    fit: (v, s) => (N(v.cb) * N(v.vb) < 0.999 * N(v.ca) * N(v.va) ? v : s.t('Η βάση είναι τόση που δεν μένει οξύ: το διάλυμα δεν είναι πια ρυθμιστικό.', 'There is so much base that no acid is left: this is no longer a buffer.')),
    ask: (v, s) => s.t(`Σε ${s.n(N(v.va))} mL διαλύματος ασθενούς οξέος ΗΑ ${s.n(N(v.ca))} M (pKa = ${s.n(N(v.pk))}) προσθέτουμε ${s.n(N(v.vb))} mL διαλύματος NaOH ${s.n(N(v.cb))} M. Πόσο είναι το pH;`, `${s.n(N(v.vb))} mL of NaOH ${s.n(N(v.cb))} M are added to ${s.n(N(v.va))} mL of the weak acid HA ${s.n(N(v.ca))} M (pKa = ${s.n(N(v.pk))}). What is the pH?`),
    how: (v, s, x) => { const w = flask(v), [a, , c] = w.reaction!.end; return [s.t(`Μετά την εξουδετέρωση μένουν $${s.m(a)}$ mol HA και σχηματίστηκαν $${s.m(c)}$ mol A⁻: ρυθμιστικό διάλυμα.`, `After the neutralisation $${s.m(a)}$ mol of HA are left and $${s.m(c)}$ mol of A⁻ were made: a buffer.`), `$\\mathrm{pH} = \\mathrm{p}K_a + \\log\\dfrac{${s.m(c)}}{${s.m(a)}} = ${s.m(Number(x.toFixed(2)))}$`]; },
    slips: (v, s) => { const w = flask(v), [a, , c] = w.reaction!.end; return [{ v: N(v.pk) - Math.log10(c / a), say: s.t('Το κλάσμα μπήκε ανάποδα: βάση προς οξύ.', 'The fraction is upside down: base over acid.') }]; },
  }),
];
/* ---------- Mathematics ---------- */

/** A polynomial as text the experiments read, and as a formula. Coefficients from the highest power down. */
function poly(cs: number[]): { text: string; f: (x: number) => number; d: number[] } {
  const deg = cs.length - 1;
  let text = '';
  cs.forEach((c, i) => {
    if (!c) return;
    const p = deg - i, a = Math.abs(c), x = p === 0 ? '' : p === 1 ? 'x' : `x^${p}`;
    const term = `${a === 1 && p ? '' : a}${x}`;
    text += text ? ` ${c < 0 ? '-' : '+'} ${term}` : `${c < 0 ? '-' : ''}${term}`;
  });
  return { text: text || '0', f: (x) => cs.reduce((s, c) => s * x + c, 0), d: cs.slice(0, -1).map((c, i) => Number((c * (deg - i)).toFixed(6))) };
}
/** The numbers of a polynomial from its text (only the kind `poly` writes). */
function readPoly(text: string): number[] {
  const out: number[] = [];
  for (const [, sign, num, x, p] of text.replace(/\s/g, '').matchAll(/([+-]?)(\d*\.?\d*)(x?)(?:\^(\d))?/g)) {
    if (!num && !x) continue;
    const k = x ? Number(p ?? 1) : 0;
    out[k] = (sign === '-' ? -1 : 1) * (num ? Number(num) : 1);
  }
  return Array.from(out, (c) => c ?? 0).reverse();
}
/** An antiderivative, term by term: x³ over 3, 2x². */
function primitive(cs: number[], s: Say): string {
  let out = '';
  cs.forEach((c, i) => {
    if (!c) return;
    const p = cs.length - i, k = Math.abs(c), x = p === 1 ? 'x' : `x^${p}`, q = k / p;
    const whole = Number.isInteger(q * 2), top = whole ? q : k;
    const term = `${top === 1 ? '' : s.m(top)}${x}`;
    out += `${c < 0 ? (out ? ' - ' : '-') : out ? ' + ' : ''}${whole ? term : `\\dfrac{${term}}{${p}}`}`;
  });
  return out || '0';
}
/** A polynomial somebody typed (2x² − 3x + 1, 0,5x^3), as `poly` writes it. Null for any other function. */
export function asPoly(typed: string): string | null {
  const t = typed.replace(/^\s*[fF]\s*\(\s*[xX]\s*\)\s*=/, '').replace(/[\s·*]/g, '').replace(/[−–]/g, '-').replace(/,/g, '.').replace(/[χΧX]/g, 'x').replace(/([²³⁴])/g, (c) => `^${'²³⁴'.indexOf(c) + 2}`);
  if (!t || t.length > 80 || !/^[+-]?(\d+(\.\d+)?(x(\^[1-4])?)?|x(\^[1-4])?)([+-](\d+(\.\d+)?(x(\^[1-4])?)?|x(\^[1-4])?))*$/.test(t)) return null;
  const cs = [0, 0, 0, 0, 0];
  for (const [, sign, num, x, p] of t.matchAll(/([+-]?)(\d+(?:\.\d+)?)?(x?)(?:\^(\d))?/g)) {
    if (!num && !x) continue;
    cs[4 - (x ? Number(p ?? 1) : 0)] += (sign === '-' ? -1 : 1) * (num ? Number(num) : 1);
  }
  while (cs.length > 1 && !cs[0]) cs.shift();
  if (cs.length < 2 || cs.some((c) => Math.abs(c) > 100 || Math.abs(c * 1000 - Math.round(c * 1000)) > 1e-6)) return null;
  return poly(cs.map((c) => Number(c.toFixed(3)))).text;
}
const P = (v: V) => poly(readPoly(String(v.f)));
const d1 = (v: V) => poly(P(v).d);
/** With the decimal sign of the class; x² for a sentence, x^2 for a formula. */
const inText = (t: string, s: Say) => { const u = t.replace(/\^2/g, '²').replace(/\^3/g, '³').replace(/-/g, '−'); return s.el ? u.replace(/\./g, ',') : u; };
const inTex = (t: string, s: Say) => (s.el ? t.replace(/\./g, '{,}') : t);
/** 2x, x, −x. */
const term = (k: number, x: string) => `${k < 0 ? '−' : ''}${Math.abs(k) === 1 ? '' : Math.abs(k)}${x}`;
const equation = (a: number, b: number, c: number, s: Say) => `${term(a, 'x')} ${b < 0 ? '−' : '+'} ${term(Math.abs(b), 'y')} = ${s.n(c)}`;
const conics = (v: V) => conic(v.kind as 'ellipse', N(v.a), N(v.b));
const series = (v: V) => progression(v.kind as 'arithmetic', N(v.a), N(v.kind === 'arithmetic' ? v.d : v.l), N(v.n));
const marks = (v: V) => statistics(readNumbers(String(v.data)));
const few = (t: string, s: Say) => readNumbers(t).map((x) => s.n(x)).join(s.el && /\./.test(t) ? '· ' : ', ');
const list = (v: V, s: Say) => few(String(v.data), s);
const data = { classes: 5, add: 0, times: 1 };

const MATHS: Template[] = [
  find({
    id: 'slope-at', lab: 'derivative', tol: 0,
    make: (r) => ({ f: poly([r.pick([0, 1]), r.pick([1, 2, -1, -2]), r.int(-5, 5), r.int(-4, 4)]).text, x0: r.pick([-2, -1, 1, 2, 3]), h: 1, secant: false, prime: false }),
    value: (v) => d1(v).f(N(v.x0)),
    ask: (v, s) => s.t(`Δίνεται η f(x) = ${inText(String(v.f), s)}. Ποια είναι η κλίση της εφαπτομένης στο x₀ = ${s.n(N(v.x0))};`, `Let f(x) = ${inText(String(v.f), s)}. What is the slope of its tangent at x₀ = ${s.n(N(v.x0))}?`),
    how: (v, s, x) => [`$f'(x) = ${inTex(d1(v).text, s)}$`, `$f'(${s.m(N(v.x0))}) = ${s.m(x)}$`],
    slips: (v, s) => [{ v: P(v).f(N(v.x0)), say: s.t('Αυτή είναι η τιμή f(x₀). Η κλίση είναι η f ′(x₀).', 'That is the value f(x₀). The slope is f ′(x₀).') }],
  }),
  goal({
    id: 'slope-flat', lab: 'derivative', keep: ['f'], tol: 0, abs: 0.06,
    make: (r) => { const a = r.pick([1, 2, -1]), at = r.pick([-2, -1.5, -1, 1, 1.5, 2, 2.5]); return { f: poly([a, -2 * a * at, r.int(-3, 3)]).text, x0: at, h: 1, secant: false, prime: false }; },
    free: () => ({ x0: 0 }),
    tests: (v) => [d1(v).f(N(v.x0))],
    fit: (v, s) => { const c = readPoly(String(v.f)); return c.length === 3 ? { ...v, x0: -c[1] / (2 * c[0]) } : s.t('Η εκφώνηση ζητά τριώνυμο: η εφαπτομένη του είναι οριζόντια σε ένα μόνο σημείο.', 'This exercise takes a quadratic: its tangent is horizontal at one point only.'); },
    ask: (v, s) => s.t(`Βάλτε το x₀ εκεί όπου η εφαπτομένη της f(x) = ${inText(String(v.f), s)} είναι οριζόντια.`, `Put x₀ where the tangent of f(x) = ${inText(String(v.f), s)} is horizontal.`),
    how: (v, s) => [`$f'(x) = ${inTex(d1(v).text, s)} = 0 \\Rightarrow x_0 = ${s.m(N(v.x0))}$`],
  }),
  goal({
    id: 'slope-given', lab: 'derivative', keep: ['f'], tol: 0, abs: 0.06,
    make: (r) => ({ f: poly([1, 0, -r.int(1, 4), 0]).text, x0: r.pick([1.5, 2]), h: 1, secant: false, prime: false }),
    free: () => ({ x0: 0 }),
    tests: (v) => [d1(v).f(N(v.x0))],
    fit: (v, s) => { const c = readPoly(String(v.f)); return c.length === 4 && !c[1] ? v : s.t('Η εκφώνηση ζητά συνάρτηση της μορφής αx³ + βx + γ.', 'This exercise takes a function of the form αx³ + βx + γ.'); },
    ask: (v, s) => s.t(`Βρείτε ένα σημείο x₀ όπου η εφαπτομένη της f(x) = ${inText(String(v.f), s)} έχει κλίση ${s.n(d1(v).f(N(v.x0)))}.`, `Find a point x₀ where the tangent of f(x) = ${inText(String(v.f), s)} has the slope ${s.n(d1(v).f(N(v.x0)))}.`),
    how: (v, s, m) => [`$f'(x) = ${inTex(d1(v).text, s)} = ${s.m(m)} \\Rightarrow x^2 = ${s.m(N(v.x0) ** 2)} \\Rightarrow x = \\pm ${s.m(N(v.x0))}$`, s.t('Υπάρχουν δύο τέτοια σημεία: δεκτό είναι και το ένα και το άλλο.', 'There are two such points: either one is right.')],
  }),

  find({
    id: 'integral-area', lab: 'integral',
    make: (r) => ({ f: poly([r.pick([1, 3]), r.pick([0, 2, 4]), r.int(1, 4)]).text, a: r.pick([0, 1]), b: r.pick([2, 3, 4]), n: 8, kind: 'mid' }),
    value: (v) => integral(P(v).f, N(v.a), N(v.b)),
    fit: (v, s) => (N(v.a) < N(v.b) ? v : s.t('Το κάτω άκρο πρέπει να είναι μικρότερο από το πάνω.', 'The lower end has to be smaller than the upper one.')),
    ask: (v, s) => s.t(`Πόσο είναι το ολοκλήρωμα της f(x) = ${inText(String(v.f), s)} από ${s.n(N(v.a))} ως ${s.n(N(v.b))};`, `What is the integral of f(x) = ${inText(String(v.f), s)} from ${s.n(N(v.a))} to ${s.n(N(v.b))}?`),
    how: (v, s, x) => { const cs = readPoly(String(v.f)), a = N(v.a), b = N(v.b), F = (t: number) => cs.reduce((all, c, i) => all + (c * t ** (cs.length - i)) / (cs.length - i), 0); return [
      `$F(x) = ${primitive(cs, s)}$`,
      `$\\int_{${s.m(a)}}^{${s.m(b)}} f(x)\\,dx = F(${s.m(b)}) - F(${s.m(a)}) = ${s.m(F(b))} - ${s.p(F(a))} = ${s.m(x)}$`]; },
    slips: (v, s) => [{ v: P(v).f(N(v.b)) - P(v).f(N(v.a)), say: s.t('Αφαιρέσατε τιμές της f. Χρειάζεται μια παράγουσα F.', 'You subtracted values of f. It takes an antiderivative F.') }],
  }),
  find({
    id: 'integral-sum', lab: 'integral',
    make: (r) => ({ f: poly([1, 0, r.int(0, 3)]).text, a: 0, b: r.pick([2, 4, 6]), n: r.pick([2, 4]), kind: r.pick(['left', 'right']) }),
    value: (v) => riemann(P(v).f, N(v.a), N(v.b), N(v.n), v.kind as 'left').sum,
    fit: (v, s) => (N(v.a) < N(v.b) ? v : s.t('Το κάτω άκρο πρέπει να είναι μικρότερο από το πάνω.', 'The lower end has to be smaller than the upper one.')),
    ask: (v, s) => s.t(`Χωρίζουμε το [${s.n(N(v.a))}, ${s.n(N(v.b))}] σε ${v.n} ίσα μέρη και παίρνουμε ορθογώνια με ύψος την τιμή της f(x) = ${inText(String(v.f), s)} στο ${v.kind === 'left' ? 'αριστερό' : 'δεξιό'} άκρο κάθε μέρους. Πόσο είναι το άθροισμα των εμβαδών;`, `[${s.n(N(v.a))}, ${s.n(N(v.b))}] is cut into ${v.n} equal parts, and each gets a rectangle as high as f(x) = ${inText(String(v.f), s)} at its ${v.kind} end. What is the sum of their areas?`),
    how: (v, s, x) => { const q = riemann(P(v).f, N(v.a), N(v.b), N(v.n), v.kind as 'left'); return [`$\\Delta x = ${s.m(q.dx)}$`, `$S = ${s.m(q.dx)} \\cdot (${q.bars.map((b) => s.m(b.h)).join(' + ')}) = ${s.m(x)}$`]; },
    slips: (v, s) => [{ v: riemann(P(v).f, N(v.a), N(v.b), N(v.n), v.kind === 'left' ? 'right' : 'left').sum, say: s.t('Αυτό βγαίνει με το άλλο άκρο.', 'That is with the other end.') }],
  }),

  find({
    id: 'circle-cos', lab: 'unit-circle',
    make: (r) => { const [a, b] = r.pick([[0.6, 0.8], [0.8, 0.6], [0.28, 0.96], [0.96, 0.28]]), q = r.pick([2, 3, 4]); const x = q === 4 ? b : -b, y = q === 2 ? a : -a; return { deg: ((Math.atan2(y, x) / RAD) + 360) % 360, tan: false, ...still }; },
    value: (v) => Number(Math.cos(N(v.deg) * RAD).toFixed(6)),
    ask: (v, s) => { const q = 1 + Math.floor(N(v.deg) / 90), y = Number(Math.sin(N(v.deg) * RAD).toFixed(4)); return s.t(`Για μια γωνία ω του ${q}ου τεταρτημορίου είναι ημω = ${s.n(y)}. Πόσο είναι το συνω;`, `An angle ω in quadrant ${q} has sin ω = ${s.n(y)}. What is cos ω?`); },
    how: (v, s, x) => { const q = 1 + Math.floor(N(v.deg) / 90), y = Number(Math.sin(N(v.deg) * RAD).toFixed(4)); return [`$${s.cos}^2\\omega = 1 - ${s.sin}^2\\omega = 1 - ${s.m(y * y)} = ${s.m(x * x)}$`, s.t(`Στο ${q}ο τεταρτημόριο το συνημίτονο είναι ${x < 0 ? 'αρνητικό' : 'θετικό'}: $${s.cos}\\omega = ${s.m(x)}$.`, `In quadrant ${q} the cosine is ${x < 0 ? 'negative' : 'positive'}: $${s.cos}\\omega = ${s.m(x)}$.`)]; },
  }),
  goal({
    id: 'circle-angle', lab: 'unit-circle', keep: [], tol: 0, abs: 0.012,
    make: (r) => ({ deg: r.pick([120, 135, 150, 210, 225, 240, 300, 315, 330]), tan: false, ...still }),
    free: () => ({ deg: 0 }),
    tests: (v) => [Math.sin(N(v.deg) * RAD), Math.cos(N(v.deg) * RAD)],
    ask: (v, s) => { const e = (x: number) => { const a = Math.abs(x), t = Math.abs(a - 0.5) < 1e-9 ? '1/2' : Math.abs(a - Math.SQRT1_2) < 1e-9 ? '√2/2' : '√3/2'; return `${x < 0 ? '−' : ''}${t}`; }; const d = N(v.deg) * RAD; return s.t(`Βάλτε το σημείο στη γωνία ω, με 0° ≤ ω < 360°, για την οποία ημω = ${e(Math.sin(d))} και συνω = ${e(Math.cos(d))}.`, `Put the point at the angle ω, with 0° ≤ ω < 360°, for which sin ω = ${e(Math.sin(d))} and cos ω = ${e(Math.cos(d))}.`); },
    how: (v, s) => { const d = N(v.deg), q = 1 + Math.floor(d / 90), ref = q === 2 ? 180 - d : q === 3 ? d - 180 : 360 - d; return [s.t(`Τα πρόσημα δείχνουν το ${q}ο τεταρτημόριο. Η οξεία γωνία με τις ίδιες απόλυτες τιμές είναι $${ref}^\\circ$.`, `The signs show quadrant ${q}. The acute angle with the same absolute values is $${ref}^\\circ$.`), `$\\omega = ${q === 2 ? `180^\\circ - ${ref}^\\circ` : q === 3 ? `180^\\circ + ${ref}^\\circ` : `360^\\circ - ${ref}^\\circ`} = ${d}^\\circ$`]; },
  }),

  goal({
    id: 'move-graph', lab: 'transform', keep: ['base'], tol: 0, abs: 0.01,
    make: (r) => ({ base: 'sq', a: r.pick([-2, -1, 1, 2]), b: 1, c: r.pick([-3, -2, -1, 1, 2, 3]), d: r.pick([-3, -2, -1, 1, 2, 3]) }),
    free: () => ({ a: 1, b: 1, c: 0, d: 0 }),
    // Three points of the parabola fix it, however the two stretches are shared out.
    tests: (v) => { const w = (x: number) => N(v.a) * (N(v.b) * (x - N(v.c))) ** 2 + N(v.d); return [w(0), w(1), w(-1)]; },
    ask: (v, s) => s.t(`Μετακινήστε την παραβολή y = x² ώστε η κορυφή της να πάει στο (${s.n(N(v.c))}, ${s.n(N(v.d))}) και να περνά από το σημείο (${s.n(N(v.c) + 1)}, ${s.n(N(v.d) + N(v.a))}).`, `Move the parabola y = x² so that its vertex is at (${s.n(N(v.c))}, ${s.n(N(v.d))}) and it passes through (${s.n(N(v.c) + 1)}, ${s.n(N(v.d) + N(v.a))}).`),
    how: (v, s) => [s.t(`Κορυφή $(\\gamma, \\delta)$: $\\gamma = ${s.m(N(v.c))}$, $\\delta = ${s.m(N(v.d))}$.`, `Vertex $(\\gamma, \\delta)$: $\\gamma = ${s.m(N(v.c))}$, $\\delta = ${s.m(N(v.d))}$.`), s.t(`Μία μονάδα δεξιά από την κορυφή η παραβολή αλλάζει ύψος κατά $\\alpha = ${s.m(N(v.a))}$.`, `One step to the right of the vertex the parabola changes height by $\\alpha = ${s.m(N(v.a))}$.`)],
  }),

  find({
    id: 'ellipse-focus', lab: 'conics',
    make: (r) => { const [a, b] = r.pick([[5, 3], [5, 4], [2.5, 1.5], [2.5, 2], [6, 4], [4, 3], [6, 3]]); return { kind: 'ellipse', a, b, p: 4, at: 15 }; },
    value: (v) => 2 * conics(v).c,
    fit: (v, s) => (N(v.a) > N(v.b) ? v : s.t('Ο μεγάλος άξονας πρέπει να είναι μεγαλύτερος από τον μικρό.', 'The major axis has to be longer than the minor one.')),
    ask: (v, s) => s.t(`Έλλειψη έχει μεγάλο άξονα ${s.n(2 * N(v.a))} και μικρό άξονα ${s.n(2 * N(v.b))}. Πόσο απέχουν οι εστίες της;`, `An ellipse has a major axis of ${s.n(2 * N(v.a))} and a minor axis of ${s.n(2 * N(v.b))}. How far apart are its foci?`),
    how: (v, s, x) => [`$\\alpha = ${s.m(N(v.a))}$, $\\beta = ${s.m(N(v.b))}$, $\\gamma = \\sqrt{\\alpha^2 - \\beta^2} = ${s.m(x / 2)}$`, `$2\\gamma = ${s.m(x)}$`],
    slips: (v, s) => [
      { v: conics(v).c, say: s.t('Αυτό είναι το γ. Οι εστίες απέχουν 2γ.', 'That is γ. The foci are 2γ apart.') },
      { v: 2 * Math.hypot(N(v.a), N(v.b)), say: s.t('γ² = α² + β² ισχύει στην υπερβολή. Στην έλλειψη αφαιρούμε.', 'γ² = α² + β² is for the hyperbola. For the ellipse we subtract.') },
      { v: 2 * Math.sqrt(4 * N(v.a) ** 2 - 4 * N(v.b) ** 2), say: s.t('Στον τύπο μπαίνουν οι ημιάξονες.', 'The formula takes half of each axis.') }],
  }),
  goal({
    id: 'ellipse-round', lab: 'conics', keep: ['kind', 'a'], tol: 0, abs: 0.006,
    make: (r) => { const [a, b] = r.pick([[5, 3], [5, 4], [2.5, 1.5], [2.5, 2], [4, 2]]); return { kind: 'ellipse', a, b, p: 4, at: 15 }; },
    free: (v) => ({ b: N(v.a) }),
    tests: (v) => [conics(v).e],
    fit: (v, s) => (N(v.a) > N(v.b) ? v : s.t('Ο μεγάλος άξονας πρέπει να είναι μεγαλύτερος από τον μικρό.', 'The major axis has to be longer than the minor one.')),
    ask: (v, s) => s.t(`Η έλλειψη έχει α = ${s.n(N(v.a))}. Ρυθμίστε το β ώστε η εκκεντρότητα να είναι ${s.n(conics(v).e)}.`, `The ellipse has α = ${s.n(N(v.a))}. Set β so that its eccentricity is ${s.n(conics(v).e)}.`),
    how: (v, s, e) => [`$\\gamma = \\varepsilon\\alpha = ${s.m(e)} \\cdot ${s.m(N(v.a))} = ${s.m(e * N(v.a))}$`, `$\\beta = \\sqrt{\\alpha^2 - \\gamma^2} = ${s.m(N(v.b))}$`],
  }),

  find({
    id: 'parabola-top', lab: 'quadratic', tol: 0,
    make: (r) => { const a = r.pick([-2, -1, 1, 2]), p = r.int(-2, 2) || 1; return { a, b: -2 * a * p, c: r.int(-5, 5), sign: true }; },
    value: (v) => { const y = quadratic(N(v.a), N(v.b), N(v.c)).vertex![1]; return y === 0 ? NaN : y; },
    ask: (v, s) => s.t(`Ποια είναι η ${N(v.a) > 0 ? 'ελάχιστη' : 'μέγιστη'} τιμή της f(x) = ${inText(poly([N(v.a), N(v.b), N(v.c)]).text, s)};`, `What is the ${N(v.a) > 0 ? 'least' : 'greatest'} value of f(x) = ${inText(poly([N(v.a), N(v.b), N(v.c)]).text, s)}?`),
    how: (v, s, y) => { const q = quadratic(N(v.a), N(v.b), N(v.c)); return [`$x_0 = -\\dfrac{\\beta}{2\\alpha} = ${s.m(q.vertex![0])}$`, `$f(x_0) = -\\dfrac{\\Delta}{4\\alpha} = ${s.m(y)}$`]; },
    slips: (v, s) => [{ v: quadratic(N(v.a), N(v.b), N(v.c)).vertex![0], say: s.t('Αυτή είναι η θέση x₀. Ζητείται η τιμή f(x₀).', 'That is where, x₀. The value f(x₀) is asked.') }],
  }),
  goal({
    id: 'parabola-touch', lab: 'quadratic', keep: ['a', 'b'], tol: 0, abs: 0.05,
    make: (r) => { const [a, p] = r.pick([[1, -2], [1, -1], [1, 1], [1, 2], [2, -2], [2, -1.5], [2, -1], [2, 1], [2, 1.5], [2, 2]]); return { a, b: -2 * a * p, c: a * p * p, sign: true }; },
    free: () => ({ c: -4 }),
    tests: (v) => [quadratic(N(v.a), N(v.b), N(v.c)).D],
    fit: (v) => ({ ...v, c: N(v.b) ** 2 / (4 * N(v.a)) }),
    ask: (v, s) => s.t(`Ρυθμίστε το γ ώστε το ${inText(poly([N(v.a), N(v.b), 0]).text, s)} + γ να έχει διπλή ρίζα.`, `Set γ so that ${inText(poly([N(v.a), N(v.b), 0]).text, s)} + γ has a double root.`),
    how: (v, s) => [`$\\Delta = \\beta^2 - 4\\alpha\\gamma = 0 \\Rightarrow \\gamma = \\dfrac{\\beta^2}{4\\alpha} = \\dfrac{${s.m(N(v.b) ** 2)}}{${s.m(4 * N(v.a))}} = ${s.m(N(v.c))}$`],
  }),

  find({
    id: 'vectors-dot', lab: 'vectors', tol: 0,
    make: (r) => ({ ax: r.int(-6, 6), ay: r.int(-5, 5), bx: r.int(-6, 6), by: r.int(-5, 5), k: 1, l: 1, show: 'dot' }),
    value: (v) => { const d = vectors(N(v.ax), N(v.ay), N(v.bx), N(v.by)).dot; return d === 0 ? NaN : d; },
    ask: (v, s) => s.t(`Δίνονται τα διανύσματα α = (${s.n(N(v.ax))}, ${s.n(N(v.ay))}) και β = (${s.n(N(v.bx))}, ${s.n(N(v.by))}). Πόσο είναι το εσωτερικό τους γινόμενο;`.replace(/-/g, '−'), `Let α = (${s.n(N(v.ax))}, ${s.n(N(v.ay))}) and β = (${s.n(N(v.bx))}, ${s.n(N(v.by))}). What is their inner product?`.replace(/-/g, '−')),
    how: (v, s, x) => [`$\\vec{\\alpha} \\cdot \\vec{\\beta} = x_1x_2 + y_1y_2 = ${s.m(N(v.ax))} \\cdot ${s.p(N(v.bx))} + ${s.p(N(v.ay))} \\cdot ${s.p(N(v.by))} = ${s.m(x)}$`],
    slips: (v, s) => [{ v: vectors(N(v.ax), N(v.ay), N(v.bx), N(v.by)).det, say: s.t('Αυτή είναι η ορίζουσα.', 'That is the determinant.') }],
  }),
  goal({
    id: 'vectors-right', lab: 'vectors', keep: ['ax', 'ay', 'bx'], tol: 0, abs: 0.05,
    make: (r) => { const [ax, ay, bx] = r.pick([[4, 2, 1], [3, 2, 2], [6, 3, 2], [2, 4, 6], [-4, 2, 2], [5, 2, -2], [3, -1, 1], [4, 1, -1], [2, 1, 3]]); return { ax, ay, bx, by: (-ax * bx) / ay, k: 1, l: 1, show: 'dot' }; },
    free: () => ({ by: 0 }),
    tests: (v) => [vectors(N(v.ax), N(v.ay), N(v.bx), N(v.by)).dot],
    fit: (v) => ({ ...v, by: (-N(v.ax) * N(v.bx)) / N(v.ay) }),
    ask: (v, s) => s.t(`Τα διανύσματα είναι α = (${s.n(N(v.ax))}, ${s.n(N(v.ay))}) και β = (${s.n(N(v.bx))}, y). Ρυθμίστε το y ώστε να είναι κάθετα.`.replace(/-/g, '−'), `The vectors are α = (${s.n(N(v.ax))}, ${s.n(N(v.ay))}) and β = (${s.n(N(v.bx))}, y). Set y so that they are at right angles.`.replace(/-/g, '−')),
    how: (v, s) => [`$\\vec{\\alpha} \\cdot \\vec{\\beta} = 0 \\Rightarrow ${s.m(N(v.ax))} \\cdot ${s.p(N(v.bx))} ${N(v.ay) < 0 ? '-' : '+'} ${Math.abs(N(v.ay)) === 1 ? '' : s.m(Math.abs(N(v.ay)))}y = 0 \\Rightarrow y = ${s.m(N(v.by))}$`],
  }),

  find({
    id: 'system-x', lab: 'linear-system', tol: 0,
    make: (r) => { const x = r.int(-3, 4), y = r.int(-3, 4), a1 = r.int(1, 3), b1 = r.pick([-2, -1, 1, 2]), a2 = r.int(1, 4), b2 = r.pick([-3, -1, 1, 3]); return { a1, b1, c1: a1 * x + b1 * y, a2, b2, c2: a2 * x + b2 * y }; },
    value: (v) => { const q = linearSystem(N(v.a1), N(v.b1), N(v.c1), N(v.a2), N(v.b2), N(v.c2)); return q.kind === 'one' && q.x && Math.abs(N(v.c1)) <= 12 && Math.abs(N(v.c2)) <= 12 ? q.x : NaN; },
    ask: (v, s) => { const e = (a: number, b: number, c: number) => equation(a, b, c, s); return s.t(`Λύστε το σύστημα ${e(N(v.a1), N(v.b1), N(v.c1))} και ${e(N(v.a2), N(v.b2), N(v.c2))}. Πόσο είναι το x;`, `Solve ${e(N(v.a1), N(v.b1), N(v.c1))} and ${e(N(v.a2), N(v.b2), N(v.c2))}. What is x?`); },
    how: (v, s, x) => { const q = linearSystem(N(v.a1), N(v.b1), N(v.c1), N(v.a2), N(v.b2), N(v.c2)); return [`$D = \\alpha_1\\beta_2 - \\alpha_2\\beta_1 = ${s.m(q.D)}$, $D_x = \\gamma_1\\beta_2 - \\gamma_2\\beta_1 = ${s.m(q.Dx)}$`, `$x = \\dfrac{D_x}{D} = ${s.m(x)}$`, `$y = \\dfrac{D_y}{D} = ${s.m(q.Dy / q.D)}$`]; },
    slips: (v, s) => { const q = linearSystem(N(v.a1), N(v.b1), N(v.c1), N(v.a2), N(v.b2), N(v.c2)); return [{ v: q.Dy / q.D, say: s.t('Αυτό είναι το y.', 'That is y.') }]; },
  }),
  goal({
    id: 'system-none', lab: 'linear-system', keep: ['a1', 'b1', 'c1', 'a2', 'c2'], tol: 0, abs: 0.01,
    make: (r) => { const a1 = r.pick([1, 2]), k = r.pick([2, 3, -1, -2]), b1 = r.pick([-2, -1, 1, 2]), c1 = r.pick([1, 2, 3]); return { a1, b1, c1, a2: a1 * k, b2: b1 * k, c2: c1 * k + r.pick([-1, 1, 2]) }; },
    free: () => ({ b2: 0 }),
    tests: (v) => [linearSystem(N(v.a1), N(v.b1), N(v.c1), N(v.a2), N(v.b2), N(v.c2)).D],
    fit: (v, s) => (Math.abs(N(v.c2) * N(v.a1) - N(v.c1) * N(v.a2)) < 1e-9 ? s.t('Με αυτούς τους αριθμούς οι δύο ευθείες συμπίπτουν: το σύστημα έχει άπειρες λύσεις.', 'With these numbers the two lines are the same: the system has infinitely many solutions.') : { ...v, b2: (N(v.a2) * N(v.b1)) / N(v.a1) }),
    ask: (v, s) => { const one = equation(N(v.a1), N(v.b1), N(v.c1), s), two = `${term(N(v.a2), 'x')} + β₂y = ${s.n(N(v.c2))}`; return s.t(`Δίνεται το σύστημα ${one} και ${two}. Ρυθμίστε το β₂ ώστε να μην έχει καμία λύση: οι δύο ευθείες να γίνουν παράλληλες.`, `Take the system ${one} and ${two}. Set β₂ so that it has no solution: the two lines become parallel.`); },
    how: (v, s) => [`$D = \\alpha_1\\beta_2 - \\alpha_2\\beta_1 = 0 \\Rightarrow \\beta_2 = \\dfrac{\\alpha_2\\beta_1}{\\alpha_1} = \\dfrac{${s.m(N(v.a2))} \\cdot ${s.p(N(v.b1))}}{${s.m(N(v.a1))}} = ${s.m(N(v.b2))}$`],
  }),

  find({
    id: 'series-term', lab: 'progressions',
    make: (r) => ({ kind: 'arithmetic', a: r.int(-8, 10), d: r.pick([-3, -2, -1.5, 1.5, 2, 3, 4]), l: 1.5, n: r.int(8, 20), sums: false }),
    value: (v) => series(v).terms[N(v.n) - 1],
    ask: (v, s) => s.t(`Αριθμητική πρόοδος έχει α₁ = ${s.n(N(v.a))} και διαφορά ω = ${s.n(N(v.d))}. Πόσος είναι ο ${v.n}ος όρος;`, `An arithmetic progression has α₁ = ${s.n(N(v.a))} and the difference ω = ${s.n(N(v.d))}. What is term number ${v.n}?`),
    how: (v, s, x) => [`$\\alpha_\\nu = \\alpha_1 + (\\nu - 1)\\omega = ${s.m(N(v.a))} + ${N(v.n) - 1} \\cdot ${s.p(N(v.d))} = ${s.m(x)}$`],
    slips: (v, s) => [{ v: N(v.a) + N(v.n) * N(v.d), say: s.t('Ως τον νιοστό όρο γίνονται ν − 1 βήματα, όχι ν.', 'It takes ν − 1 steps to reach term ν, not ν.') }],
  }),
  find({
    id: 'series-sum', lab: 'progressions',
    make: (r) => ({ kind: r.pick(['arithmetic', 'geometric']), a: r.int(1, 6), d: r.pick([2, 3, 4, 5]), l: r.pick([2, 0.5, 1.5]), n: r.int(5, 8), sums: true }),
    value: (v) => series(v).sums[N(v.n) - 1],
    ask: (v, s) => (v.kind === 'arithmetic' ? s.t(`Αριθμητική πρόοδος έχει α₁ = ${s.n(N(v.a))} και ω = ${s.n(N(v.d))}. Πόσο είναι το άθροισμα των ${v.n} πρώτων όρων;`, `An arithmetic progression has α₁ = ${s.n(N(v.a))} and ω = ${s.n(N(v.d))}. What is the sum of its first ${v.n} terms?`) : s.t(`Γεωμετρική πρόοδος έχει α₁ = ${s.n(N(v.a))} και λόγο λ = ${s.n(N(v.l))}. Πόσο είναι το άθροισμα των ${v.n} πρώτων όρων;`, `A geometric progression has α₁ = ${s.n(N(v.a))} and the ratio λ = ${s.n(N(v.l))}. What is the sum of its first ${v.n} terms?`)),
    how: (v, s, x) => (v.kind === 'arithmetic' ? [`$S_\\nu = \\dfrac{\\nu}{2}[2\\alpha_1 + (\\nu - 1)\\omega] = \\dfrac{${v.n}}{2}[${s.m(2 * N(v.a))} + ${N(v.n) - 1} \\cdot ${s.m(N(v.d))}] = ${s.m(x)}$`] : [`$S_\\nu = \\alpha_1\\dfrac{\\lambda^\\nu - 1}{\\lambda - 1} = ${s.m(N(v.a))} \\cdot \\dfrac{${s.m(N(v.l))}^{${v.n}} - 1}{${s.m(N(v.l))} - 1} = ${s.m(x)}$`]),
    slips: (v, s) => [{ v: series(v).terms[N(v.n) - 1], say: s.t('Αυτός είναι ο τελευταίος όρος, όχι το άθροισμα.', 'That is the last term, not the sum.') }],
  }),
  goal({
    id: 'series-limit', lab: 'progressions', keep: ['kind', 'a'], tol: 0.012,
    make: (r) => ({ kind: 'geometric', a: r.int(1, 8), d: 1.5, l: r.pick([-0.5, 0.2, 0.5, 0.6, 0.7, 0.8]), n: 15, sums: true }),
    free: () => ({ l: 1.5 }),
    tests: (v) => [series(v).limit ?? NaN],
    fit: (v, s) => (Math.abs(N(v.l)) < 1 ? v : s.t('Το άθροισμα των άπειρων όρων υπάρχει μόνο όταν |λ| < 1.', 'The infinite sum exists only when |λ| < 1.')),
    ask: (v, s) => s.t(`Γεωμετρική πρόοδος έχει α₁ = ${s.n(N(v.a))}. Ρυθμίστε τον λόγο λ ώστε το άθροισμα των άπειρων όρων της να είναι ${s.n(series(v).limit!)}.`, `A geometric progression has α₁ = ${s.n(N(v.a))}. Set the ratio λ so that the sum of its infinitely many terms is ${s.n(series(v).limit!)}.`),
    how: (v, s, S) => [`$S = \\dfrac{\\alpha_1}{1 - \\lambda} \\Rightarrow \\lambda = 1 - \\dfrac{\\alpha_1}{S} = 1 - \\dfrac{${s.m(N(v.a))}}{${s.m(S)}} = ${s.m(N(v.l))}$`],
  }),

  find({
    id: 'stats-mean', lab: 'statistics',
    make: (r) => ({ data: Array.from({ length: r.int(5, 8) }, () => r.int(8, 20)).join(' '), ...data }),
    value: (v) => marks(v).mean,
    ask: (v, s) => s.t(`Οι βαθμοί μιας ομάδας είναι: ${list(v, s)}. Ποια είναι η μέση τιμή;`, `The marks of a group are: ${list(v, s)}. What is their mean?`),
    how: (v, s, x) => { const q = marks(v); return [`$\\bar{x} = \\dfrac{\\sum x_i}{\\nu} = \\dfrac{${s.m(q.mean * q.n)}}{${q.n}} = ${s.m(x)}$`]; },
    slips: (v, s) => [{ v: marks(v).median, say: s.t('Αυτή είναι η διάμεσος.', 'That is the median.') }],
  }),
  find({
    id: 'stats-median', lab: 'statistics', tol: 0,
    make: (r) => ({ data: Array.from({ length: r.int(6, 9) }, () => r.int(8, 20)).join(' '), ...data }),
    value: (v) => marks(v).median,
    ask: (v, s) => s.t(`Οι βαθμοί μιας ομάδας είναι: ${list(v, s)}. Ποια είναι η διάμεσος;`, `The marks of a group are: ${list(v, s)}. What is their median?`),
    how: (v, s, x) => { const q = marks(v); return [s.t(`Με τη σειρά: ${few(q.sorted.join(' '), s)}.`, `In order: ${few(q.sorted.join(' '), s)}.`), q.n % 2 ? s.t(`Είναι ${q.n}, περιττό πλήθος: η μεσαία είναι $${s.m(x)}$.`, `There are ${q.n}, an odd number: the middle one is $${s.m(x)}$.`) : s.t(`Είναι ${q.n}, άρτιο πλήθος: το ημιάθροισμα των δύο μεσαίων είναι $${s.m(x)}$.`, `There are ${q.n}, an even number: half the sum of the two in the middle is $${s.m(x)}$.`)]; },
    slips: (v, s) => { const xs = readNumbers(String(v.data)), h = Math.floor(xs.length / 2); return [{ v: xs.length % 2 ? xs[h] : (xs[h - 1] + xs[h]) / 2, say: s.t('Πρώτα βάλτε τις τιμές σε αύξουσα σειρά.', 'Put the values in order first.') }]; },
  }),
  find({
    id: 'stats-sd', lab: 'statistics',
    make: (r) => { const m = r.int(9, 14), k = r.pick([1, 2]); return { data: r.pick([[-3, -1, -1, -1, 0, 0, 2, 4], [-1, -1, 1, 1], [-2, -1, 0, 1, 2], [-3, -1, 1, 3], [-2, 0, 0, 2]]).map((x) => m + k * x).join(' '), ...data }; },
    value: (v) => marks(v).sd,
    fit: (v) => ({ ...v, ...data }),
    ask: (v, s) => s.t(`Δίνονται οι τιμές: ${list(v, s)}. Πόση είναι η τυπική απόκλιση;`, `Let the values be: ${list(v, s)}. What is their standard deviation?`),
    how: (v, s, x) => { const q = marks(v); return [`$\\bar{x} = ${s.m(q.mean)}$`, `$s^2 = \\dfrac{\\sum (x_i - \\bar{x})^2}{\\nu} = \\dfrac{${s.m(q.variance * q.n)}}{${q.n}} = ${s.m(q.variance)}$`, `$s = \\sqrt{${s.m(q.variance)}} = ${s.m(x)}$`]; },
    slips: (v, s) => { const q = marks(v); return [{ v: q.variance, say: s.t('Αυτή είναι η διακύμανση. Η τυπική απόκλιση είναι η ρίζα της.', 'That is the variance. The standard deviation is its root.') }, { v: Math.sqrt((q.variance * q.n) / (q.n - 1)), say: s.t('Στο σχολικό βιβλίο διαιρούμε με ν, όχι με ν − 1.', 'The school book divides by ν, not by ν − 1.') }]; },
  }),
  find({
    id: 'dice-sum', lab: 'probability',
    make: (r) => ({ kind: 'two-dice', p: 0.3, n: 0, seed: r.int(1, 999), watch: r.pick([3, 4, 5, 6, 7, 8, 9, 10, 11]) }),
    value: (v) => chances('two-dice').find((c) => c.value === N(v.watch))!.p,
    ask: (v, s) => s.t(`Ρίχνουμε δύο ζάρια. Ποια είναι η πιθανότητα το άθροισμα να είναι ${v.watch}; (κλάσμα ή δεκαδικός)`, `Two dice are thrown. What is the probability that they add up to ${v.watch}? (a fraction or a decimal)`),
    how: (v, s, p) => { const k = Math.round(p * 36), pairs = Array.from({ length: 6 }, (_, i) => [i + 1, N(v.watch) - i - 1]).filter(([, b]) => b >= 1 && b <= 6); return [s.t(`Ευνοϊκά: ${pairs.map((q) => `(${q.join(', ')})`).join(' ')}: ${k} από τα 36.`, `The ones that fit: ${pairs.map((q) => `(${q.join(', ')})`).join(' ')}: ${k} out of 36.`), `$P = \\dfrac{${k}}{36} = ${s.m(p)}$`]; },
    slips: (_v, s) => [{ v: 1 / 11, say: s.t('Τα 11 αθροίσματα δεν είναι ισοπίθανα. Μετρήστε τα 36 ζευγάρια.', 'The 11 sums are not equally likely. Count the 36 pairs.') }],
  }),
];

/* ---------- Biology ---------- */

const CODONS = ['GCT', 'TTC', 'GGA', 'CTG', 'AAG', 'CCA', 'TCT', 'GAA', 'CAC', 'GTC'];
const BIOLOGY: Template[] = [
  find({
    id: 'gene-length', lab: 'dna', tol: 0,
    make: (r) => { const gene = `${r.pick(['CC', 'GCA', 'TTC', 'C'])}ATG${Array.from({ length: r.int(2, 5) }, () => r.pick(CODONS)).join('')}${r.pick(['TAA', 'TAG', 'TGA'])}${r.pick(['CC', 'GC', 'TCG'])}`; return { gene, was: gene }; },
    value: (v) => { const x = express(String(v.gene)); return x.stopped ? x.peptide.filter((p) => p.amino !== '*').length : NaN; },
    ask: (v, s) => s.t(`Η κωδική αλυσίδα ενός μικρού γονιδίου είναι 5΄-${v.gene}-3΄. Πόσα αμινοξέα έχει το πεπτίδιο που παράγεται, πριν από κάθε τροποποίηση;`, `The coding strand of a small gene is 5′-${v.gene}-3′. How many amino acids does its peptide have, before any change to it?`),
    how: (v, s, x) => { const e = express(String(v.gene)); return [s.t(`Το mRNA είναι 5΄-${e.mrna}-3΄. Η μετάφραση αρχίζει στο AUG και πάει τρία τρία:`, `The mRNA is 5′-${e.mrna}-3′. Translation starts at AUG and goes three by three:`), e.peptide.map((p) => p.codon).join(' · '), s.t(`Το κωδικόνιο λήξης δεν δίνει αμινοξύ: μένουν ${x}.`, `The stop codon gives no amino acid: that leaves ${x}.`)]; },
    slips: (v, s) => [{ v: express(String(v.gene)).peptide.length, say: s.t('Μετρήσατε και το κωδικόνιο λήξης, που δεν δίνει αμινοξύ.', 'You counted the stop codon too, which gives no amino acid.') }, { v: Math.floor(String(v.gene).length / 3), say: s.t('Η μετάφραση δεν αρχίζει από την πρώτη βάση, αλλά από το AUG.', 'Translation does not start at the first base, but at AUG.') }],
  }),
  find({
    id: 'cross-recessive', lab: 'genetics', unit: '%',
    make: (r) => { const [mode, m, f] = r.pick([['mono', 'Aa', 'Aa'], ['mono', 'Aa', 'aa'], ['mono', 'aa', 'Aa'], ['di', 'AaBb', 'AaBb'], ['di', 'AaBb', 'aabb'], ['di', 'Aabb', 'AaBb'], ['di', 'AaBb', 'aaBb']]); return { mode, m, f, born: 0, seed: r.int(1, 999) }; },
    value: (v) => { const x = cross(String(v.m), String(v.f)); return (100 * (x.genotypes.get(v.mode === 'mono' ? 'aa' : 'aabb') ?? 0)) / x.total; },
    ask: (v, s) => (v.mode === 'mono' ? s.t(`Διασταυρώνονται άτομα ${v.m} και ${v.f}. Ποια είναι η πιθανότητα ένας απόγονος να εμφανίζει το υπολειπόμενο χαρακτηριστικό, επί τοις εκατό;`, `${v.m} and ${v.f} are crossed. What is the probability, in per cent, that a descendant shows the recessive trait?`) : s.t(`Διασταυρώνονται άτομα ${v.m} και ${v.f}, με τα δύο γονίδια σε διαφορετικά χρωμοσώματα. Ποια είναι η πιθανότητα ένας απόγονος να εμφανίζει και τα δύο υπολειπόμενα χαρακτηριστικά, επί τοις εκατό;`, `${v.m} and ${v.f} are crossed; the two genes are on different chromosomes. What is the probability, in per cent, that a descendant shows both recessive traits?`)),
    how: (v, s, x) => { const c = cross(String(v.m), String(v.f)), k = Math.round((x * c.total) / 100), who = v.mode === 'mono' ? 'aa' : 'aabb'; const g = (q: string[]) => [...new Set(q)].join(', '); return [s.t(`Γαμέτες του ${v.m}: ${g(c.mothers)}. Γαμέτες του ${v.f}: ${g(c.fathers)}.`, `Gametes of ${v.m}: ${g(c.mothers)}. Gametes of ${v.f}: ${g(c.fathers)}.`), s.t(`Στο τετράγωνο του Punnett, ${k} από τα ${c.total} είναι ${who}: ${s.n(x)} %.`, `In the Punnett square ${k} of the ${c.total} are ${who}: ${s.n(x)} %.`)]; },
    slips: (_v, s) => [{ v: 75, say: s.t('Αυτό είναι το ποσοστό με το επικρατές χαρακτηριστικό.', 'That is the share with the dominant trait.') }],
  }),
  find({
    id: 'selection-step', lab: 'selection', unit: '%',
    make: (r) => ({ start: r.pick([1, 2, 5, 10, 20]), drug: true, dose: r.pick([50, 60, 75, 80, 90]), gen: 1 }),
    value: (v) => 100 * select(N(v.start) / 100, 1, 1 - N(v.dose) / 100),
    ask: (v, s) => s.t(`Σε μια αποικία, το ${s.n(N(v.start))} % των βακτηρίων είναι ανθεκτικά σε αντιβιοτικό. Μια δόση σκοτώνει το ${s.n(N(v.dose))} % των υπόλοιπων και κανένα ανθεκτικό. Τι ποσοστό όσων επέζησαν είναι ανθεκτικά;`, `In a colony, ${s.n(N(v.start))} % of the bacteria resist an antibiotic. One dose kills ${s.n(N(v.dose))} % of the others and none of the resistant ones. What percentage of the survivors is resistant?`),
    how: (v, s, x) => { const rest = 100 - N(v.start), live = (rest * (100 - N(v.dose))) / 100; return [s.t(`Από 100 βακτήρια επιζούν τα ${s.n(N(v.start))} ανθεκτικά και ${s.n(live)} από τα υπόλοιπα.`, `Of 100 bacteria, the ${s.n(N(v.start))} resistant ones survive and ${s.n(live)} of the others.`), `$\\dfrac{${s.m(N(v.start))}}{${s.m(N(v.start))} + ${s.m(live)}} = ${s.m(x / 100)} = ${s.m(x)}\\%$`]; },
    slips: (v, s) => [{ v: N(v.start), say: s.t('Τόσα ήταν στην αρχή. Τώρα το σύνολο είναι μικρότερο.', 'That is how many there were at the start. The total is smaller now.') }],
  }),
];

/* ---------- Informatics ---------- */

const EXPR: Array<[string, string]> = [['Α ΚΑΙ (Β Ή Γ)', 'A AND (B OR C)'], ['(Α Ή Β) ΚΑΙ ΟΧΙ Γ', '(A OR B) AND NOT C'], ['ΟΧΙ (Α ΚΑΙ Β) Ή Γ', 'NOT (A AND B) OR C'], ['ΟΧΙ Α ΚΑΙ (Β Ή Γ)', 'NOT A AND (B OR C)'], ['(Α ΚΑΙ Β) Ή (Β ΚΑΙ Γ)', '(A AND B) OR (B AND C)'], ['Α Ή (ΟΧΙ Β ΚΑΙ Γ)', 'A OR (NOT B AND C)']];
const tree = (v: V) => searchTree(readNumbers(String(v.keys), 31));
const INFORMATICS: Template[] = [
  find({
    id: 'sort-count', lab: 'sorting', tol: 0,
    end: (v) => sortSteps(Array.from({ length: N(v.n) }, (_, i) => (i * 7) % 17), 'bubble').length,
    make: (r) => ({ kind: 'bubble', n: r.int(5, 16), seed: r.int(1, 99), speed: 10, ...still }),
    value: (v) => sortSteps(Array.from({ length: N(v.n) }, (_, i) => (i * 7) % 17), 'bubble').at(-1)!.compares,
    ask: (v, s) => s.t(`Η ταξινόμηση ευθείας ανταλλαγής (φυσαλίδα) εφαρμόζεται σε πίνακα ${v.n} στοιχείων. Πόσες συγκρίσεις γίνονται συνολικά;`, `Bubble sort is run on an array of ${v.n} items. How many comparisons are made altogether?`),
    how: (v, _s, x) => [`$(N - 1) + (N - 2) + \\dots + 1 = \\dfrac{N(N - 1)}{2} = \\dfrac{${v.n} \\cdot ${N(v.n) - 1}}{2} = ${x}$`],
    slips: (v, s) => [{ v: N(v.n) ** 2, say: s.t('Κάθε πέρασμα κάνει μία σύγκριση λιγότερη από το προηγούμενο.', 'Each pass makes one comparison fewer than the one before.') }, { v: N(v.n) * (N(v.n) - 1), say: s.t('Διαιρέστε με το 2: κάθε ζευγάρι συγκρίνεται μία φορά.', 'Halve it: each pair is compared once.') }],
  }),
  find({
    id: 'search-worst', lab: 'search', tol: 0,
    make: (r) => ({ n: r.int(6, 24), seed: r.int(1, 99), key: 0, step: 0 }),
    value: (v) => Math.floor(Math.log2(N(v.n))) + 1,
    ask: (v, s) => s.t(`Ένας ταξινομημένος πίνακας έχει ${v.n} στοιχεία. Πόσες θέσεις θα εξετάσει το πολύ η δυαδική αναζήτηση;`, `A sorted array has ${v.n} items. At most how many places does binary search look at?`),
    how: (v, s, x) => { const left = [N(v.n)]; while (left.at(-1)! > 1) left.push(Math.floor(left.at(-1)! / 2)); return [s.t(`Κάθε φορά μένουν το πολύ τα μισά: ${left.join(' → ')} → 0.`, `Each time at most half are left: ${left.join(' → ')} → 0.`), s.t(`Αυτά είναι ${x} βήματα.`, `That makes ${x} steps.`)]; },
    slips: (v, s) => [{ v: N(v.n), say: s.t('Τόσες εξετάζει στη χειρότερη περίπτωση η σειριακή αναζήτηση.', 'That is the worst case of serial search.') }],
  }),
  find({
    id: 'binary-from', lab: 'binary', tol: 0,
    make: (r) => ({ n: r.int(17, 255), base: '2' }),
    value: (v) => N(v.n),
    cover: () => ({ n: 0 }),
    ask: (v, s) => s.t(`Ποιος δεκαδικός αριθμός είναι ο δυαδικός ${toBase(N(v.n), 2).digits};`, `Which decimal number is the binary ${toBase(N(v.n), 2).digits}?`),
    how: (v, _s, x) => { const d = toBase(N(v.n), 2).digits; return [`$${[...d].map((c, i) => (c === '1' ? `2^{${d.length - 1 - i}}` : '')).filter(Boolean).join(' + ')} = ${[...d].map((c, i) => (c === '1' ? 2 ** (d.length - 1 - i) : 0)).filter(Boolean).join(' + ')} = ${x}$`]; },
    slips: (v, s) => [{ v: parseInt([...toBase(N(v.n), 2).digits].reverse().join(''), 2), say: s.t('Διαβάστηκε ανάποδα: το δεξιότερο ψηφίο είναι οι μονάδες.', 'It was read backwards: the digit on the right is the units.') }],
  }),
  find({
    id: 'binary-to', lab: 'binary', tol: 0,
    make: (r) => ({ n: r.int(9, 120), base: '2' }),
    value: (v) => Number(toBase(N(v.n), 2).digits),
    ask: (v, s) => s.t(`Γράψτε τον δεκαδικό ${v.n} στο δυαδικό σύστημα.`, `Write the decimal ${v.n} in binary.`),
    how: (v, s) => { const b = toBase(N(v.n), 2); return [b.steps.map((q) => `${q.from} : 2 = ${q.quotient}, ${s.t('υπόλοιπο', 'remainder')} ${q.rest}`).join(' · '), s.t(`Τα υπόλοιπα από το τελευταίο προς το πρώτο: ${b.digits}.`, `The remainders from the last to the first: ${b.digits}.`)]; },
    slips: (v, s) => [{ v: Number([...toBase(N(v.n), 2).digits].reverse().join('')), say: s.t('Τα υπόλοιπα διαβάζονται από το τελευταίο προς το πρώτο.', 'The remainders are read from the last to the first.') }],
  }),
  find({
    id: 'logic-rows', lab: 'logic', tol: 0,
    make: (r, lang) => ({ a: r.pick(EXPR)[lang === 'el' ? 0 : 1], b: '', row: 0 }),
    value: (v) => truthTable(String(v.a)).rows.filter((x) => x.out).length,
    ask: (v, s) => s.t(`Για πόσους από τους 8 συνδυασμούς τιμών των Α, Β, Γ είναι ΑΛΗΘΗΣ η έκφραση: ${v.a};`, `For how many of the 8 combinations of A, B, C is this expression TRUE: ${v.a}?`),
    how: (v, s, x) => { const t = truthTable(String(v.a)), w = (b: boolean) => (b ? s.t('Α', 'T') : s.t('Ψ', 'F')); return [s.t(`Με τη σειρά ${t.names.join(', ')} (Α = αληθής, Ψ = ψευδής) είναι αληθής στους συνδυασμούς:`, `In the order ${t.names.join(', ')} (T = true, F = false) it is true for:`), t.rows.filter((r) => r.out).map((r) => r.in.map(w).join(' ')).join(' · '), s.t(`Σύνολο: ${x}.`, `Altogether: ${x}.`)]; },
    slips: (v, s) => [{ v: truthTable(String(v.a)).rows.filter((x) => !x.out).length, say: s.t('Μετρήσατε τους συνδυασμούς όπου είναι ψευδής.', 'You counted where it is false.') }],
  }),
  find({
    id: 'tree-path', lab: 'tree', tol: 0,
    make: (r) => { const all = r.pick([[50, 30, 70, 20, 40, 60, 80, 35], [40, 20, 60, 10, 30, 50, 70, 25], [45, 25, 70, 15, 35, 60, 90, 55, 65], [60, 40, 80, 30, 50, 90, 45, 35]]); return { keys: all.join(' '), walk: 'none', step: 0, find: r.pick(all.slice(1)) }; },
    value: (v) => treePath(tree(v).root, N(v.find)).length,
    fit: (v, s) => (readNumbers(String(v.keys)).includes(N(v.find)) ? { ...v, walk: 'none', step: 0 } : s.t('Ο αριθμός που ψάχνουμε πρέπει να είναι ένας από αυτούς που μπήκαν στο δέντρο.', 'The number looked for has to be one of those put in the tree.')),
    ask: (v, s) => s.t(`Σε άδειο δυαδικό δέντρο αναζήτησης μπαίνουν με τη σειρά: ${few(String(v.keys), s)}. Με πόσους κόμβους συγκρίνεται το ${v.find} μέχρι να βρεθεί;`, `These go into an empty binary search tree in this order: ${few(String(v.keys), s)}. With how many nodes is ${v.find} compared until it is found?`),
    how: (v, s, x) => { const p = treePath(tree(v).root, N(v.find)); return [s.t('Μικρότερο αριστερά, μεγαλύτερο δεξιά:', 'Smaller to the left, greater to the right:'), `${p.join(' → ')}: ${x}`]; },
    slips: (v, s) => [{ v: treePath(tree(v).root, N(v.find)).length - 1, say: s.t('Μετράει και η σύγκριση με τον ίδιο τον κόμβο.', 'The comparison with the node itself counts too.') }],
  }),
];

/* ---------- Economics ---------- */

const models = new Map<string, SimModel>();
/** A result of an economics experiment, in the unit it is shown in. */
function result(lab: string, v: V, id: string): number {
  let m = models.get(lab);
  if (!m) {
    const b = buildSim(ECONOMICS[lab]);
    if (!b.ok) throw new Error(b.problems.join('; '));
    models.set(lab, (m = b.model));
  }
  const run = m.run(Object.fromEntries(m.spec.params.map((p) => [p.id, Number(v[`p_${p.id}`] ?? p.value)])));
  return m.results(run.at[0], 'en').find((r) => r.id === id)!.value;
}
/** Settings of a simulation carry a p_ in front. */
const S = (o: Record<string, number>): V => ({ ...Object.fromEntries(Object.entries(o).map(([k, x]) => [`p_${k}`, x])), ...still });
const E = (v: V, id: string) => N(v[`p_${id}`]);
const supply = (v: V, s: Say) => `${E(v, 'c') ? `${s.n(E(v, 'c'))} + ` : ''}${s.n(E(v, 'd'))}P`;

const ECONOMY: Template[] = [
  find({
    id: 'ppf-cost', lab: 'ppf',
    make: (r) => { const Xm = r.pick([50, 100, 200]), Ym = r.pick([40, 80, 100, 150]); return S({ Xm, Ym, n: 1, X: Xm / 5, Y: 0, dX: r.pick([5, 10, 20]) }); },
    value: (v) => result('ppf', v, 'cost'),
    fit: (v) => ({ ...v, p_n: 1, p_X: Math.round(E(v, 'Xm') / 5), p_Y: 0, p_dX: Math.min(E(v, 'dX'), Math.floor(E(v, 'Xm') / 5)) }),
    ask: (v, s) => s.t(`Η καμπύλη παραγωγικών δυνατοτήτων είναι ευθεία, από ${s.n(E(v, 'Ym'))} μονάδες Ψ ως ${s.n(E(v, 'Xm'))} μονάδες Χ. Πόσο είναι το κόστος ευκαιρίας του Χ, σε μονάδες του Ψ;`, `The production possibility curve is a straight line from ${s.n(E(v, 'Ym'))} units of Y to ${s.n(E(v, 'Xm'))} units of X. What is the opportunity cost of X, in units of Y?`),
    how: (v, s, x) => [s.t('Πόσο Ψ θυσιάζεται για μία επιπλέον μονάδα Χ. Στην ευθεία είναι παντού ίδιο:', 'How much Y is given up for one more unit of X. On a straight line it is the same everywhere:'), `$\\dfrac{\\Delta ${s.t('\\Psi', 'Y')}}{\\Delta X} = \\dfrac{${s.m(E(v, 'Ym'))}}{${s.m(E(v, 'Xm'))}} = ${s.m(x)}$`],
    slips: (v, s) => [{ v: E(v, 'Xm') / E(v, 'Ym'), say: s.t('Αυτό είναι το κόστος ευκαιρίας του Ψ σε Χ.', 'That is the opportunity cost of Y in X.') }],
  }),
  find({
    id: 'demand-shift', lab: 'demand',
    make: (r) => S({ a: r.step(80, 160, 10), b: r.int(1, 5), P1: r.step(4, 14, 2), P2: 15, s: r.pick([-40, -20, -10, 10, 20, 50]) }),
    value: (v) => result('demand', v, 'Q3'),
    fit: (v, s) => (E(v, 'a') - E(v, 'b') * E(v, 'P1') > 0 ? v : s.t('Σε αυτή την τιμή δεν ζητείται καθόλου ποσότητα.', 'At that price nothing is demanded.')),
    ask: (v, s) => s.t(`Η ζήτηση ενός αγαθού είναι Q = ${s.n(E(v, 'a'))} − ${s.n(E(v, 'b'))}P. Λόγω του εισοδήματος, η ζητούμενη ποσότητα ${E(v, 's') > 0 ? 'αυξάνεται' : 'μειώνεται'} κατά ${s.n(Math.abs(E(v, 's')))} % σε κάθε τιμή. Πόση ζητείται τώρα στην τιμή ${s.n(E(v, 'P1'))} €;`, `The demand for a good is Q = ${s.n(E(v, 'a'))} − ${s.n(E(v, 'b'))}P. Because of income, the quantity demanded ${E(v, 's') > 0 ? 'rises' : 'falls'} by ${s.n(Math.abs(E(v, 's')))} % at every price. How much is demanded now at €${s.n(E(v, 'P1'))}?`),
    how: (v, s, x) => { const q = result('demand', v, 'Q1'); return [s.t(`Πριν: $Q = ${s.m(E(v, 'a'))} - ${s.m(E(v, 'b'))} \\cdot ${s.m(E(v, 'P1'))} = ${s.m(q)}$`, `Before: $Q = ${s.m(E(v, 'a'))} - ${s.m(E(v, 'b'))} \\cdot ${s.m(E(v, 'P1'))} = ${s.m(q)}$`), s.t(`Μετά: $${s.m(1 + E(v, 's') / 100)} \\cdot ${s.m(q)} = ${s.m(x)}$`, `After: $${s.m(1 + E(v, 's') / 100)} \\cdot ${s.m(q)} = ${s.m(x)}$`)]; },
    slips: (v, s) => [{ v: result('demand', v, 'Q1'), say: s.t('Τόση ήταν πριν από τη μεταβολή.', 'That was before the change.') }, { v: (result('demand', v, 'Q1') * E(v, 's')) / 100, say: s.t('Αυτή είναι μόνο η μεταβολή.', 'That is the change only.') }],
  }),
  goal({
    id: 'demand-revenue', lab: 'demand', keep: ['p_a', 'p_b', 'p_s'], tol: 0.003,
    make: (r) => { const b = r.pick([2, 4, 5]), P = r.pick([10, 11, 12]); return S({ a: 2 * b * P, b, P1: P, P2: 15, s: 0 }); },
    free: () => ({ p_P1: 2 }),
    tests: (v) => [result('demand', v, 'S1')],
    fit: (v) => ({ ...v, p_P1: E(v, 'a') / (2 * E(v, 'b')), p_s: 0 }),
    ask: (v, s) => s.t(`Η ζήτηση είναι Q = ${s.n(E(v, 'a'))} − ${s.n(E(v, 'b'))}P. Βρείτε την τιμή P₁ στην οποία οι καταναλωτές ξοδεύουν συνολικά τα περισσότερα.`, `Demand is Q = ${s.n(E(v, 'a'))} − ${s.n(E(v, 'b'))}P. Find the price P₁ at which consumers spend the most altogether.`),
    how: (v, s, x) => [s.t('Η δαπάνη είναι μέγιστη εκεί όπου $|E_D| = 1$, στο μέσο της ευθείας:', 'Spending is greatest where $|E_D| = 1$, in the middle of the line:'), `$P = \\dfrac{\\alpha}{2\\beta} = \\dfrac{${s.m(E(v, 'a'))}}{2 \\cdot ${s.m(E(v, 'b'))}} = ${s.m(E(v, 'P1'))}$ €, $P \\cdot Q = ${s.m(x)}$ €`],
  }),
  find({
    id: 'elasticity-point', lab: 'elasticity',
    make: (r) => S({ a: r.pick([60, 80, 100]), b: r.pick([4, 5]), P1: r.int(6, 11), P2: 6 }),
    value: (v) => result('elasticity', v, 'E1'),
    fit: (v, s) => (E(v, 'a') - E(v, 'b') * E(v, 'P1') > 0 ? v : s.t('Σε αυτή την τιμή δεν ζητείται καθόλου ποσότητα.', 'At that price nothing is demanded.')),
    ask: (v, s) => s.t(`Η ζήτηση είναι Q = ${s.n(E(v, 'a'))} − ${s.n(E(v, 'b'))}P. Πόση είναι η ελαστικότητα ζήτησης ως προς την τιμή στο σημείο όπου P = ${s.n(E(v, 'P1'))} €; (με το πρόσημό της)`, `Demand is Q = ${s.n(E(v, 'a'))} − ${s.n(E(v, 'b'))}P. What is the price elasticity of demand at the point where P = €${s.n(E(v, 'P1'))}? (with its sign)`),
    how: (v, s, x) => { const q = result('elasticity', v, 'Q1'); return [`$Q = ${s.m(E(v, 'a'))} - ${s.m(E(v, 'b'))} \\cdot ${s.m(E(v, 'P1'))} = ${s.m(q)}$`, `$E_D = \\dfrac{\\Delta Q}{\\Delta P} \\cdot \\dfrac{P}{Q} = -${s.m(E(v, 'b'))} \\cdot \\dfrac{${s.m(E(v, 'P1'))}}{${s.m(q)}} = ${s.m(x)}$`]; },
    slips: (v, s) => [{ v: 1 / result('elasticity', v, 'E1'), say: s.t('Το κλάσμα μπήκε ανάποδα.', 'The fraction is upside down.') }, { v: -E(v, 'b'), say: s.t('Αυτή είναι μόνο η κλίση. Πολλαπλασιάστε με P/Q.', 'That is the slope only. Multiply by P/Q.') }],
  }),
  find({
    id: 'elasticity-arc', lab: 'elasticity',
    make: (r) => S({ a: r.pick([60, 80, 100]), b: r.pick([4, 5]), P1: r.int(4, 7), P2: r.int(8, 11) }),
    value: (v) => result('elasticity', v, 'Ea'),
    fit: (v, s) => (E(v, 'a') - E(v, 'b') * Math.max(E(v, 'P1'), E(v, 'P2')) > 0 ? v : s.t('Σε αυτή την τιμή δεν ζητείται καθόλου ποσότητα.', 'At that price nothing is demanded.')),
    ask: (v, s) => s.t(`Όταν η τιμή πάει από ${s.n(E(v, 'P1'))} € σε ${s.n(E(v, 'P2'))} €, η ζητούμενη ποσότητα πάει από ${s.n(result('elasticity', v, 'Q1'))} σε ${s.n(result('elasticity', v, 'Q2'))}. Πόση είναι η ελαστικότητα τόξου; (με το πρόσημό της)`, `When the price goes from €${s.n(E(v, 'P1'))} to €${s.n(E(v, 'P2'))}, the quantity demanded goes from ${s.n(result('elasticity', v, 'Q1'))} to ${s.n(result('elasticity', v, 'Q2'))}. What is the arc elasticity? (with its sign)`),
    how: (v, s, x) => { const [q1, q2, p1, p2] = [result('elasticity', v, 'Q1'), result('elasticity', v, 'Q2'), E(v, 'P1'), E(v, 'P2')]; return [`$E_D = \\dfrac{Q_2 - Q_1}{P_2 - P_1} \\cdot \\dfrac{P_1 + P_2}{Q_1 + Q_2} = \\dfrac{${s.m(q2 - q1)}}{${s.m(p2 - p1)}} \\cdot \\dfrac{${s.m(p1 + p2)}}{${s.m(q1 + q2)}} = ${s.m(x)}$`]; },
    slips: (v, s) => [{ v: result('elasticity', v, 'E1'), say: s.t('Αυτή είναι η ελαστικότητα στο πρώτο σημείο. Στο τόξο μπαίνουν τα αθροίσματα των τιμών και των ποσοτήτων.', 'That is the elasticity at the first point. The arc takes the sums of the prices and of the quantities.') }],
  }),
  find({
    id: 'production-average', lab: 'production',
    make: (r) => S({ L: r.int(3, 9), g: r.pick([4, 5, 6, 7, 8]), d: r.pick([0.3, 0.4, 0.5]) }),
    value: (v) => result('production', v, 'AP'),
    ask: (v, s) => s.t(`Με ${s.n(E(v, 'L'))} εργάτες το συνολικό προϊόν είναι ${s.n(result('production', v, 'TP'))} μονάδες. Πόσο είναι το μέσο προϊόν της εργασίας;`, `With ${s.n(E(v, 'L'))} workers the total product is ${s.n(result('production', v, 'TP'))} units. What is the average product of labour?`),
    how: (v, s, x) => [`$AP = \\dfrac{TP}{L} = \\dfrac{${s.m(result('production', v, 'TP'))}}{${s.m(E(v, 'L'))}} = ${s.m(x)}$`],
    slips: (v, s) => [{ v: result('production', v, 'MP'), say: s.t('Αυτό είναι το οριακό προϊόν.', 'That is the marginal product.') }],
  }),
  goal({
    id: 'production-most', lab: 'production', keep: ['p_g', 'p_d'], tol: 0.002,
    make: (r) => { const [g, d] = r.pick([[6, 0.5], [6, 0.3], [3, 0.3], [4, 0.4], [8, 0.4], [7, 0.5], [8, 0.5], [6, 0.6]]); return S({ L: g / (2 * d), g, d }); },
    free: () => ({ p_L: 1 }),
    tests: (v) => [result('production', v, 'AP')],
    fit: (v) => ({ ...v, p_L: E(v, 'g') / (2 * E(v, 'd')) }),
    ask: (v, s) => s.t(`Το συνολικό προϊόν είναι TP = ${s.n(E(v, 'g'))}L² − ${s.n(E(v, 'd'))}L³. Ρυθμίστε την εργασία L ώστε το μέσο προϊόν να είναι το μεγαλύτερο δυνατό.`, `Total product is TP = ${s.n(E(v, 'g'))}L² − ${s.n(E(v, 'd'))}L³. Set labour L so that the average product is as large as it can be.`),
    how: (v, s) => [`$AP = \\dfrac{TP}{L} = ${s.m(E(v, 'g'))}L - ${s.m(E(v, 'd'))}L^2$`, s.t(`Είναι παραβολή με κορυφή στο $L = \\dfrac{${s.m(E(v, 'g'))}}{2 \\cdot ${s.m(E(v, 'd'))}} = ${s.m(E(v, 'L'))}$. Εκεί η καμπύλη του οριακού τέμνει αυτήν του μέσου.`, `It is a parabola with its top at $L = \\dfrac{${s.m(E(v, 'g'))}}{2 \\cdot ${s.m(E(v, 'd'))}} = ${s.m(E(v, 'L'))}$. There the marginal curve crosses the average one.`)],
  }),
  find({
    id: 'costs-average', lab: 'costs', unit: '€',
    make: (r) => S({ FC: r.step(40, 300, 20), c1: r.int(25, 45), P: 30, Q: r.pick([5, 8, 10, 12, 15, 20]) }),
    value: (v) => result('costs', v, 'ATC'),
    ask: (v, s) => s.t(`Μια επιχείρηση έχει σταθερό κόστος ${s.n(E(v, 'FC'))} €. Για ${s.n(E(v, 'Q'))} μονάδες το μεταβλητό κόστος είναι ${s.n(result('costs', v, 'VC'))} €. Πόσο είναι το μέσο συνολικό κόστος;`, `A firm has a fixed cost of €${s.n(E(v, 'FC'))}. For ${s.n(E(v, 'Q'))} units its variable cost is €${s.n(result('costs', v, 'VC'))}. What is its average total cost?`),
    how: (v, s, x) => [`$TC = FC + VC = ${s.m(result('costs', v, 'TC'))}$ €`, `$ATC = \\dfrac{TC}{Q} = \\dfrac{${s.m(result('costs', v, 'TC'))}}{${s.m(E(v, 'Q'))}} = ${s.m(x)}$ €`],
    slips: (v, s) => [{ v: result('costs', v, 'AVC'), say: s.t('Αυτό είναι το μέσο μεταβλητό: λείπει το σταθερό κόστος.', 'That is the average variable cost: the fixed cost is missing.') }, { v: result('costs', v, 'TC'), say: s.t('Αυτό είναι το συνολικό κόστος. Διαιρέστε με την ποσότητα.', 'That is the total cost. Divide by the quantity.') }],
  }),
  find({
    id: 'costs-profit', lab: 'costs', unit: '€',
    make: (r) => S({ FC: r.step(40, 300, 20), c1: r.int(25, 45), P: r.int(15, 80), Q: r.pick([5, 8, 10, 12, 15, 20]) }),
    value: (v) => result('costs', v, 'win'),
    ask: (v, s) => s.t(`Μια επιχείρηση παράγει ${s.n(E(v, 'Q'))} μονάδες και τις πουλά ${s.n(E(v, 'P'))} € τη μία. Σταθερό κόστος ${s.n(E(v, 'FC'))} €, μεταβλητό ${s.n(result('costs', v, 'VC'))} €. Πόσο είναι το κέρδος; (αρνητικό αν είναι ζημία)`, `A firm makes ${s.n(E(v, 'Q'))} units and sells them at €${s.n(E(v, 'P'))} each. Its fixed cost is €${s.n(E(v, 'FC'))} and its variable cost €${s.n(result('costs', v, 'VC'))}. What is its profit? (negative for a loss)`),
    how: (v, s, x) => [`$P \\cdot Q - (FC + VC) = ${s.m(E(v, 'P') * E(v, 'Q'))} - ${s.m(result('costs', v, 'TC'))} = ${s.m(x)}$ €`],
    slips: (v, s) => [{ v: result('costs', v, 'win') + E(v, 'FC'), say: s.t('Λείπει το σταθερό κόστος.', 'The fixed cost is missing.') }, { v: E(v, 'P') * E(v, 'Q'), say: s.t('Αυτά είναι τα έσοδα.', 'That is the revenue.') }],
  }),
  find({
    id: 'market-price', lab: 'market', unit: '€',
    make: (r) => S({ a: r.step(80, 160, 10), b: r.int(1, 6), c: r.step(-20, 40, 10), d: r.int(2, 9), sD: 0, sS: 0, P: 2 }),
    value: (v) => result('market', v, 'P0'),
    fit: (v, s) => { const P0 = (E(v, 'a') - E(v, 'c')) / (E(v, 'b') + E(v, 'd')); return P0 > 0 && E(v, 'a') - E(v, 'b') * P0 > 0 ? { ...v, p_sD: 0, p_sS: 0 } : s.t('Με αυτούς τους αριθμούς η αγορά δεν έχει ισορροπία με θετική ποσότητα και τιμή.', 'With these numbers the market has no balance at a positive price and quantity.'); },
    ask: (v, s) => s.t(`Η ζήτηση είναι Q = ${s.n(E(v, 'a'))} − ${s.n(E(v, 'b'))}P και η προσφορά Q = ${supply(v, s)}. Ποια είναι η τιμή ισορροπίας;`, `Demand is Q = ${s.n(E(v, 'a'))} − ${s.n(E(v, 'b'))}P and supply is Q = ${supply(v, s)}. What is the equilibrium price?`),
    how: (v, s, x) => [`$${s.m(E(v, 'a'))} - ${s.m(E(v, 'b'))}P = ${E(v, 'c') ? `${s.m(E(v, 'c'))} + ` : ''}${s.m(E(v, 'd'))}P$`, `$P = \\dfrac{${s.m(E(v, 'a'))} - ${s.p(E(v, 'c'))}}{${s.m(E(v, 'b'))} + ${s.m(E(v, 'd'))}} = ${s.m(x)}$ €`],
    slips: (v, s) => [{ v: result('market', v, 'Q0'), say: s.t('Αυτή είναι η ποσότητα ισορροπίας.', 'That is the equilibrium quantity.') }],
  }),
  find({
    id: 'market-short', lab: 'market',
    make: (r) => { const b = r.int(2, 6), d = r.int(2, 8), P0 = r.int(6, 12), c = r.pick([0, 10, 20]); return S({ a: c + (b + d) * P0, b, c, d, sD: 0, sS: 0, P: P0 - r.int(1, 4) }); },
    value: (v) => { const x = result('market', v, 'short'); return E(v, 'a') > 160 || E(v, 'a') < 80 ? NaN : x; },
    fit: (v, s) => { const P0 = (E(v, 'a') - E(v, 'c')) / (E(v, 'b') + E(v, 'd')); return E(v, 'P') < P0 ? { ...v, p_sD: 0, p_sS: 0 } : s.t('Η ανώτατη τιμή πρέπει να είναι κάτω από την τιμή ισορροπίας, αλλιώς δεν δημιουργείται έλλειμμα.', 'The highest price allowed has to be below the balance price, or there is no shortage.'); },
    ask: (v, s) => s.t(`Η ζήτηση είναι Q = ${s.n(E(v, 'a'))} − ${s.n(E(v, 'b'))}P και η προσφορά Q = ${supply(v, s)}. Το κράτος ορίζει ανώτατη τιμή ${s.n(E(v, 'P'))} €. Πόσο είναι το έλλειμμα;`, `Demand is Q = ${s.n(E(v, 'a'))} − ${s.n(E(v, 'b'))}P and supply is Q = ${supply(v, s)}. The state sets a price ceiling of €${s.n(E(v, 'P'))}. How large is the shortage?`),
    how: (v, s, x) => { const [D, Q] = [result('market', v, 'QD'), result('market', v, 'QS')]; return [s.t(`Στην τιμή ${s.n(E(v, 'P'))} €: $Q_D = ${s.m(D)}$, $Q_S = ${s.m(Q)}$`, `At €${s.n(E(v, 'P'))}: $Q_D = ${s.m(D)}$, $Q_S = ${s.m(Q)}$`), `$Q_D - Q_S = ${s.m(x)}$`]; },
  }),
  goal({
    id: 'market-balance', lab: 'market', keep: ['p_a', 'p_b', 'p_c', 'p_d', 'p_sD', 'p_sS'], tol: 0, abs: 0.6,
    make: (r) => { const b = r.int(3, 5), d = r.int(4, 6), P = r.int(12, 13), c = r.pick([0, 10]); return S({ a: c + (b + d) * P, b, c, d, sD: 0, sS: 0, P }); },
    free: () => ({ p_P: 2 }),
    tests: (v) => [result('market', v, 'short') - result('market', v, 'extra')],
    fit: (v, s) => { const P0 = (E(v, 'a') - E(v, 'c')) / (E(v, 'b') + E(v, 'd')); return P0 > 0 && E(v, 'a') - E(v, 'b') * P0 > 0 ? { ...v, p_sD: 0, p_sS: 0, p_P: P0 } : s.t('Με αυτούς τους αριθμούς η αγορά δεν έχει ισορροπία με θετική ποσότητα και τιμή.', 'With these numbers the market has no balance at a positive price and quantity.'); },
    ask: (v, s) => s.t(`Η ζήτηση είναι Q = ${s.n(E(v, 'a'))} − ${s.n(E(v, 'b'))}P και η προσφορά Q = ${supply(v, s)}. Ρυθμίστε την τιμή της αγοράς ώστε να μην υπάρχει ούτε έλλειμμα ούτε πλεόνασμα.`, `Demand is Q = ${s.n(E(v, 'a'))} − ${s.n(E(v, 'b'))}P and supply is Q = ${supply(v, s)}. Set the price in the market so that there is neither a shortage nor a surplus.`),
    how: (v, s) => [`$Q_D = Q_S \\Rightarrow P = \\dfrac{${s.m(E(v, 'a'))} - ${s.m(E(v, 'c'))}}{${s.m(E(v, 'b'))} + ${s.m(E(v, 'd'))}} = ${s.m(E(v, 'P'))}$ €`],
  }),
  find({
    id: 'gdp-index', lab: 'gdp',
    make: (r) => { const [Pa1, Pa2] = r.pick([[5, 6], [10, 11], [10, 12], [20, 22], [20, 25], [10, 9]]), [Pb1, Pb2] = r.pick([[10, 12], [10, 13], [20, 21], [20, 24], [20, 23]]); return S({ Qa1: 100, Qa2: r.step(80, 160, 10), Pa1, Pa2, Qb1: 50, Qb2: r.step(40, 100, 10), Pb1, Pb2 }); },
    value: (v) => result('gdp', v, 'I'),
    ask: (v, s) => s.t(`Το ονομαστικό ΑΕΠ ενός έτους είναι ${s.n(result('gdp', v, 'N2'))} € και το πραγματικό του, σε τιμές του έτους βάσης, ${s.n(result('gdp', v, 'R2'))} €. Πόσος είναι ο δείκτης τιμών; (έτος βάσης = 100)`, `The nominal GDP of a year is €${s.n(result('gdp', v, 'N2'))} and its real GDP, at base-year prices, €${s.n(result('gdp', v, 'R2'))}. What is the price index? (base year = 100)`),
    how: (v, s, x) => [`$\\dfrac{${s.m(result('gdp', v, 'N2'))}}{${s.m(result('gdp', v, 'R2'))}} \\cdot 100 = ${s.m(x)}$`],
    slips: (v, s) => [{ v: 1e4 / result('gdp', v, 'I'), say: s.t('Το κλάσμα μπήκε ανάποδα: ονομαστικό προς πραγματικό.', 'The fraction is upside down: nominal over real.') }],
  }),
  find({
    id: 'gdp-real', lab: 'gdp', unit: '€',
    make: (r) => { const [Pa1, Pa2] = r.pick([[5, 6], [10, 11], [10, 12], [20, 22], [20, 25], [10, 9]]), [Pb1, Pb2] = r.pick([[10, 12], [10, 13], [20, 21], [20, 24], [20, 23]]); return S({ Qa1: 100, Qa2: r.step(80, 160, 10), Pa1, Pa2, Qb1: 50, Qb2: r.step(40, 100, 10), Pb1, Pb2 }); },
    value: (v) => result('gdp', v, 'R2'),
    ask: (v, s) => s.t(`Μια οικονομία παρήγαγε φέτος ${s.n(E(v, 'Qa2'))} μονάδες του Α (τιμή ${s.n(E(v, 'Pa2'))} €, στο έτος βάσης ${s.n(E(v, 'Pa1'))} €) και ${s.n(E(v, 'Qb2'))} του Β (τιμή ${s.n(E(v, 'Pb2'))} €, στο έτος βάσης ${s.n(E(v, 'Pb1'))} €). Πόσο είναι το πραγματικό ΑΕΠ;`, `This year an economy made ${s.n(E(v, 'Qa2'))} units of A (price €${s.n(E(v, 'Pa2'))}, in the base year €${s.n(E(v, 'Pa1'))}) and ${s.n(E(v, 'Qb2'))} of B (price €${s.n(E(v, 'Pb2'))}, in the base year €${s.n(E(v, 'Pb1'))}). What is its real GDP?`),
    how: (v, s, x) => [s.t('Ποσότητες του τρέχοντος έτους, τιμές του έτους βάσης:', 'This year’s quantities at base-year prices:'), `$${s.m(E(v, 'Qa2'))} \\cdot ${s.m(E(v, 'Pa1'))} + ${s.m(E(v, 'Qb2'))} \\cdot ${s.m(E(v, 'Pb1'))} = ${s.m(x)}$ €`],
    slips: (v, s) => [{ v: result('gdp', v, 'N2'), say: s.t('Αυτό είναι το ονομαστικό ΑΕΠ, σε φετινές τιμές.', 'That is the nominal GDP, at this year’s prices.') }],
  }),
  find({
    id: 'labour-jobless', lab: 'labour', unit: '%',
    make: (r) => S({ N: 10000, E: r.step(3500, 4500, 100), U: r.step(150, 500, 50), I1: 120, I2: 126, W: 1000 }),
    value: (v) => result('labour', v, 'u'),
    fit: (v, s) => (E(v, 'E') + E(v, 'U') <= E(v, 'N') ? v : s.t('Απασχολούμενοι και άνεργοι μαζί δεν μπορεί να είναι περισσότεροι από τον πληθυσμό.', 'The employed and the unemployed together cannot be more than the population.')),
    ask: (v, s) => s.t(`Μια χώρα έχει πληθυσμό ${s.n(E(v, 'N'))} χιλιάδες, ${s.n(E(v, 'E'))} χιλιάδες απασχολούμενους και ${s.n(E(v, 'U'))} χιλιάδες ανέργους. Πόσο είναι το ποσοστό ανεργίας;`, `A country has ${s.n(E(v, 'N'))} thousand people, ${s.n(E(v, 'E'))} thousand employed and ${s.n(E(v, 'U'))} thousand unemployed. What is its unemployment rate?`),
    how: (v, s, x) => [s.t(`Εργατικό δυναμικό: $${s.m(E(v, 'E'))} + ${s.m(E(v, 'U'))} = ${s.m(E(v, 'E') + E(v, 'U'))}$`, `Labour force: $${s.m(E(v, 'E'))} + ${s.m(E(v, 'U'))} = ${s.m(E(v, 'E') + E(v, 'U'))}$`), `$\\dfrac{${s.m(E(v, 'U'))}}{${s.m(E(v, 'E') + E(v, 'U'))}} \\cdot 100 = ${s.m(x)}\\%$`],
    slips: (v, s) => [
      { v: (100 * E(v, 'U')) / E(v, 'N'), say: s.t('Διαιρούμε με το εργατικό δυναμικό, όχι με τον πληθυσμό.', 'We divide by the labour force, not by the population.') },
      { v: (100 * E(v, 'U')) / E(v, 'E'), say: s.t('Στον παρονομαστή μπαίνουν και οι άνεργοι: είναι κι εκείνοι εργατικό δυναμικό.', 'The unemployed belong in the denominator too: they are part of the labour force.') }],
  }),
  find({
    id: 'labour-inflation', lab: 'labour', unit: '%',
    make: (r) => { const I1 = r.step(80, 160, 10); return S({ N: 10000, E: 4000, U: 500, I1, I2: I1 + r.int(2, 24), W: 1000 }); },
    value: (v) => result('labour', v, 'inf'),
    fit: (v, s) => (E(v, 'I2') > E(v, 'I1') ? v : s.t('Για πληθωρισμό ο φετινός δείκτης πρέπει να είναι μεγαλύτερος από τον περσινό.', 'For inflation this year’s index has to be bigger than last year’s.')),
    ask: (v, s) => s.t(`Ο δείκτης τιμών ήταν ${s.n(E(v, 'I1'))} πέρσι και ${s.n(E(v, 'I2'))} φέτος. Πόσος είναι ο ρυθμός πληθωρισμού;`, `The price index was ${s.n(E(v, 'I1'))} last year and is ${s.n(E(v, 'I2'))} this year. What is the rate of inflation?`),
    how: (v, s, x) => { const [a, b] = [E(v, 'I1'), E(v, 'I2')]; return [`$\\dfrac{${s.m(b)} - ${s.m(a)}}{${s.m(a)}} \\cdot 100 = ${s.m(x)}\\%$`]; },
    slips: (v, s) => { const [a, b] = [E(v, 'I1'), E(v, 'I2')]; return [{ v: b - a, say: s.t('Αυτές είναι οι μονάδες του δείκτη. Διαιρέστε με τον περσινό.', 'Those are points of the index. Divide by last year’s.') }, { v: (100 * (b - a)) / b, say: s.t('Διαιρούμε με τον περσινό δείκτη, όχι με τον φετινό.', 'We divide by last year’s index, not this year’s.') }]; },
  }),
];

export const BANK: Template[] = [...PHYSICS, ...CHEMISTRY, ...MATHS, ...BIOLOGY, ...INFORMATICS, ...ECONOMY];

/* ---------- Settings that are words, which the teacher may write anew ---------- */

export interface Word {
  /** What was typed, as the experiment keeps it. Null when it is not one. */
  read: (typed: string) => string | null;
  /** The same as it stands in the text of the exercise. */
  show: (v: string, s: Say) => string;
  /** What may be written there. */
  hint: [string, string];
}
const row = (least: number, most: number, from: number, to: number, whole: boolean) => (typed: string): string | null => {
  const xs = readNumbers(typed.replace(/·/g, ';').trim(), most + 1);
  return /^[\d\s.,;·−-]+$/.test(typed) && xs.length >= least && xs.length <= most && xs.every((x) => x >= from && x <= to && (!whole || Number.isInteger(x))) ? xs.join(' ') : null;
};
const WORDS: Record<string, Word> = {
  'derivative.f': { read: asPoly, show: inText, hint: ['ένα πολυώνυμο του x ως τον 4ο βαθμό, π.χ. 2x² − 3x + 1. Για κάθε άλλη συνάρτηση υπάρχει η Μελέτη συνάρτησης', 'a polynomial in x up to the 4th degree, e.g. 2x² − 3x + 1. For any other function use the maths studio'] },
  'statistics.data': { read: row(3, 20, 0, 1000, false), show: few, hint: ['3 ως 20 αριθμούς, π.χ. 12, 15, 9', '3 to 20 numbers, e.g. 12, 15, 9'] },
  'tree.keys': { read: (t) => { const x = row(3, 12, 1, 99, true)(t); return x && new Set(x.split(' ')).size === x.split(' ').length ? x : null; }, show: few, hint: ['3 ως 12 διαφορετικούς ακέραιους ως το 99', '3 to 12 different whole numbers up to 99'] },
  'dna.gene': { read: (t) => { const x = t.toUpperCase().replace(/[\s-]/g, '').replace(/Α/g, 'A').replace(/Τ/g, 'T'); return /^[ACGT]{9,60}$/.test(x) ? x : null; }, show: (v) => v, hint: ['9 ως 60 βάσεις A, C, G, T, με ATG και κωδικόνιο λήξης', '9 to 60 bases A, C, G, T, with ATG and a stop codon'] },
};
WORDS['integral.f'] = WORDS['derivative.f'];
export const wordOf = (lab: string, k: string): Word | undefined => WORDS[`${lab}.${k}`];

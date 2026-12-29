import type { DiagramPrim } from './types';
import { BLUE, GREEN, GREY, ORANGE, PURPLE, RED, SLATE, line, say } from './exactKit';

/** The cycles of matter in nature, as the school book has them: water over sea and land, carbon and nitrogen from one place to the next. */
export const CYCLES = ['water', 'carbon', 'nitrogen'] as const;
export type CycleKind = (typeof CYCLES)[number];

type Point = [number, number];
const poly = (pts: Point[], more: Partial<Extract<DiagramPrim, { t: 'poly' }>> = {}): DiagramPrim => ({ t: 'poly', pts, w: 2.5, ...more });
const area = (pts: Point[], fill: string, c: string, w = 2): DiagramPrim => poly(pts, { closed: true, fill, c, w });
/** An arrow through these points. */
const way = (pts: Point[], c: string, dash = false): DiagramPrim[] => [...(pts.length > 2 ? [poly(pts.slice(0, -1), { c, w: 3.2 })] : []), line(...pts[pts.length - 2], ...pts[pts.length - 1], { c, w: 3.2, arrow: 'end', ...(dash ? { dash } : {}) })];
const told = (x: number, y: number, text: string, c = SLATE, more: Parameters<typeof say>[3] = {}): DiagramPrim[] => text.split('\n').map((l, i, all) => say(x, y + (i - (all.length - 1) / 2) * 20, l, { size: 16, c, ...more }));
const cloud = (cx: number, cy: number, r: number): DiagramPrim => area(Array.from({ length: 61 }, (_, i): Point => { const a = (i * Math.PI) / 30, k = 0.84 + 0.16 * Math.abs(Math.sin(a * 3.5)); return [cx + r * k * Math.cos(a), cy + r * 0.5 * k * Math.sin(a)]; }), '#f1f5f9', GREY, 2.5);
/** A place matter stays in. */
const place = (x: number, y: number, w: number, text: string, c: string, fill: string, h = 52): DiagramPrim[] => [{ t: 'rect', x: x - w / 2, y: y - h / 2, w, h, r: 12, fill, c, sw: 2.5 }, ...text.split('\n').map((l, i, all) => say(x, y + (i - (all.length - 1) / 2) * 20, l, { size: 17, c, bold: true }))];

function water(el: boolean): DiagramPrim[] {
  const d: DiagramPrim[] = [];
  d.push(area([[-400, 118], [-60, 118], [-90, 168], [-400, 196]], '#bfdbfe', BLUE));
  d.push(area([[-60, 118], [0, 97], [60, 88], [120, 40], [175, -60], [215, -110], [255, -50], [300, 6], [350, 24], [400, 30], [400, 250], [-400, 250], [-400, 196], [-90, 168]], '#efe3c8', '#92400e'));
  d.push(area([[190, -79], [215, -110], [237, -77], [224, -84], [213, -73], [202, -84]], '#ffffff', GREY, 1.2));
  d.push(area([[-88, 180], [120, 152], [398, 142], [398, 192], [120, 202], [-90, 208]], '#93c5fd', '#60a5fa', 1));
  // The sun drives it all.
  d.push({ t: 'ellipse', cx: -350, cy: -210, rx: 27, ry: 27, fill: '#fde047', c: '#ca8a04', sw: 2.5 });
  for (let i = 0; i < 8; i++) { const a = (i * Math.PI) / 4; d.push(line(-350 + 35 * Math.cos(a), -210 + 35 * Math.sin(a), -350 + 49 * Math.cos(a), -210 + 49 * Math.sin(a), { c: '#ca8a04', w: 2.5 })); }
  d.push(cloud(-170, -190, 78), cloud(130, -205, 78));
  for (let i = 0; i < 5; i++) { const x = 76 + i * 25; for (const y of [-152, -124, -96]) if (x < 160 || y < -110) d.push(line(x + (y + 152) * -0.12, y, x + (y + 152) * -0.12 - 2.4, y + 16, { c: BLUE, w: 2.5 })); }
  // A tree gives water too.
  d.push(line(345, 26, 345, -16, { c: '#92400e', w: 6 }), { t: 'ellipse', cx: 345, cy: -34, rx: 27, ry: 30, fill: '#86efac', c: GREEN, sw: 2 });
  d.push(...way([[-285, 108], [-228, -138]], RED), ...way([[-225, 108], [-186, -138]], RED), ...told(-322, -20, el ? 'εξάτμιση' : 'evaporation', RED));
  d.push(...way([[345, -72], [226, -186]], GREEN), ...told(345, -138, el ? 'διαπνοή' : 'transpiration', GREEN));
  d.push(...told(-170, -190, el ? 'συμπύκνωση' : 'condensation'), ...way([[-84, -202], [44, -208]], GREY), ...told(-20, -228, el ? 'άνεμος' : 'wind'));
  d.push(...told(130, -205, el ? 'σύννεφα' : 'clouds'), ...told(14, -118, el ? 'βροχή, χιόνι' : 'rain, snow', BLUE));
  d.push(...way([[158, -52], [106, 26], [50, 74], [-46, 104]], BLUE), ...told(-22, 40, el ? 'επιφανειακή\nαπορροή' : 'surface\nrunoff', BLUE));
  d.push(...way([[250, -8], [250, 142]], PURPLE), ...told(300, 84, el ? 'διήθηση' : 'infiltration', PURPLE));
  d.push(...way([[215, 172], [-76, 192]], BLUE), ...told(90, 224, el ? 'υπόγεια νερά' : 'groundwater', BLUE), ...told(-260, 150, el ? 'θάλασσα' : 'sea', BLUE));
  d.push(...told(0, 284, el ? 'Ο ήλιος εξατμίζει το νερό, η βαρύτητα το φέρνει πάλι κάτω' : 'The sun evaporates the water, gravity brings it down again', SLATE, { size: 18 }));
  d.push(...told(0, 312, el ? 'Η συνολική ποσότητα του νερού μένει η ίδια' : 'The total amount of water stays the same', GREEN, { size: 18 }));
  return d;
}

function carbon(el: boolean): DiagramPrim[] {
  const d: DiagramPrim[] = [];
  d.push(...place(0, -190, 300, el ? 'CO₂ στην ατμόσφαιρα' : 'CO₂ in the air', SLATE, '#f1f5f9'));
  d.push(...place(-250, 0, 150, el ? 'Φυτά\n(παραγωγοί)' : 'Plants\n(producers)', '#15803d', '#dcfce7'), ...place(0, 0, 150, el ? 'Ζώα\n(καταναλωτές)' : 'Animals\n(consumers)', '#b45309', '#ffedd5'), ...place(330, 0, 130, el ? 'Θάλασσα' : 'Sea', BLUE, '#dbeafe'));
  d.push(...place(-125, 160, 160, el ? 'Αποικοδομητές' : 'Decomposers', '#92400e', '#efe3c8'), ...place(190, 160, 170, el ? 'Ορυκτά καύσιμα' : 'Fossil fuels', '#334155', '#e2e8f0'));
  d.push(...way([[-130, -162], [-290, -29]], GREEN), ...told(-290, -108, el ? 'φωτοσύνθεση' : 'photosynthesis', GREEN));
  d.push(...way([[-215, -29], [-78, -162]], RED), ...told(-88, -84, el ? 'αναπνοή' : 'respiration', RED));
  d.push(...way([[0, -29], [0, -162]], RED), ...told(50, -84, el ? 'αναπνοή' : 'respiration', RED));
  d.push(...way([[-173, 0], [-79, 0]], ORANGE), ...told(-126, -16, el ? 'τροφή' : 'food', ORANGE));
  d.push(...way([[-250, 29], [-172, 131]], '#92400e'), ...way([[0, 29], [-78, 131]], '#92400e'), ...told(-125, 62, el ? 'νεκρή οργανική\nύλη' : 'dead organic\nmatter', '#92400e'));
  d.push(...way([[-207, 160], [-385, 160], [-385, -190], [-154, -190]], RED), ...told(-300, 180, el ? 'αποικοδόμηση' : 'decomposition', RED));
  d.push(...way([[-43, 160], [101, 160]], GREY, true), ...told(28, 187, el ? 'εκατομμύρια\nχρόνια' : 'millions\nof years'));
  d.push(...way([[190, 131], [122, -162]], RED), ...told(214, 60, el ? 'καύσεις' : 'burning', RED));
  d.push(line(330, -29, 153, -172, { c: BLUE, w: 3.2, arrow: 'both' }), ...told(330, -112, el ? 'διάλυση και\nαποδέσμευση' : 'dissolving and\nrelease', BLUE));
  d.push(...told(0, 236, el ? 'Με τη φωτοσύνθεση τα φυτά παίρνουν CO₂ από τον αέρα και φτιάχνουν τροφή' : 'By photosynthesis plants take CO₂ from the air and make food', GREEN, { size: 18 }));
  d.push(...told(0, 264, el ? 'Οι καύσεις ορυκτών καυσίμων αυξάνουν το CO₂ της ατμόσφαιρας' : 'Burning fossil fuels raises the CO₂ of the air', SLATE, { size: 18 }));
  return d;
}

function nitrogen(el: boolean): DiagramPrim[] {
  const d: DiagramPrim[] = [], EARTH = '#92400e';
  // Both forms of the soil in one frame: the bacteria that fix nitrogen give it to the soil.
  d.push({ t: 'rect', x: 88, y: -34, w: 262, h: 236, r: 16, fill: '#faf5ea', c: '#b08968', sw: 2 }, ...told(309, 188, el ? 'έδαφος' : 'soil', EARTH));
  d.push(...place(0, -190, 320, el ? 'N₂ στην ατμόσφαιρα (78%)' : 'N₂ in the air (78%)', SLATE, '#f1f5f9'));
  d.push(...place(205, 10, 176, el ? 'Νιτρικά ιόντα NO₃⁻' : 'Nitrates NO₃⁻', PURPLE, '#ede9fe'), ...place(205, 142, 176, el ? 'Αμμωνία NH₃' : 'Ammonia NH₃', '#0f766e', '#ccfbf1'));
  d.push(...place(-105, 10, 110, el ? 'Φυτά' : 'Plants', '#15803d', '#dcfce7'), ...place(-305, 10, 110, el ? 'Ζώα' : 'Animals', '#b45309', '#ffedd5'), ...place(-205, 142, 160, el ? 'Αποικοδομητές' : 'Decomposers', EARTH, '#efe3c8'));
  d.push(...way([[40, -162], [120, -36]], GREEN), ...told(0, -98, el ? 'αζωτοδεσμευτικά\nβακτήρια' : 'nitrogen-fixing\nbacteria', GREEN));
  d.push(...way([[136, -162], [206, -36]], ORANGE), ...told(222, -110, el ? 'κεραυνοί' : 'lightning', ORANGE));
  d.push(...way([[205, 113], [205, 39]], PURPLE), ...told(275, 76, el ? 'νιτροποιητικά\nβακτήρια' : 'nitrifying\nbacteria', PURPLE));
  d.push(...way([[115, 10], [-47, 10]], GREEN), ...told(18, -6, el ? 'απορρόφηση' : 'uptake', GREEN));
  d.push(...way([[-162, 10], [-247, 10]], ORANGE), ...told(-204, -6, el ? 'τροφή' : 'food', ORANGE));
  d.push(...way([[-115, 39], [-170, 113]], EARTH), ...way([[-295, 39], [-240, 113]], EARTH), ...told(-205, 60, el ? 'νεκρή ύλη,\nαπεκκρίσεις' : 'dead matter,\nwaste', EARTH));
  d.push(...way([[-123, 142], [115, 142]], '#0f766e'), ...told(-20, 126, el ? 'αποικοδόμηση' : 'decomposition', '#0f766e'));
  d.push(...way([[295, 10], [385, 10], [385, -190], [164, -190]], RED), ...told(290, -224, el ? 'απονιτροποιητικά\nβακτήρια' : 'denitrifying\nbacteria', RED));
  d.push(...told(0, 236, el ? 'Τα φυτά δεν μπορούν να πάρουν το N₂ του αέρα, παίρνουν κυρίως νιτρικά ιόντα' : 'Plants cannot use the N₂ of the air, they mostly take in nitrates', GREEN, { size: 18 }));
  d.push(...told(0, 264, el ? 'Τα ζώα παίρνουν το άζωτο με την τροφή τους' : 'Animals get their nitrogen with their food', SLATE, { size: 18 }));
  return d;
}

export const drawCycle = (kind: CycleKind, el: boolean): DiagramPrim[] => ({ water, carbon, nitrogen })[kind](el);
export const describeCycle = (kind: CycleKind): string => ({
  water: 'evaporation from the sea and transpiration from plants, condensation into clouds, rain and snow, surface runoff, infiltration into groundwater, back to the sea',
  carbon: 'CO2 of the air goes into plants by photosynthesis and into the sea; it comes back by respiration of plants and animals, decomposition and the burning of fossil fuels',
  nitrogen: 'N2 of the air reaches the soil by nitrogen-fixing bacteria and lightning; nitrates go into plants, then animals; decomposers give ammonia, nitrifying bacteria turn it into nitrates, denitrifying bacteria give N2 back',
})[kind];

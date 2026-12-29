/**
 * Unit conversion for convert_units. Exact factors, computed on the server: the model only says
 * which value and which units, never the answer. Units are matched loosely (Greek or English
 * names, symbols, km/h, km/hr, χλμ/ώρα …).
 */
interface Unit {
  dim: string;
  /** Multiply by this to get the SI base unit (temperature uses `offset` as well). */
  factor: number;
  offset?: number;
  symbol: string;
}

const U: Record<string, Unit> = {};
function def(dim: string, symbol: string, factor: number, names: string[], offset?: number): void {
  const u = { dim, factor, offset, symbol };
  for (const n of [symbol, ...names]) U[key(n)] = u;
}
/** Case kept only where it matters (mm vs Mm is not used; m for metre, min for minute). */
function key(name: string): string {
  return name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/ς/g, 'σ')
    .replace(/\s+/g, ' ')
    .replace(/ ?(?:\/|ανα|per) ?/g, '/')
    .replace(/²/g, '2')
    .replace(/³/g, '3')
    .replace(/μ/g, 'u')
    .trim();
}

// length
def('length', 'm', 1, ['metre', 'meter', 'metres', 'meters', 'μετρο', 'μετρα']);
def('length', 'km', 1e3, ['kilometre', 'kilometer', 'kilometres', 'kilometers', 'χιλιομετρο', 'χιλιομετρα', 'χλμ']);
def('length', 'cm', 1e-2, ['centimetre', 'centimeter', 'centimetres', 'centimeters', 'εκατοστο', 'εκατοστα', 'εκ', 'εκατοστομετρο', 'εκατοστομετρα', 'ποντοι', 'ποντουσ']);
def('length', 'dm', 1e-1, ['decimetre', 'decimeter', 'δεκατομετρο', 'δεκατομετρα', 'δεκατο του μετρου']);
def('length', 'mi', 1609.344, ['mile', 'miles', 'μιλι', 'μιλια']);
def('length', 'in', 0.0254, ['inch', 'inches', 'ιντσα', 'ιντσεσ']);
def('length', 'ft', 0.3048, ['foot', 'feet', 'ποδι', 'ποδια']);
def('length', 'mm', 1e-3, ['millimetre', 'millimeter', 'millimetres', 'millimeters', 'χιλιοστο', 'χιλιοστα', 'χιλιοστομετρο', 'χιλιοστομετρα']);
def('length', 'μm', 1e-6, ['micrometre', 'micrometer', 'micron', 'μικρομετρο']);
def('length', 'nm', 1e-9, ['nanometre', 'nanometer', 'νανομετρο', 'νανομετρα']);
// time
def('time', 's', 1, ['sec', 'second', 'seconds', 'δευτερολεπτο', 'δευτερολεπτα', 'δευτ']);
def('time', 'ms', 1e-3, ['millisecond', 'milliseconds', 'χιλιοστο του δευτερολεπτου']);
def('time', 'min', 60, ['minute', 'minutes', 'λεπτο', 'λεπτα']);
def('time', 'h', 3600, ['hr', 'hour', 'hours', 'ωρα', 'ωρεσ', 'ωρασ']);
def('time', 'd', 86400, ['day', 'days', 'ημερα', 'ημερεσ', 'μερα', 'μερεσ']);
// speed
def('speed', 'm/s', 1, ['metres per second', 'meters per second', 'μετρα ανα δευτερολεπτο', 'μετρα το δευτερολεπτο', 'μετρα στο δευτερολεπτο']);
def('speed', 'km/h', 1000 / 3600, ['kmh', 'kph', 'km/hr', 'kilometres per hour', 'kilometers per hour', 'χιλιομετρα την ωρα', 'χιλιομετρα ανα ωρα', 'χιλιομετρα στην ωρα', 'χλμ την ωρα', 'χλμ/ωρα', 'χλμ/h']);
def('speed', 'cm/s', 1e-2, ['εκατοστα ανα δευτερολεπτο']);
// mass
def('mass', 'kg', 1, ['kilogram', 'kilograms', 'κιλο', 'κιλα', 'χιλιογραμμο', 'χιλιογραμμα']);
def('mass', 'g', 1e-3, ['gram', 'grams', 'γραμμαριο', 'γραμμαρια', 'γρ']);
def('mass', 'mg', 1e-6, ['milligram', 'milligrams', 'χιλιοστογραμμο']);
def('mass', 't', 1e3, ['tonne', 'tonnes', 'ton', 'τονοσ', 'τονοι', 'τονουσ', 'τονο']);
// energy
def('energy', 'J', 1, ['joule', 'joules', 'τζαουλ']);
def('energy', 'kJ', 1e3, ['kilojoule', 'kilojoules', 'κιλοτζαουλ']);
def('energy', 'cal', 4.184, ['calorie', 'calories', 'θερμιδα', 'θερμιδεσ']);
def('energy', 'kcal', 4184, ['kilocalorie', 'kilocalories', 'χιλιοθερμιδα', 'χιλιοθερμιδεσ']);
def('energy', 'eV', 1.602176634e-19, ['electronvolt', 'electron volt', 'electronvolts', 'ηλεκτρονιοβολτ']);
def('energy', 'kWh', 3.6e6, ['kilowatt hour', 'kilowatt hours', 'κιλοβατωρα', 'κιλοβατωρεσ']);
// power
def('power', 'W', 1, ['watt', 'watts', 'βατ']);
def('power', 'kW', 1e3, ['kilowatt', 'kilowatts', 'κιλοβατ']);
def('power', 'hp', 745.7, ['horsepower', 'ιπποσ', 'ιπποι']);
// force
def('force', 'N', 1, ['newton', 'newtons', 'νιουτον']);
def('force', 'kN', 1e3, ['kilonewton', 'kilonewtons', 'κιλονιουτον']);
// pressure
def('pressure', 'Pa', 1, ['pascal', 'pascals', 'πασκαλ']);
def('pressure', 'kPa', 1e3, ['kilopascal', 'kilopascals', 'κιλοπασκαλ']);
def('pressure', 'atm', 101325, ['atmosphere', 'atmospheres', 'ατμοσφαιρα', 'ατμοσφαιρεσ']);
def('pressure', 'bar', 1e5, ['μπαρ']);
def('pressure', 'mmHg', 133.322, ['torr', 'χιλιοστα υδραργυρου']);
// volume
def('volume', 'm³', 1, ['m3', 'cubic metre', 'cubic meter', 'κυβικο μετρο', 'κυβικα μετρα']);
def('volume', 'L', 1e-3, ['l', 'litre', 'liter', 'litres', 'liters', 'λιτρο', 'λιτρα']);
def('volume', 'mL', 1e-6, ['ml', 'millilitre', 'milliliter', 'millilitres', 'milliliters', 'cm3', 'cm³', 'κυβικο εκατοστο', 'κυβικα εκατοστα', 'χιλιοστολιτρο', 'χιλιοστολιτρα']);
// area
def('area', 'm²', 1, ['m2', 'square metre', 'square meter', 'τετραγωνικο μετρο', 'τετραγωνικα μετρα']);
def('area', 'cm²', 1e-4, ['cm2', 'square centimetre', 'τετραγωνικο εκατοστο', 'τετραγωνικα εκατοστα']);
def('area', 'στρ.', 1e3, ['στρεμμα', 'στρεμματα']);
def('area', 'ha', 1e4, ['hectare', 'hectares', 'εκταριο', 'εκταρια']);
def('area', 'km²', 1e6, ['km2', 'square kilometre', 'τετραγωνικο χιλιομετρο', 'τετραγωνικα χιλιομετρα']);
// angle
def('angle', 'rad', 1, ['radian', 'radians', 'ακτινιο', 'ακτινια']);
def('angle', '°', Math.PI / 180, ['deg', 'degree', 'degrees', 'μοιρα', 'μοιρεσ']);
// charge
def('charge', 'C', 1, ['coulomb', 'coulombs', 'κουλομπ']);
def('charge', 'μC', 1e-6, ['uc', 'microcoulomb', 'μικροκουλομπ']);
def('charge', 'nC', 1e-9, ['nanocoulomb', 'νανοκουλομπ']);
// frequency
def('frequency', 'Hz', 1, ['hertz', 'χερτζ']);
def('frequency', 'kHz', 1e3, ['kilohertz', 'κιλοχερτζ']);
def('frequency', 'MHz', 1e6, ['megahertz', 'μεγκαχερτζ']);
// temperature: K = value * factor + offset
def('temperature', 'K', 1, ['kelvin', 'kelvins', 'βαθμοι κελβιν', 'βαθμουσ κελβιν', 'κελβιν'], 0);
def('temperature', '°C', 1, ['celsius', 'degrees celsius', 'βαθμοι', 'βαθμουσ', 'βαθμοι κελσιου', 'βαθμουσ κελσιου', 'κελσιου', 'κελσιουσ'], 273.15);
def('temperature', '°F', 5 / 9, ['f', 'fahrenheit', 'degrees fahrenheit', 'φαρεναιτ', 'βαθμοι φαρεναιτ', 'βαθμουσ φαρεναιτ'], 273.15 - (32 * 5) / 9);

export function findUnit(name: string | undefined): Unit | null {
  if (!name) return null;
  const k = key(name.replace(/^(?:σε |σε τα |σε |in |into |to )/i, ''));
  return U[k] || U[k.replace(/^(?:τα |τον |την |το |the )/, '')] || null;
}

export function convertUnits(value: number, from: string, to: string): { value: number; from: Unit; to: Unit } | { error: string } {
  const a = findUnit(from);
  const b = findUnit(to);
  if (!a) return { error: `I don’t know the unit “${from}”.` };
  if (!b) return { error: `I don’t know the unit “${to}”.` };
  if (a.dim !== b.dim) return { error: `“${a.symbol}” and “${b.symbol}” measure different things.` };
  const base = value * a.factor + (a.offset || 0);
  return { value: (base - (b.offset || 0)) / b.factor, from: a, to: b };
}

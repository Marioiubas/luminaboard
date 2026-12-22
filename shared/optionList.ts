/**
 * Reads a list of answer options typed in one line: "Ναι, Όχι, Δεν ξέρω".
 *
 * Greek writes decimals with a comma, so "3,5 m/s, 4,5 m/s" is two options, not four. A comma
 * between two digits belongs to the number. A " | " (spaced, so |x| stays whole) or line breaks separate
 * instead of commas (a semicolon can't: in Greek it is the question mark). "1,2,3,4" can't be one
 * number, so there every comma separates.
 */
export function splitOptions(text: string, max = 20): string[] {
  const clean = (parts: string[]) => parts.map((p) => p.trim()).filter(Boolean).slice(0, max);
  if (/\s\|\s|\n/.test(text)) return clean(text.split(/\s\|\s|\n/));
  const parts = clean(text.split(/,(?!\d)|(?<!\d),/));
  if (parts.length < 2 && (text.match(/,/g) || []).length > 1) return clean(text.split(','));
  return parts;
}

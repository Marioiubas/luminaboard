/**
 * Photographs are taken by phones, which write the place and the time into them. Only the picture is
 * kept: every block that is not needed to draw it is left out. Null when it is not a whole JPEG.
 */
const LARGEST = 4096;

export function cleanJpeg(b: Buffer): Buffer | null {
  if (b.length < 200 || b[0] !== 0xff || b[1] !== 0xd8) return null;
  const keep: Buffer[] = [b.subarray(0, 2)];
  let i = 2, sized = false;
  while (i + 4 <= b.length) {
    if (b[i] !== 0xff) return null;
    const kind = b[i + 1];
    if (kind === 0xff) { i++; continue; } // padding
    const end = i + 2 + b.readUInt16BE(i + 2);
    if (kind < 0xc0 || kind === 0xd8 || kind === 0xd9 || end > b.length || end < i + 4) return null;
    if (kind >= 0xc0 && kind <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(kind)) {
      if (end - i < 10) return null;
      const h = b.readUInt16BE(i + 5), w = b.readUInt16BE(i + 7);
      if (!h || !w || h > LARGEST || w > LARGEST) return null;
      sized = true;
    }
    // From here on it is the picture itself, up to the end mark; what a phone adds after it goes.
    if (kind === 0xda) {
      const last = b.lastIndexOf(Buffer.from([0xff, 0xd9]));
      if (!sized || last < end) return null;
      keep.push(b.subarray(i, last + 2));
      return Buffer.concat(keep);
    }
    // APP0 says how it is drawn and APP14 which colours it has; the other APP blocks and comments say other things.
    if (!((kind >= 0xe1 && kind <= 0xef && kind !== 0xee) || kind === 0xfe)) keep.push(b.subarray(i, end));
    i = end;
  }
  return null;
}

/** From what a page sends: `data:image/jpeg;base64,…`. */
export function jpegFrom(v: unknown, most: number): Buffer | 'big' | null {
  if (typeof v !== 'string') return null;
  const m = /^data:image\/jpeg;base64,/.exec(v);
  if (!m) return null;
  if ((v.length - m[0].length) * 0.75 > most * 1.02) return 'big';
  return cleanJpeg(Buffer.from(v.slice(m[0].length), 'base64'));
}

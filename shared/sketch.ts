/** Checks for the teacher's sketch canvas (Excalidraw scene), shared by server and client. */

export const SKETCH_MAX_ELEMENTS = 4000;
export const SKETCH_MAX_BYTES = 2_500_000;

/** Element types we accept. Images and embeds are left out: they carry files or outside pages. */
export const SKETCH_ELEMENT_TYPES = new Set([
  'rectangle',
  'diamond',
  'ellipse',
  'arrow',
  'line',
  'freedraw',
  'text',
  'frame',
]);

/**
 * Keeps only plain drawing elements and drops anything too big to send to a class.
 * Returns null when the input is not a list of elements or is over the size limit.
 */
export function sanitizeSketchElements(input: unknown): unknown[] | null {
  if (!Array.isArray(input) || input.length > SKETCH_MAX_ELEMENTS) return null;
  const out: unknown[] = [];
  for (const raw of input) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) continue;
    const el = raw as Record<string, unknown>;
    if (typeof el.id !== 'string' || el.id.length > 100) continue;
    if (typeof el.type !== 'string' || !SKETCH_ELEMENT_TYPES.has(el.type)) continue;
    const copy: Record<string, unknown> = { ...el };
    if (copy.link != null && !(typeof copy.link === 'string' && /^https?:\/\//i.test(copy.link))) {
      copy.link = null;
    }
    out.push(copy);
  }
  let size = 0;
  try {
    size = JSON.stringify(out).length;
  } catch {
    return null;
  }
  return size > SKETCH_MAX_BYTES ? null : out;
}

/** Elements that are still on the canvas (Excalidraw keeps deleted ones with isDeleted). */
export function liveSketchElements(elements: unknown[]): unknown[] {
  return elements.filter((e) => !(e && typeof e === 'object' && (e as { isDeleted?: boolean }).isDeleted));
}

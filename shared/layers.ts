import type { BoardElement } from './types';

/**
 * Which item lies on top of which. An item that comes back after it was removed («αναίρεση») goes where it lay:
 * last of all, a picture would cover what was written on it.
 */

/** Puts an item on a slide: in its old place, right above another (`''` = under everything), or on top. */
export function placeElement(elements: BoardElement[], element: BoardElement, above?: string): BoardElement[] {
  if (elements.some((e) => e.id === element.id)) return elements.map((e) => (e.id === element.id ? element : e));
  const at = above === undefined ? -1 : above === '' ? 0 : elements.findIndex((e) => e.id === above) + 1;
  // What it lay on has gone meanwhile: on top.
  return at < 0 || (at === 0 && above) ? [...elements, element] : [...elements.slice(0, at), element, ...elements.slice(at)];
}

/** More removed items than this are not remembered on one slide. */
const MOST_GONE = 400;

/** The order of the items on each slide, those that were removed included. */
export class LayerOrder {
  private pages = new Map<string, { seen: BoardElement[]; order: string[]; present: Set<string> }>();

  see(pages: Array<{ id: string; elements: BoardElement[] }>): void {
    for (const { id, elements } of pages) {
      const known = this.pages.get(id);
      if (known?.seen === elements) continue;
      const present = new Set(elements.map((e) => e.id));
      // Each removed item stays right after the one it lay on.
      const gone = new Map<string, string[]>([['', []]]);
      let under = '';
      for (const was of known?.order ?? []) {
        if (present.has(was)) gone.set((under = was), []);
        else gone.get(under)!.push(was);
      }
      let order = [...gone.get('')!, ...elements.flatMap((e) => [e.id, ...(gone.get(e.id) ?? [])])];
      let over = order.length - elements.length - MOST_GONE;
      if (over > 0) order = order.filter((x) => present.has(x) || over-- <= 0);
      this.pages.set(id, { seen: elements, order, present });
    }
  }

  /** The item is about to be put on the slide: what it lies on when it comes back, `undefined` for a new one or the top one. */
  put(pageId: string, id: string): string | undefined {
    const page = this.pages.get(pageId);
    if (!page || page.present.has(id)) return undefined;
    page.present.add(id);
    const at = page.order.indexOf(id);
    if (at < 0) {
      page.order.push(id);
      return undefined;
    }
    if (!page.order.slice(at + 1).some((x) => page.present.has(x))) return undefined;
    return page.order.slice(0, at).reverse().find((x) => page.present.has(x)) ?? '';
  }
}

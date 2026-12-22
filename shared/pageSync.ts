import type { BoardElement, BoardPage } from './types';

/**
 * Slide updates without resending the slides. A deck of 12 picture slides is about 2.6 MB: sent
 * whole on every slide turn, a class of 30 pulled 70 MB each time. A screen already has everything
 * it was sent before, so an update names those slides (and the pictures, drawings and diagrams on
 * the changed slide) by id, and carries only what is new.
 */
export interface ElementRef {
  ref: string;
}
export interface PageRef {
  ref: string;
}
export type LitePage = Omit<BoardPage, 'elements'> & { elements: Array<BoardElement | ElementRef> };

export interface PagesLiteMessage {
  type: 'board:pages_lite';
  currentPageId: string;
  /** The slides in order: by id when the screen has them, else (or when changed) in full. */
  pages: Array<PageRef | LitePage>;
}

/** Large elements that never change without being sent again. */
const BY_REFERENCE = new Set<BoardElement['kind']>(['image', 'stroke', 'diagram']);

/** `known`: page and element objects every screen in the room has been sent. */
export function toPagesLite(pages: BoardPage[], changedId: string, currentPageId: string, known: WeakSet<object>): PagesLiteMessage {
  return {
    type: 'board:pages_lite',
    currentPageId,
    pages: pages.map((page) => {
      if (page.id !== changedId && known.has(page)) return { ref: page.id };
      return { ...page, elements: page.elements.map((el) => (BY_REFERENCE.has(el.kind) && known.has(el) ? { ref: el.id } : el)) };
    }),
  };
}

/** The slides after an update, or null when this screen misses something it names (it then asks for everything). */
export function applyPagesLite(have: BoardPage[], msg: Pick<PagesLiteMessage, 'pages'>): BoardPage[] | null {
  const pages = new Map(have.map((p) => [p.id, p]));
  const elements = new Map<string, BoardElement>();
  const out: BoardPage[] = [];
  for (const p of msg.pages) {
    if ('ref' in p) {
      const mine = pages.get(p.ref);
      if (!mine) return null;
      out.push(mine);
      continue;
    }
    if (!elements.size) for (const page of have) for (const el of page.elements) elements.set(el.id, el);
    const full: BoardElement[] = [];
    for (const el of p.elements) {
      const mine = 'ref' in el ? elements.get(el.ref) : el;
      if (!mine) return null;
      full.push(mine);
    }
    out.push({ ...p, elements: full });
  }
  return out;
}

/** Notes that every screen now has these slides and what is on them. */
export function markKnown(known: WeakSet<object>, pages: BoardPage[]): void {
  for (const page of pages) {
    known.add(page);
    for (const el of page.elements) known.add(el);
  }
}

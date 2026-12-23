import type { BoardPage, ClientWSMessage, TextElement } from '@shared/types';
import { t } from '../../i18n';
import { STICKY_PAPER } from '../../utils/canvasRenderer';

/** A slide of its own with one paper per group: names only. False when the slide never came. */
export function putGroupsOnBoard(groups: string[][], send: (m: ClientWSMessage) => void, pages: () => BoardPage[] | undefined, bind: (f: () => void) => () => void = (f) => f): Promise<boolean> {
  const papers = ['amber', 'sky', 'emerald', 'violet', 'rose'] as const;
  const perRow = Math.min(groups.length, 5);
  const tallest = Math.max(...groups.map((g) => g.length));
  const added: TextElement[] = groups.map((g, i) => {
    const paper = papers[i % papers.length];
    return {
      id: `vgrp-${Math.random().toString(36).slice(2, 9)}`, kind: 'text',
      x: 48 + (i % perRow) * 304, y: 140 + Math.floor(i / perRow) * (tallest * 30 + 110),
      text: `${t('Group {n}', { n: i + 1 })}\n${g.join('\n')}`,
      color: STICKY_PAPER[paper].ink, fontSize: 22, fontWeight: 'normal', boxColor: paper, createdAt: Date.now(),
    };
  });
  const before = new Set((pages() ?? []).map((p) => p.id));
  send({ type: 'board:page_add', title: t('Groups'), background: 'white' });
  const until = Date.now() + 4000;
  return new Promise((resolve) => {
    const fill = () => {
      const fresh = pages()?.find((p) => !before.has(p.id));
      if (!fresh) return void (Date.now() > until ? resolve(false) : window.setTimeout(bind(fill), 120));
      added.forEach((element) => send({ type: 'board:element_add', pageId: fresh.id, element }));
      resolve(true);
    };
    fill();
  });
}

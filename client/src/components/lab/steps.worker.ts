import { checkSteps } from '@shared/math/steps';

// Away from the page: a long solution never freezes the board.
self.onmessage = (e: MessageEvent<{ id: number; text: string; lang: 'el' | 'en' }>) => {
  const { id, text, lang } = e.data;
  try {
    self.postMessage({ id, check: checkSteps(text, lang) });
  } catch {
    self.postMessage({ id, check: null });
  }
};

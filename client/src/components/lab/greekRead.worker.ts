import { readGreek } from '@shared/lang/greekIndex';

/** Builds the list of all forms away from the page, which takes a while on a phone. */
self.onmessage = (e: MessageEvent<{ text: string }>) => self.postMessage({ text: e.data.text, found: readGreek(e.data.text) });

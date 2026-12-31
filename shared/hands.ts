import type { StudentPresence } from './types';

/** The raised hands of those who are here, first come first. */
export function raisedHands<T extends Pick<StudentPresence, 'online' | 'handAt'>>(students: T[] | undefined): T[] {
  return (students ?? []).filter((s) => s.online && s.handAt).sort((a, b) => a.handAt! - b.handAt!);
}

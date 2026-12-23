/** Θέμα 1 of the in-school papers in mathematics: five closed questions (10) and the proof of one proposition of the book (15). */
import { truth, written, type Maker, type MadeQuestion, type Rand, type Statement } from '../kit';

export interface Proof { at: string; ask: string; criteria: Array<[string, number]> }

export const firstTheme = (id: string, proofs: Proof[], statements: Statement[]): Maker => ({
  id, marks: 25, at: [...new Set([...proofs, ...statements].map((x) => x.at))],
  make: (r) => {
    const proof = r.pick(proofs);
    // Not the paragraph whose proof is asked: a statement could give a step of it away.
    return { items: [truth(r, statements.filter((s) => s.at !== proof.at), 10), written({ ...proof, marks: 15 })] };
  },
});
/** For practice on one section. */
export const proofSingles = (proofs: Proof[]): Array<{ at: string; make: (r: Rand) => MadeQuestion }> => proofs.map((p) => ({ at: p.at, make: () => ({ items: [written({ ...p, marks: 15 })] }) }));

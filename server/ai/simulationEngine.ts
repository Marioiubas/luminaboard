import { currentAIContext } from '../aiContext';
import { SIMULATION_PROMPT } from '../prompts/simulation';
import { buildSim } from '../../shared/sim/model';
import type { SimSpec } from '../../shared/sim/spec';
import { runConfiguredJsonAI } from './providerRunner';

export interface SimulationResult {
  spec: SimSpec | null;
  /** Why there is none. */
  reply?: string;
  /** What the checks said about each try, for the log and the tests. */
  problems: string[][];
}

/**
 * A request in words → a simulation that passed every check (shared/sim/model.ts), or an honest no.
 * When the first try fails, the AI gets the list of what is wrong and one chance to mend it.
 */
export async function writeSimulation(req: { request: string; previous?: unknown }): Promise<SimulationResult> {
  const request = req.request.trim().slice(0, 500);
  const problems: string[][] = [];
  if (!request) return { spec: null, reply: 'Describe what you want to simulate.', problems };
  const old = req.previous ? buildSim(req.previous) : null;
  const task = [
    old?.ok ? `The simulation now:\n${JSON.stringify(old.model.spec)}\nChange it as the teacher asks and keep the rest: ${request}` : `Teacher's request: ${request}`,
    `Language of names and sentences: ${(currentAIContext()?.language ?? (/[\u0370-\u03ff]/.test(request) ? 'el' : 'en')) === 'el' ? 'Greek' : 'English'}`,
  ].join('\n');
  let ask = task;
  for (let turn = 0; turn < 2; turn++) {
    const ai = await runConfiguredJsonAI({
      memory: false, systemPrompt: SIMULATION_PROMPT, userPrompt: ask,
      // Room to think as well: 4000 cut off two answers of nine in the live check.
      maxTokens: 8000, timeoutMs: 60_000,
    });
    if (!ai) return { spec: null, reply: 'Building a simulation needs an AI key. The ready ones are under “Set-ups”.', problems };
    const raw = (ai.raw.simulation ?? (ai.raw.views ? ai.raw : null)) as unknown;
    if (!raw) {
      const reply = typeof ai.raw.reply === 'string' ? ai.raw.reply.replace(/\s+/g, ' ').trim().slice(0, 200) : '';
      return { spec: null, reply: reply || 'I couldn’t tell what to simulate. Say which quantities change and what affects them.', problems };
    }
    const built = buildSim(raw);
    if (built.ok) return { spec: built.model.spec, problems };
    problems.push(built.problems);
    ask = `${task}\n\nYour last answer:\n${JSON.stringify(raw).slice(0, 9000)}\n\nThe app refused it:\n- ${built.problems.join('\n- ')}\nMend exactly that and send the whole simulation again.`;
  }
  console.warn(`[ai] simulation refused twice: ${problems.map((p) => p.join('; ')).join(' || ').slice(0, 400)}`);
  return { spec: null, reply: 'I tried twice, but the simulation did not pass the checks of units and numbers, so I’m not showing it. Describe it more simply, or say which law it follows.', problems };
}

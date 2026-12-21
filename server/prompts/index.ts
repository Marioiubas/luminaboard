import { LUMINA_CORE_PROMPT_VERSION } from './core';
import { LANGUAGE_PROMPT_VERSION } from './language';
import { LESSON_MEMORY_PROMPT_VERSION, MEMORY_BLOCK_VERSION } from './memory';
import { DIAGRAM_PROMPT_VERSION, FORMULA_PROMPT_VERSION, LIVE_NOTES_PROMPT_VERSION, OVERHEARD_PROMPT_VERSION, QUICK_TEST_PROMPT_VERSION, SOLVE_PROMPT_VERSION, VOICE_COMMANDS_PROMPT_VERSION } from './liveLesson';

export { languageInstruction, languageName } from './language';
export { LUMINA_CORE_PROMPT, LUMINA_CORE_PROMPT_VERSION, withCorePrompt } from './core';

/** The prompt versions this server runs, shown in /api/health so a change can be traced. */
export const PROMPT_VERSIONS = {
  core: LUMINA_CORE_PROMPT_VERSION,
  formula: FORMULA_PROMPT_VERSION,
  diagram: DIAGRAM_PROMPT_VERSION,
  liveNotes: LIVE_NOTES_PROMPT_VERSION,
  voiceCommands: VOICE_COMMANDS_PROMPT_VERSION,
  overheard: OVERHEARD_PROMPT_VERSION,
  solve: SOLVE_PROMPT_VERSION,
  quickTest: QUICK_TEST_PROMPT_VERSION,
  lessonMemory: LESSON_MEMORY_PROMPT_VERSION,
  memoryBlock: MEMORY_BLOCK_VERSION,
  language: LANGUAGE_PROMPT_VERSION,
} as const;

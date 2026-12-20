import { LUMINA_CORE_PROMPT_VERSION } from './core';
import { LIVE_NOTES_PROMPT_VERSION, QUICK_TEST_PROMPT_VERSION, VOICE_COMMANDS_PROMPT_VERSION } from './liveLesson';

export { LUMINA_CORE_PROMPT, LUMINA_CORE_PROMPT_VERSION, withCorePrompt } from './core';

/** The prompt versions this server runs, shown in /api/health so a change can be traced. */
export const PROMPT_VERSIONS = {
  core: LUMINA_CORE_PROMPT_VERSION,
  liveNotes: LIVE_NOTES_PROMPT_VERSION,
  voiceCommands: VOICE_COMMANDS_PROMPT_VERSION,
  quickTest: QUICK_TEST_PROMPT_VERSION,
} as const;

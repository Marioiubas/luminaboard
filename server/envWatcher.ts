import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ENV_PATH = path.resolve(__dirname, '../.env');

const RELOADABLE_KEYS = [
  'GEMINI_API_KEY',
  'ANTHROPIC_API_KEY',
  'GEMINI_MODEL',
  'ANTHROPIC_MODEL',
  'TUTOR_ANTHROPIC_MODEL',
  'ALLOWED_ORIGINS',
  'API_RATE_LIMIT_PER_MIN',
  'AI_RATE_LIMIT_PER_MIN',
  'AI_DAILY_QUOTA_PER_IP',
  'AI_DAILY_UNITS_PER_SCHOOL',
  'LUMINA_DEMO_CONTENT',
  'REQUIRE_AUTH',
  'WEBRTC_TURN_URLS',
  'WEBRTC_TURN_USERNAME',
  'WEBRTC_TURN_CREDENTIAL',
] as const;

function applyEnvFile(initialKeysPresent: Set<string>): void {
  if (!fs.existsSync(ENV_PATH)) return;
  try {
    const raw = fs.readFileSync(ENV_PATH, 'utf8');
    const parsed = dotenv.parse(raw);
    const changed: string[] = [];

    for (const key of RELOADABLE_KEYS) {
      const nextVal = parsed[key]?.trim();
      const prevVal = process.env[key]?.trim();
      if (nextVal) {
        if (prevVal !== nextVal) {
          process.env[key] = nextVal;
          changed.push(key);
        }
      } else if (!initialKeysPresent.has(key) && prevVal) {
        delete process.env[key];
        changed.push(`${key}(cleared)`);
      }
    }

    if (changed.length > 0) {
      const geminiReady = Boolean(process.env.GEMINI_API_KEY?.trim());
      const claudeReady = Boolean(process.env.ANTHROPIC_API_KEY?.trim());
      console.log(
        `[env] Reloaded .env (${changed.join(', ')}) — Gemini key: ${geminiReady ? 'set' : 'unset'}, Claude key: ${claudeReady ? 'set' : 'unset'}`
      );
    }
  } catch (err) {
    console.warn(
      '[env] Could not parse .env on reload:',
      err instanceof Error ? err.message : 'unknown error'
    );
  }
}

export function startDevEnvWatcher(): void {
  if (process.env.NODE_ENV === 'production') return;

  // Track keys set externally (outside .env) before watching so clearing a blank .env line stays safe
  const initialExternalKeys = new Set<string>();
  let fileParsed: Record<string, string> = {};
  if (fs.existsSync(ENV_PATH)) {
    try {
      fileParsed = dotenv.parse(fs.readFileSync(ENV_PATH, 'utf8'));
    } catch {
      fileParsed = {};
    }
  }
  for (const key of RELOADABLE_KEYS) {
    if (process.env[key]?.trim() && !fileParsed[key]?.trim()) {
      initialExternalKeys.add(key);
    }
  }

  let debounceTimer: NodeJS.Timeout | null = null;
  const triggerReload = () => {
    if (debounceTimer) clearTimeout(debounceTimer);
    debounceTimer = setTimeout(() => {
      debounceTimer = null;
      applyEnvFile(initialExternalKeys);
    }, 250);
  };

  try {
    const watchDir = path.dirname(ENV_PATH);
    const targetName = path.basename(ENV_PATH);
    fs.watch(watchDir, (_eventType, filename) => {
      if (!filename || filename === targetName) {
        triggerReload();
      }
    });
  } catch {
    // Ignore watcher setup errors on unsupported filesystems
  }
}

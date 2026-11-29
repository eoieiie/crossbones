// CONFIG-08. Loads app.config.ts / .js / .json from disk and validates it with the core.
import { readFile } from 'node:fs/promises';
import { extname, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import {
  DEFAULT_META_PHRASES,
  DEFAULT_PII_DETECTION,
  err,
  validateConfig,
  type AppConfig,
  type Result,
} from '@crossbones/core';

/** Two-person demo config used when no config file is given. */
export function demoConfig(): AppConfig {
  return {
    people: [
      { id: 'alice', name: 'Alice', role: 'founder', privateTopics: [] },
      { id: 'bob', name: 'Bob', role: 'founder', privateTopics: [] },
    ],
    actions: { send_email: { type: 'owner' } },
    metaLanguagePhrases: DEFAULT_META_PHRASES,
    piiDetection: DEFAULT_PII_DETECTION,
    contentSizeThreshold: 4000,
  };
}

export async function loadConfigFile(path: string): Promise<Result<AppConfig>> {
  const abs = resolve(path);
  let raw: unknown;
  try {
    if (extname(abs) === '.json') {
      raw = JSON.parse(await readFile(abs, 'utf8'));
    } else {
      const mod = (await import(pathToFileURL(abs).href)) as {
        default?: unknown;
        config?: unknown;
      };
      raw = mod.default ?? mod.config;
    }
  } catch (e) {
    return err('CONFIG-06', `Cannot load ${abs}: ${e instanceof Error ? e.message : String(e)}`);
  }
  return validateConfig(raw);
}

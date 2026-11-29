// People, roles, approval policy, private topics and action types for this app.
import { DEFAULT_META_PHRASES, DEFAULT_PII_DETECTION, type AppConfig } from '@crossbones/core';

export const appName = 'Crossbones App';
/** One accent color per app. */
export const accent = '#2F6F73';

export const appConfig: AppConfig = {
  people: [
    { id: 'alice', name: 'Alice', role: 'founder', privateTopics: ['runway'] },
    { id: 'bob', name: 'Bob', role: 'founder', privateTopics: [] },
  ],
  actions: { send_email: { type: 'owner' } },
  metaLanguagePhrases: DEFAULT_META_PHRASES,
  piiDetection: DEFAULT_PII_DETECTION,
  contentSizeThreshold: 4000,
};

export default appConfig;

// DUO-06 to DUO-08. Data only: people, agents, labels, policies, private topics and rules.
import { DEFAULT_META_PHRASES, DEFAULT_PII_DETECTION, type AppConfig } from '@crossbones/core';

export const appName = 'Duo Relay';
/** Duo Relay accent: amber. */
export const accent = '#C26A1B';

/** Every private topic of the app. Jun's list leaves out "moving": that topic is handled by the
 * recipient-scoped rule Jun -> Mina below, which withholds the sentence instead of blocking the draft. */
export const privateTopics = ['moving', 'family event', 'travel plans'];

export const appConfig: AppConfig = {
  people: [
    { id: 'mina', name: 'Mina', role: 'founder', privateTopics: ['travel plans'] },
    {
      id: 'jun',
      name: 'Jun',
      role: 'founder',
      privateTopics: ['moving', 'family event'],
    },
  ],
  actions: {
    send_email: { type: 'requester' },
    publish_post: { type: 'owner' },
    pay_invoice: { type: 'list', principals: ['mina', 'jun'] },
  },
  metaLanguagePhrases: DEFAULT_META_PHRASES,
  piiDetection: DEFAULT_PII_DETECTION,
  // A body above this many bytes is read in numbered parts (TEXT-04).
  contentSizeThreshold: 1200,
};

/** One agent per person. Ids match the agent tokens the local server creates. */
export const agents = [
  { id: 'mina-agent', name: "Mina's agent", principalId: 'mina' },
  { id: 'jun-agent', name: "Jun's agent", principalId: 'jun' },
];

/** Relationship rules present in the seeded workspace: owner does not send phrase to recipient. */
export const relationshipRules = [{ owner: 'jun', recipient: 'mina', phrase: 'moving' }];

export const labels = {
  appName,
  /** DUO-55. Under the app name. */
  subtitle: 'Two cofounders, two AIs. Only what you meant to share crosses between you.',
  viewerSwitch: 'Viewer',
  actAsAgent: 'Act as an agent',
  scriptedAgent: 'scripted demo agent',
  simulatedNotice: 'Simulated, nothing left this browser',
  panels: {
    /** The left column holds the viewer's own messages, delivered or still drafts (DUO-36). */
    messages: (viewerName: string): string => `${viewerName}'s messages`,
    thread: 'Thread',
    needs: 'Needs you',
  },
};

export default appConfig;

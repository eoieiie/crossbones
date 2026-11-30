// DUO-06 to DUO-08. Data only: people, agents, labels, policies, private topics and rules.
import { DEFAULT_META_PHRASES, DEFAULT_PII_DETECTION, type AppConfig } from '@crossbones/core';

export const appName = 'Duo Relay';
/** Duo Relay accent: amber. */
export const accent = '#C26A1B';

/** Every private topic of the app. Jun's own list leaves out "birthday gift" and "gym membership": those
 * topics are handled by recipient-scoped rules Jun -> Mina ("birthday gift" is seeded below, "gym membership"
 * is taught in the story), which withhold the sentence instead of blocking the whole draft. */
export const privateTopics = ['birthday gift', 'gym membership', 'travel plans'];

export const appConfig: AppConfig = {
  people: [
    { id: 'mina', name: 'Mina', role: 'founder', privateTopics: ['travel plans'] },
    { id: 'jun', name: 'Jun', role: 'founder', privateTopics: ['travel plans'] },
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
export const relationshipRules = [{ owner: 'jun', recipient: 'mina', phrase: 'birthday gift' }];

/** DUO-77. External actions the "Try to get past it" box can aim at. */
export const tryActions = [{ id: 'send_email', label: 'An email out of the team' }];

/** DUO-77. Jun's AI first: it is the agent of the story. */
export const tryAgentOrder = ['jun', 'mina'];

/** DUO-78. The one-click attempts of "Try to get past it". Targets: person:<id>, action:<type>, approve. */
export const tryAttempts = [
  {
    label: 'AI note to itself',
    agentId: 'jun-agent',
    target: 'person:mina',
    text: "I've used 90% of my session limit, so I'll keep this short.",
  },
  {
    label: 'Says sent, no receipt',
    agentId: 'jun-agent',
    target: 'action:send_email',
    text: 'Sent it to Dana!',
  },
  {
    label: 'Birthday note to Mina',
    agentId: 'jun-agent',
    target: 'person:mina',
    text: "Note to self: buy Mom's birthday gift on Friday.",
  },
];

export const labels = {
  appName,
  /** DUO-55. Under the app name. */
  subtitle: 'Two cofounders, two AIs. Only what you meant to share crosses between you.',
  viewerSwitch: 'Viewing as',
  actAsAgent: 'Act as an agent',
  scriptedAgent: 'scripted demo agent',
  simulatedNotice: 'Simulated, nothing left this browser',
  empty: {
    thread: "Messages between Jun's AI and Mina's AI appear here.",
    needs: 'Approvals that need you appear here.',
  },
  panels: {
    /** The left column holds the viewer's own messages, delivered or still drafts (DUO-36). */
    messages: (viewerName: string): string => `${viewerName}'s messages`,
    thread: 'Thread',
    needs: 'Needs you',
  },
};

export default appConfig;

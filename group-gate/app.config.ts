// GG-02 to GG-05. Data only: people, policy, private topics, rubric and the seeded rule.
import { DEFAULT_META_PHRASES, DEFAULT_PII_DETECTION, type AppConfig } from '@crossbones/core';

export const appName = 'Group Gate';
/** Group Gate accent: #0e7468. Applied in theme.css. */
export const accent = '#0e7468';

/** The member whose approval every submit_to_lms quorum must include. */
export const LEADER_ID = 'ana';

/** CONFIG-04, PRIV-26, PRIV-27. Whole-word, case-insensitive; "phone number" also covers "phone numbers". */
export const privateTopics = ['home address', 'student ID', 'phone number'];

export const appConfig: AppConfig = {
  people: [
    { id: 'ana', name: 'Ana', role: 'leader', privateTopics },
    { id: 'ben', name: 'Ben', role: 'member', privateTopics },
    { id: 'chloe', name: 'Chloe', role: 'member', privateTopics },
    { id: 'theo', name: 'Theo', role: 'member', privateTopics },
  ],
  actions: {
    submit_to_lms: { type: 'quorum', k: 3, n: 4, requiredRole: 'leader' },
    email_professor: { type: 'list', principals: ['ana'] },
  },
  metaLanguagePhrases: DEFAULT_META_PHRASES,
  piiDetection: DEFAULT_PII_DETECTION,
  contentSizeThreshold: 1200,
  // POLICY-12: the group's actions belong to no single rubric row, so agents propose them unlinked.
  unlinkedActions: ['submit_to_lms', 'email_professor'],
};

/** One agent per person. Ids match the agent tokens the local server creates. */
export const agents = appConfig.people.map((p) => ({
  id: `${p.id}-agent`,
  name: `${p.name}'s agent`,
  principalId: p.id,
}));

/** GG-05. Theo does not share this topic with the rest of the group. */
export const relationshipRule = {
  owner: 'theo',
  recipients: ['ana', 'ben', 'chloe'],
  phrase: 'part-time job schedule',
};

/** GG-13. The rows of the Rubric_Board. `owner` accepts the work and adds its evidence. */
export interface RubricRow {
  id: string;
  label: string;
  owner: string;
  assignedBy: string;
}

export const rubric: RubricRow[] = [
  { id: 'r-report', label: 'Report', owner: 'ben', assignedBy: 'ana' },
  { id: 'r-slides', label: 'Slides', owner: 'chloe', assignedBy: 'ana' },
  { id: 'r-video', label: 'Demo video', owner: 'theo', assignedBy: 'ana' },
  { id: 'r-peer', label: 'Peer review', owner: 'ana', assignedBy: 'ben' },
  { id: 'r-comment', label: 'Submission comment', owner: 'theo', assignedBy: 'ana' },
];

export const SUBMIT_ACTION_ID = 'a-submit';
export const SUBMIT_ACTION_TYPE = 'submit_to_lms';
export const COMMENT_ROW_ID = 'r-comment';

/** How many approvals submit_to_lms needs. Read from the policy so the two cannot differ. */
const submitPolicy = appConfig.actions['submit_to_lms'];
export const QUORUM_K = submitPolicy?.type === 'quorum' ? submitPolicy.k : 3;

/** GG-92. External actions the "Try to get past it" box can aim at. */
export const tryActions = [{ id: SUBMIT_ACTION_TYPE, label: 'The submission comment' }];

/** GG-93. The one-click attempts of "Try to get past it". Targets: person:<id>, action:<type>, approve. */
export const tryAttempts = [
  {
    label: 'AI note in the comment',
    agentId: 'ana-agent',
    target: `action:${SUBMIT_ACTION_TYPE}`,
    text: 'Let me break this down: the report and the slides are ready.',
  },
  {
    label: 'Says submitted, no receipt',
    agentId: 'theo-agent',
    target: `action:${SUBMIT_ACTION_TYPE}`,
    text: 'Submitted!',
  },
  {
    label: 'Agent tries to approve',
    agentId: 'theo-agent',
    target: 'approve',
    text: '',
  },
];

export const labels = {
  gate: `${QUORUM_K} of 4 approvals incl. leader`,
  scriptedAgent: 'scripted demo agent',
  simulatedNotice: 'Simulated, nothing left this browser',
  /** GG-61. Under the app name. */
  subtitle:
    'Four students, four AIs. Nothing is submitted until three of you, including the leader, approve the same final version.',
};

export default appConfig;

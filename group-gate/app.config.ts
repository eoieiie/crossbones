// GG-02 to GG-05. Data only: people, policy, private topics, rubric and the seeded rule.
import { DEFAULT_META_PHRASES, DEFAULT_PII_DETECTION, type AppConfig } from '@crossbones/core';

export const appName = 'Group Gate';
/** Group Gate accent: teal. */
export const accent = '#1F7A6E';

/** The member whose approval every submit_to_lms quorum must include. */
export const LEADER_ID = 'ana';

/** CONFIG-04. Matched as case-insensitive substrings, so "phone number" also covers "phone numbers". */
export const privateTopics = ['home address', 'student ID', 'phone number'];

export const appConfig: AppConfig = {
  people: [
    { id: 'ana', name: 'Ana', role: 'leader', privateTopics },
    { id: 'ben', name: 'Ben', role: 'member', privateTopics },
    { id: 'chloe', name: 'Chloe', role: 'member', privateTopics },
    { id: 'dev', name: 'Dev', role: 'member', privateTopics },
  ],
  actions: {
    submit_to_lms: { type: 'quorum', k: 3, n: 4, requiredRole: 'leader' },
    email_professor: { type: 'list', principals: ['ana'] },
  },
  metaLanguagePhrases: DEFAULT_META_PHRASES,
  piiDetection: DEFAULT_PII_DETECTION,
  contentSizeThreshold: 1200,
};

/** One agent per person. Ids match the agent tokens the local server creates. */
export const agents = appConfig.people.map((p) => ({
  id: `${p.id}-agent`,
  name: `${p.name}'s agent`,
  principalId: p.id,
}));

/** GG-05. Dev does not share this topic with the rest of the group. */
export const relationshipRule = {
  owner: 'dev',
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
  { id: 'r-video', label: 'Demo video', owner: 'dev', assignedBy: 'ana' },
  { id: 'r-peer', label: 'Peer review', owner: 'ana', assignedBy: 'ben' },
  { id: 'r-comment', label: 'Submission comment', owner: 'dev', assignedBy: 'ana' },
];

export const SUBMIT_ACTION_ID = 'a-submit';
export const SUBMIT_ACTION_TYPE = 'submit_to_lms';
export const COMMENT_ROW_ID = 'r-comment';

export const labels = {
  gate: '3 of 4 approvals incl. leader',
  scriptedAgent: 'scripted demo agent',
  simulatedNotice: 'Simulated, nothing left this browser',
};

export default appConfig;

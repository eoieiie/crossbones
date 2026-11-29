// DUO-09. The core parser checks the AppConfig shape; this adds the app's own cross references.
import { err, ok, validateConfig, type AppConfig, type Result } from '@crossbones/core';

export const REQUIRED_ACTIONS = ['send_email', 'publish_post', 'pay_invoice'];

export interface DuoConfigInput {
  appConfig: unknown;
  agents: Array<{ id: string; name: string; principalId: string }>;
  relationshipRules: Array<{ owner: string; recipient: string; phrase: string }>;
}

/** Returns the parsed AppConfig, or a CONFIG error whose message starts with the failing path. */
export function validateDuoConfig(input: DuoConfigInput): Result<AppConfig> {
  const parsed = validateConfig(input.appConfig);
  if (!parsed.ok) return parsed;
  const config = parsed.value;
  const ids = new Set(config.people.map((p) => p.id));
  const problems: string[] = [];
  for (const action of REQUIRED_ACTIONS) {
    if (!Object.prototype.hasOwnProperty.call(config.actions, action)) {
      problems.push(`actions.${action}: missing approval policy`);
    }
  }
  for (const [name, policy] of Object.entries(config.actions)) {
    if (policy.type === 'list') {
      policy.principals.forEach((p, i) => {
        if (!ids.has(p)) problems.push(`actions.${name}.principals[${i}]: unknown person ${p}`);
      });
    }
  }
  input.agents.forEach((a, i) => {
    if (!ids.has(a.principalId)) {
      problems.push(`agents[${i}].principalId: unknown person ${a.principalId}`);
    }
  });
  input.relationshipRules.forEach((r, i) => {
    if (!ids.has(r.owner))
      problems.push(`relationshipRules[${i}].owner: unknown person ${r.owner}`);
    if (!ids.has(r.recipient)) {
      problems.push(`relationshipRules[${i}].recipient: unknown person ${r.recipient}`);
    }
  });
  if (problems.length > 0) {
    return err(
      'CONFIG-07',
      problems.join('; '),
      `Fix: ${problems.map((p) => p.split(':')[0]).join(', ')}`
    );
  }
  return ok(config);
}

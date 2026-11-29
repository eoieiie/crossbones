// CONFIG rules: AppConfig validation. Pure; file loading belongs to adapters (CONFIG-08).
import type { AppConfig, ApprovalPolicy, Result } from './types';
import { err, ok } from './types';

export interface ConfigError {
  /** Dotted path, for example `people[1].role` */
  field: string;
  message: string;
}

function isObj(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

function nonEmptyString(v: unknown): v is string {
  return typeof v === 'string' && v.trim().length > 0;
}

function stringList(v: unknown, field: string, errors: ConfigError[]): void {
  if (!Array.isArray(v)) {
    errors.push({ field, message: 'must be an array of strings' });
    return;
  }
  v.forEach((x, i) => {
    if (!nonEmptyString(x))
      errors.push({ field: `${field}[${i}]`, message: 'must be a non-empty string' });
  });
}

function checkPolicy(p: unknown, field: string, errors: ConfigError[]): void {
  if (!isObj(p) || typeof p.type !== 'string') {
    errors.push({ field, message: 'must be an approval policy with a type' });
    return;
  }
  switch (p.type as ApprovalPolicy['type']) {
    case 'requester':
    case 'owner':
      return;
    case 'list':
      if (!Array.isArray(p.principals) || p.principals.length === 0) {
        errors.push({ field: `${field}.principals`, message: 'must be a non-empty array' });
      } else stringList(p.principals, `${field}.principals`, errors);
      return;
    case 'quorum': {
      const { k, n } = p;
      if (
        !Number.isInteger(k) ||
        !Number.isInteger(n) ||
        (k as number) < 1 ||
        (n as number) < (k as number)
      ) {
        errors.push({ field, message: 'quorum needs integers with 1 <= k <= n' });
      }
      if (p.requiredRole !== undefined && !nonEmptyString(p.requiredRole)) {
        errors.push({ field: `${field}.requiredRole`, message: 'must be a non-empty string' });
      }
      return;
    }
    case 'role':
      if (!nonEmptyString(p.role))
        errors.push({ field: `${field}.role`, message: 'must be a non-empty string' });
      return;
    default:
      errors.push({ field: `${field}.type`, message: `unknown policy type: ${String(p.type)}` });
  }
}

/** CONFIG-01 to CONFIG-07: collects every error with its field name. */
export function validateConfig(config: unknown): Result<AppConfig> {
  const errors: ConfigError[] = [];
  if (!isObj(config)) {
    return err('CONFIG-06', 'config: must be an object');
  }

  // CONFIG-02, CONFIG-04
  if (!Array.isArray(config.people) || config.people.length === 0) {
    errors.push({ field: 'people', message: 'must be a non-empty array' });
  } else {
    const seen = new Set<string>();
    config.people.forEach((p: unknown, i) => {
      const f = `people[${i}]`;
      if (!isObj(p)) {
        errors.push({ field: f, message: 'must be an object' });
        return;
      }
      if (!nonEmptyString(p.id))
        errors.push({ field: `${f}.id`, message: 'must be a non-empty string' });
      else if (seen.has(p.id)) errors.push({ field: `${f}.id`, message: `duplicate id: ${p.id}` });
      else seen.add(p.id);
      if (!nonEmptyString(p.name))
        errors.push({ field: `${f}.name`, message: 'must be a non-empty string' });
      if (!nonEmptyString(p.role))
        errors.push({ field: `${f}.role`, message: 'must be a non-empty string' });
      if (p.privateTopics !== undefined) stringList(p.privateTopics, `${f}.privateTopics`, errors);
    });
  }

  // CONFIG-03
  if (!isObj(config.actions)) {
    errors.push({ field: 'actions', message: 'must be an object of action type to policy' });
  } else {
    for (const [name, policy] of Object.entries(config.actions)) {
      checkPolicy(policy, `actions.${name}`, errors);
    }
  }

  // CONFIG-05
  const m = config.metaLanguagePhrases;
  if (!isObj(m)) {
    errors.push({ field: 'metaLanguagePhrases', message: 'must be an object' });
  } else {
    for (const key of ['english', 'korean', 'patterns'] as const) {
      stringList(m[key], `metaLanguagePhrases.${key}`, errors);
    }
    if (Array.isArray(m.patterns)) {
      m.patterns.forEach((pat: unknown, i) => {
        if (typeof pat !== 'string') return;
        try {
          new RegExp(pat);
        } catch {
          errors.push({
            field: `metaLanguagePhrases.patterns[${i}]`,
            message: 'must be a valid regular expression',
          });
        }
      });
    }
  }

  if (!isObj(config.piiDetection)) {
    errors.push({ field: 'piiDetection', message: 'must be an object' });
  } else {
    for (const key of [
      'enableEmail',
      'enablePhone',
      'enableKoreanRRN',
      'enableCreditCard',
      'enableBankAccount',
    ]) {
      if (typeof config.piiDetection[key] !== 'boolean') {
        errors.push({ field: `piiDetection.${key}`, message: 'must be a boolean' });
      }
    }
  }

  const t = config.contentSizeThreshold;
  if (typeof t !== 'number' || !Number.isInteger(t) || t < 1) {
    errors.push({ field: 'contentSizeThreshold', message: 'must be a positive integer' });
  }

  const unlinked = config.unlinkedActions;
  if (unlinked !== undefined) {
    const actionTypes = isObj(config.actions) ? Object.keys(config.actions) : [];
    if (
      !Array.isArray(unlinked) ||
      !unlinked.every((a: unknown) => typeof a === 'string' && actionTypes.includes(a))
    ) {
      errors.push({
        field: 'unlinkedActions',
        message: 'must be a list of configured action types',
      });
    }
  }

  if (errors.length > 0) {
    return err(
      'CONFIG-07',
      errors.map((e) => `${e.field}: ${e.message}`).join('; '),
      `Fix: ${errors.map((e) => e.field).join(', ')}`
    );
  }
  return ok(config as unknown as AppConfig);
}

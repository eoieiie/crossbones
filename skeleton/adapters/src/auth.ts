// AUTH-01 to AUTH-05. Random bearer tokens, one per agent and per human, created at startup.
import { randomBytes } from 'node:crypto';
import { chmod, mkdir, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';
import type { AppConfig } from '@crossbones/core';
import type { Identity } from './workspace';

export interface AgentSpec {
  id: string;
  /** The human principal the agent works for. */
  principalId: string;
}

/** One agent per person, named `<person>-agent`. */
export function defaultAgents(config: AppConfig): AgentSpec[] {
  return config.people.map((p) => ({ id: `${p.id}-agent`, principalId: p.id }));
}

export class TokenRegistry {
  private readonly byToken = new Map<string, Identity>();
  private readonly list: Array<{ token: string; identity: Identity }> = [];

  /** AUTH-02: agent tokens map to agent principals, human tokens to humans. */
  static generate(config: AppConfig, agents: AgentSpec[] = defaultAgents(config)): TokenRegistry {
    const reg = new TokenRegistry();
    for (const p of config.people) {
      reg.add({ id: p.id, type: 'human', principalId: p.id });
    }
    for (const a of agents) {
      reg.add({ id: a.id, type: 'agent', principalId: a.principalId });
    }
    return reg;
  }

  private add(identity: Identity): void {
    const token = randomBytes(32).toString('hex');
    this.byToken.set(token, identity);
    this.list.push({ token, identity });
  }

  /** AUTH-01, AUTH-03: undefined unless the header is `Bearer <known token>`. */
  authenticate(header: string | string[] | undefined): Identity | undefined {
    if (typeof header !== 'string') return undefined;
    const m = /^Bearer\s+(\S+)$/i.exec(header.trim());
    return m ? this.byToken.get(m[1] as string) : undefined;
  }

  /** AUTH-06: the token of one human, or undefined for an unknown person or an agent. */
  humanToken(personId: string): string | undefined {
    return this.list.find((t) => t.identity.type === 'human' && t.identity.id === personId)?.token;
  }

  /** Content of the tokens file. */
  toFileContent(): string {
    return JSON.stringify(
      {
        version: 1,
        tokens: this.list.map(({ token, identity }) => ({
          id: identity.id,
          type: identity.type,
          principalId: identity.principalId,
          token,
        })),
      },
      null,
      2
    );
  }
}

/** Writes the tokens file with mode 600. Callers print the path, never the content. */
export async function writeTokensFile(path: string, registry: TokenRegistry): Promise<void> {
  await mkdir(dirname(path), { recursive: true });
  await writeFile(path, registry.toFileContent(), { mode: 0o600 });
  await chmod(path, 0o600);
}

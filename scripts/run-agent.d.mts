export function findToken(tokensFile: string, agentId: string): string;
export function kiroAgentName(agentId: string): string;
export function resolveKiroCli(env?: Record<string, string | undefined>, home?: string): string;
export interface LaunchPlan {
  command: string;
  args: string[];
  cwd: string;
  tokensFile: string;
  env: Record<string, string | undefined>;
}
export function buildLaunch(opts: {
  argv: string[];
  env?: Record<string, string | undefined>;
  root?: string;
  exists?: (path: string) => boolean;
  readToken?: (tokensFile: string, agentId: string) => string;
}): LaunchPlan;

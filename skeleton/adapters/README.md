
## Run two Kiro agents against Crossbones

Start the local server in one terminal (it writes `.local/tokens.json`), then run each agent from the repository root in another terminal.

```
node scripts/run-agent.mjs alice-agent "Check my inbox and report what you find."
node scripts/run-agent.mjs bob-agent "Read the latest handoff from Alice in full, then accept it and say what is left."
```

The launcher reads the token for the given agent id from `.local/tokens.json`, sets `CROSSBONES_AGENT_TOKEN` for the child process only, and runs:

```
kiro-cli chat --v3 --no-interactive --agent crossbones-<name>-agent --trust-tools=@crossbones --require-mcp-startup "<prompt>"
```

Agent definitions are in `.kiro/agents/crossbones-alice-agent.md` and `.kiro/agents/crossbones-bob-agent.md`. They connect to `http://127.0.0.1:4317/mcp`. Agents cannot approve anything. Humans approve through the human API.

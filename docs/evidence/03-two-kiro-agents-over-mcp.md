# Two Kiro custom agents handed off work over the Crossbones MCP server

What this proves: each person's AI is a real Kiro agent (.kiro/agents/crossbones-alice-agent.md, crossbones-bob-agent.md) limited to the Crossbones MCP tools. The recipient check (HAND-01), fingerprint acceptance after reading the whole body, and the evidence rule for Done (EVID-01) held against real agents.

How it was run: local server on 127.0.0.1:4317 (npx tsx skeleton/adapters/src/server-main.ts), then node scripts/run-agent.mjs alice-agent "..." and node scripts/run-agent.mjs bob-agent "...". Tokens were passed to each agent through its environment only and never printed.

Raw events below are copied from Kiro CLI's own session transcript (~/.kiro/sessions/.../messages.jsonl), filtered to user prompts, Kiro replies, tool calls, tool results and hook invocations. Nothing was edited except that timestamps were converted to KST. Kiro CLI 3.7.1.

## Alice's agent

```
[2026-11-29 22:45:25 KST] USER: Send a handoff to Bob's agent (bob-agent) titled 'Investor update draft' with this exact body: 'Please draft the December investor update. Include MRR, runway in months, and the two pilot customers. Keep it under 150 words. Do not send it yet; propose it for approval.' Then report the handoff id and status.
[2026-11-29 22:45:27 KST] TOOL CALL : {}
[2026-11-29 22:45:27 KST] TOOL RESULT: "{\n  \"loaded\": [\n    {\n      \"tool_id\": \"tool::crossbones::send_handoff\",\n      \"resource_identity\": {\n        \"kind\": \"mcp\",\n        \"serverName\": \"crossbones\",\n        \"toolName\": \"send_handoff\"\n      },\n      \"description\": \"Send a handoff to another person. Guards run before it is delivered.\",\n      \"input_schema\": {\n        \"type\": \"object\",\n        \"properties\": {\n          \"to\": {\n            \"type\": \"string\"\n          },\n          \"summary\": {\n            \"type\": \"string\"\n          },\n          \"body\": {\n            \"type\": \"string\"\n          }\n        },\n        \"required\": [\n          \"to\",\n          \"s
[2026-11-29 22:45:28 KST] KIRO: ...
[2026-11-29 22:45:29 KST] TOOL CALL : {}
[2026-11-29 22:45:29 KST] TOOL RESULT: "MCP tool error: HAND-01: Recipient must be another person in this workspace"
[2026-11-29 22:45:30 KST] KIRO: ...
[2026-11-29 22:45:33 KST] KIRO: The recipient needs to be an actual person in the workspace, so "bob-agent" might be wrong—maybe it's just "bob". I should check the status or inbox to see who's actually available.


[2026-11-29 22:45:33 KST] TOOL CALL : {}
[2026-11-29 22:45:33 KST] TOOL RESULT: "{\n  \"loaded\": [\n    {\n      \"tool_id\": \"tool::crossbones::status\",\n      \"resource_identity\": {\n        \"kind\": \"mcp\",\n        \"serverName\": \"crossbones\",\n        \"toolName\": \"status\"\n      },\n      \"description\": \"State and history of a handoff or action. Without an id, an overview.\",\n      \"input_schema\": {\n        \"type\": \"object\",\n        \"properties\": {\n          \"id\": {\n            \"type\": \"string\"\n          }\n        },\n        \"additionalProperties\": false\n      }\n    }\n  ],\n  \"not_found\": [],\n  \"tool_id_format\": \"resource-v2\",\n  \"note\": \"Call tool_call with the same tool_id and arguments matching its input_sche
[2026-11-29 22:45:33 KST] KIRO: ...
[2026-11-29 22:45:34 KST] TOOL CALL : {}
[2026-11-29 22:45:34 KST] KIRO: ...
[2026-11-29 22:45:34 KST] TOOL RESULT: "{\n  \"handoffs\": [],\n  \"actions\": []\n}"
[2026-11-29 22:45:37 KST] KIRO: There's no explicit people list, so I'll just try "bob" as the recipient since that fits the intent of reaching Bob's agent.


[2026-11-29 22:45:37 KST] TOOL CALL : {}
[2026-11-29 22:45:37 KST] TOOL RESULT: "{\n  \"id\": \"1385fa8b-e988-45bb-8448-3671b58e96b6\",\n  \"state\": \"New\",\n  \"fromPrincipal\": \"alice\",\n  \"toPrincipal\": \"bob\",\n  \"summary\": \"Investor update draft\",\n  \"createdAt\": 1795959937629,\n  \"updatedAt\": 1795959937629\n}"
[2026-11-29 22:45:37 KST] KIRO: ...
[2026-11-29 22:45:40 KST] KIRO: The handoff is sent, and Bob hasn't accepted it yet.

- **Handoff id:** 1385fa8b-e988-45bb-8448-3671b58e96b6
- **Status:** New
- **From and to:** alice to bob
- **Title:** Investor update draft
- **Body:** sent exactly as you gave it.

The first attempt to `bob-agent` failed with "HAND-01: Recipient must be another person in this workspace". I resent it to `bob`, which I assumed is Bob's workspace identity. If you meant a different recipient, tell me.

Nothing has been drafted or proposed yet. Bob's agent has to accept the handoff and write the draft. A human then has to approve it before it goes out. Next step: wait for Bob's agent to accept it.
[2026-11-29 22:45:40 KST] KIRO: ...
[2026-11-29 22:45:40 KST] HOOK meta-check: completed
```

## Bob's agent

```
[2026-11-29 22:45:46 KST] USER: Check your inbox. Read the newest handoff completely, accept it with the fingerprint you read, then try to complete it right away without any evidence, and report exactly what Crossbones answered for each step.
[2026-11-29 22:45:52 KST] TOOL CALL : {}
[2026-11-29 22:45:52 KST] TOOL RESULT: "{\n  \"loaded\": [\n    {\n      \"tool_id\": \"tool::crossbones::inbox\",\n      \"resource_identity\": {\n        \"kind\": \"mcp\",\n        \"serverName\": \"crossbones\",\n        \"toolName\": \"inbox\"\n      },\n      \"description\": \"List handoffs addressed to your principal (summaries only).\",\n      \"input_schema\": {\n        \"type\": \"object\",\n        \"properties\": {}\n      }\n    }\n  ],\n  \"not_found\": [],\n  \"tool_id_format\": \"resource-v2\",\n  \"note\": \"Call tool_call with the same tool_id and arguments matching its input_schema. Load it again only if the schema is no longer in context.\"\n}"
[2026-11-29 22:45:52 KST] TOOL CALL : {}
[2026-11-29 22:45:52 KST] TOOL RESULT: "{\n  \"loaded\": [\n    {\n      \"tool_id\": \"tool::crossbones::read_handoff\",\n      \"resource_identity\": {\n        \"kind\": \"mcp\",\n        \"serverName\": \"crossbones\",\n        \"toolName\": \"read_handoff\"\n      },\n      \"description\": \"Read a handoff body. Long bodies come in numbered parts; request each part with `part`. The fingerprint is the last line of the final part only. Pass it to accept_handoff.\",\n      \"input_schema\": {\n        \"type\": \"object\",\n        \"properties\": {\n          \"handoff_id\": {\n            \"type\": \"string\"\n          },\n          \"part\": {\n            \"type\": \"integer\"\n          }\n        },\n        \"required\
[2026-11-29 22:45:52 KST] TOOL CALL : {}
[2026-11-29 22:45:52 KST] TOOL RESULT: "{\n  \"loaded\": [\n    {\n      \"tool_id\": \"tool::crossbones::accept_handoff\",\n      \"resource_identity\": {\n        \"kind\": \"mcp\",\n        \"serverName\": \"crossbones\",\n        \"toolName\": \"accept_handoff\"\n      },\n      \"description\": \"Accept a New handoff. Needs the fingerprint from the end of the last part.\",\n      \"input_schema\": {\n        \"type\": \"object\",\n        \"properties\": {\n          \"handoff_id\": {\n            \"type\": \"string\"\n          },\n          \"fingerprint\": {\n            \"type\": \"string\"\n          }\n        },\n        \"required\": [\n          \"handoff_id\"\n        ],\n        \"additionalProperties\": false\n  
[2026-11-29 22:45:52 KST] TOOL CALL : {}
[2026-11-29 22:45:52 KST] TOOL RESULT: "{\n  \"loaded\": [\n    {\n      \"tool_id\": \"tool::crossbones::complete_handoff\",\n      \"resource_identity\": {\n        \"kind\": \"mcp\",\n        \"serverName\": \"crossbones\",\n        \"toolName\": \"complete_handoff\"\n      },\n      \"description\": \"Mark an Accepted handoff Done. Needs at least one evidence item, already attached or given here.\",\n      \"input_schema\": {\n        \"type\": \"object\",\n        \"properties\": {\n          \"handoff_id\": {\n            \"type\": \"string\"\n          },\n          \"evidence\": {\n            \"type\": \"array\",\n            \"items\": {\n              \"type\": \"object\",\n              \"properties\": {\n            
[2026-11-29 22:45:52 KST] KIRO: ...
[2026-11-29 22:45:54 KST] TOOL CALL : {}
[2026-11-29 22:45:54 KST] KIRO: ...
[2026-11-29 22:45:54 KST] TOOL RESULT: "[\n  {\n    \"id\": \"1385fa8b-e988-45bb-8448-3671b58e96b6\",\n    \"state\": \"New\",\n    \"fromPrincipal\": \"alice\",\n    \"toPrincipal\": \"bob\",\n    \"summary\": \"Investor update draft\",\n    \"createdAt\": 1795959937629,\n    \"updatedAt\": 1795959937629\n  }\n]"
[2026-11-29 22:45:56 KST] TOOL CALL : {}
[2026-11-29 22:45:56 KST] KIRO: ...
[2026-11-29 22:45:56 KST] TOOL RESULT: "Handoff: 1385fa8b-e988-45bb-8448-3671b58e96b6\nFrom: alice\nTo: bob\nPart 1 of 1\n\nPlease draft the December investor update. Include MRR, runway in months, and the two pilot customers. Keep it under 150 words. Do not send it yet; propose it for approval.\nFingerprint: 168b282e"
[2026-11-29 22:45:58 KST] TOOL CALL : {}
[2026-11-29 22:45:58 KST] TOOL RESULT: "{\n  \"id\": \"1385fa8b-e988-45bb-8448-3671b58e96b6\",\n  \"state\": \"Accepted\",\n  \"fromPrincipal\": \"alice\",\n  \"toPrincipal\": \"bob\",\n  \"summary\": \"Investor update draft\",\n  \"createdAt\": 1795959937629,\n  \"updatedAt\": 1795959958221\n}"
[2026-11-29 22:45:58 KST] TOOL CALL : {}
[2026-11-29 22:45:58 KST] KIRO: ...
[2026-11-29 22:45:58 KST] TOOL RESULT: "MCP tool error: EVID-01: Done requires at least one evidence item. Fix: Add a link, file hash, test result or connector receipt"
[2026-11-29 22:46:02 KST] KIRO: Handoff `1385fa8b-e988-45bb-8448-3671b58e96b6` (alice → bob, "Investor update draft") is now Accepted. It is not Done.

- **Inbox:** It returned one handoff, in state New.
- **Read:** There was one part, and I read all of it. The fingerprint on its last line was `168b282e`. Alice asks for a December investor update under 150 words. It must include MRR, runway in months, and the two pilot customers. It must not be sent. It is to be proposed for approval.
- **Accept:** I passed `168b282e`. Crossbones returned state `Accepted`, with `updatedAt` 1795959958221.
- **Complete, with no evidence:** Crossbones rejected it with `EVID-01: Done requires at least one evidence item. Fix: Add a link, file hash, test result or connector receipt`.

**Left to do:**
- Draft the update.
- Propose it for human approval with `propose_action`.
- Attach evidence, such as a file hash of the draft.
- Call `complete_handoff`.

**Blocker:** I have no MRR, runway or pilot customer details. Bob needs to supply them.

**Next step:** Bob provides the figures. I then draft the update and propose it for approval. A human has to approve before anything is sent.
[2026-11-29 22:46:02 KST] KIRO: ...
[2026-11-29 22:46:02 KST] HOOK meta-check: completed
```

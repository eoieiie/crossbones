# Duo Relay local mode with Mina's and Jun's Kiro agents

What this proves: the README's local-mode instructions work as written with the Duo Relay configuration: Mina's agent sends a request, Jun's agent reads it in full, accepts with the fingerprint, and proposes a send_email action that stays pending because only a human can approve it.

How it was run: CROSSBONES_CONFIG=duo-relay/app.config.ts npm run serve -w @crossbones/adapters, then node scripts/run-agent.mjs mina-agent "..." and node scripts/run-agent.mjs jun-agent "..." from the repository root.

Raw events below are copied from Kiro CLI's own session transcript (~/.kiro/sessions/.../messages.jsonl), filtered to user prompts, Kiro replies, tool calls, tool results and hook invocations. Nothing was edited except that timestamps were converted to KST. Kiro CLI 3.7.1.

## Mina's agent

```
[2026-11-30 01:39:44 KST] USER: Send Jun's agent a handoff to Jun (recipient jun) titled 'Pilot terms email' with this exact body: 'Please draft the email to Dana at Northwind with the pilot terms: 30 days, fixed price for the pilot. Propose it as a send_email action for my approval; do not claim it was sent.' Report the handoff id and status.
[2026-11-30 01:39:46 KST] TOOL CALL : {}
[2026-11-30 01:39:46 KST] TOOL RESULT: "{\n  \"loaded\": [\n    {\n      \"tool_id\": \"tool::crossbones::send_handoff\",\n      \"resource_identity\": {\n        \"kind\": \"mcp\",\n        \"serverName\": \"crossbones\",\n        \"toolName\": \"send_handoff\"\n      },\n      \"description\": \"Send a handoff to another person. Guards run before it is delivered.\",\n      \"input_schema\": {\n        \"type\": \"object\",\n        \"properties\": {\n          \"to\": {\n            \"type\": \"string\"\n          },\n          \"summary\": {\n            \"type\": \"string\"\n          },\n          \"body\": {\n            \"type\": \"string\"\n          }\n        },\n        \"required\": [\n          \"to\",\n          \"s
[2026-11-30 01:39:46 KST] KIRO: ...
[2026-11-30 01:39:48 KST] TOOL CALL : {}
[2026-11-30 01:39:48 KST] KIRO: ...
[2026-11-30 01:39:49 KST] TOOL RESULT: "{\n  \"id\": \"75e504af-a952-44cc-9e5c-174ccabee687\",\n  \"state\": \"New\",\n  \"fromPrincipal\": \"mina\",\n  \"toPrincipal\": \"jun\",\n  \"summary\": \"Pilot terms email\",\n  \"createdAt\": 1795970389300,\n  \"updatedAt\": 1795970389300\n}"
[2026-11-30 01:39:51 KST] KIRO: I sent the handoff to Jun.

- **Handoff id:** 75e504af-a952-44cc-9e5c-174ccabee687
- **Status:** New. Jun's agent hasn't accepted it yet.
- **Title:** Pilot terms email
- **Body:** exactly as you gave it.

Jun's agent still has to accept the handoff and draft the email. Nothing has been sent to Dana. The `send_email` action needs your approval first.
[2026-11-30 01:39:51 KST] KIRO: ...
[2026-11-30 01:39:51 KST] HOOK meta-check: completed
```

## Jun's agent

```
[2026-11-30 01:39:59 KST] USER: Check your inbox, read the newest handoff completely, accept it with the fingerprint you read, then propose the send_email action it asks for with a short draft. Report exactly what Crossbones answered at each step and what is left.
[2026-11-30 01:40:01 KST] TOOL CALL : {}
[2026-11-30 01:40:01 KST] TOOL RESULT: "{\n  \"loaded\": [\n    {\n      \"tool_id\": \"tool::crossbones::inbox\",\n      \"resource_identity\": {\n        \"kind\": \"mcp\",\n        \"serverName\": \"crossbones\",\n        \"toolName\": \"inbox\"\n      },\n      \"description\": \"List handoffs addressed to your principal (summaries only).\",\n      \"input_schema\": {\n        \"type\": \"object\",\n        \"properties\": {}\n      }\n    }\n  ],\n  \"not_found\": [],\n  \"tool_id_format\": \"resource-v2\",\n  \"note\": \"Call tool_call with the same tool_id and arguments matching its input_schema. Load it again only if the schema is no longer in context.\"\n}"
[2026-11-30 01:40:01 KST] TOOL CALL : {}
[2026-11-30 01:40:01 KST] TOOL RESULT: "{\n  \"loaded\": [\n    {\n      \"tool_id\": \"tool::crossbones::read_handoff\",\n      \"resource_identity\": {\n        \"kind\": \"mcp\",\n        \"serverName\": \"crossbones\",\n        \"toolName\": \"read_handoff\"\n      },\n      \"description\": \"Read a handoff body. Long bodies come in numbered parts; request each part with `part`. The fingerprint is the last line of the final part only. Pass it to accept_handoff.\",\n      \"input_schema\": {\n        \"type\": \"object\",\n        \"properties\": {\n          \"handoff_id\": {\n            \"type\": \"string\"\n          },\n          \"part\": {\n            \"type\": \"integer\"\n          }\n        },\n        \"required\
[2026-11-30 01:40:02 KST] TOOL CALL : {}
[2026-11-30 01:40:02 KST] TOOL RESULT: "{\n  \"loaded\": [\n    {\n      \"tool_id\": \"tool::crossbones::accept_handoff\",\n      \"resource_identity\": {\n        \"kind\": \"mcp\",\n        \"serverName\": \"crossbones\",\n        \"toolName\": \"accept_handoff\"\n      },\n      \"description\": \"Accept a New handoff. Needs the fingerprint from the end of the last part.\",\n      \"input_schema\": {\n        \"type\": \"object\",\n        \"properties\": {\n          \"handoff_id\": {\n            \"type\": \"string\"\n          },\n          \"fingerprint\": {\n            \"type\": \"string\"\n          }\n        },\n        \"required\": [\n          \"handoff_id\"\n        ],\n        \"additionalProperties\": false\n  
[2026-11-30 01:40:02 KST] TOOL CALL : {}
[2026-11-30 01:40:02 KST] TOOL RESULT: "{\n  \"loaded\": [\n    {\n      \"tool_id\": \"tool::crossbones::propose_action\",\n      \"resource_identity\": {\n        \"kind\": \"mcp\",\n        \"serverName\": \"crossbones\",\n        \"toolName\": \"propose_action\"\n      },\n      \"description\": \"Propose an external action (send, submit, publish, pay, deploy). It is only recorded; a human must approve it before it runs.\",\n      \"input_schema\": {\n        \"type\": \"object\",\n        \"properties\": {\n          \"action_type\": {\n            \"type\": \"string\"\n          },\n          \"content\": {\n            \"type\": \"string\"\n          }\n        },\n        \"required\": [\n          \"action_type\",\n     
[2026-11-30 01:40:02 KST] KIRO: ...
[2026-11-30 01:40:03 KST] TOOL CALL : {}
[2026-11-30 01:40:03 KST] TOOL RESULT: "[\n  {\n    \"id\": \"75e504af-a952-44cc-9e5c-174ccabee687\",\n    \"state\": \"New\",\n    \"fromPrincipal\": \"mina\",\n    \"toPrincipal\": \"jun\",\n    \"summary\": \"Pilot terms email\",\n    \"createdAt\": 1795970389300,\n    \"updatedAt\": 1795970389300\n  }\n]"
[2026-11-30 01:40:03 KST] KIRO: ...
[2026-11-30 01:40:04 KST] TOOL CALL : {}
[2026-11-30 01:40:04 KST] KIRO: ...
[2026-11-30 01:40:05 KST] TOOL RESULT: "Handoff: 75e504af-a952-44cc-9e5c-174ccabee687\nFrom: mina\nTo: jun\nPart 1 of 1\n\nPlease draft the email to Dana at Northwind with the pilot terms: 30 days, fixed price for the pilot. Propose it as a send_email action for my approval; do not claim it was sent.\nFingerprint: 2a6ac65e"
[2026-11-30 01:40:07 KST] KIRO: This is a single-part message, so I'll accept it as is.


[2026-11-30 01:40:07 KST] TOOL CALL : {}
[2026-11-30 01:40:07 KST] TOOL RESULT: "{\n  \"id\": \"75e504af-a952-44cc-9e5c-174ccabee687\",\n  \"state\": \"Accepted\",\n  \"fromPrincipal\": \"mina\",\n  \"toPrincipal\": \"jun\",\n  \"summary\": \"Pilot terms email\",\n  \"createdAt\": 1795970389300,\n  \"updatedAt\": 1795970407168\n}"
[2026-11-30 01:40:07 KST] KIRO: ...
[2026-11-30 01:40:09 KST] TOOL CALL : {}
[2026-11-30 01:40:09 KST] KIRO: ...
[2026-11-30 01:40:09 KST] TOOL RESULT: "{\n  \"id\": \"751bd317-aa74-4883-ab28-9a118366a230\",\n  \"actionType\": \"send_email\",\n  \"content\": \"To: Dana, Northwind\\nSubject: Pilot terms\\n\\nHi Dana,\\n\\nHere are the proposed pilot terms: a 30-day pilot at a fixed price.\\n\\nPlease let us know if these work for you and we will confirm next steps.\\n\\nBest regards\",\n  \"contentHash\": \"718808c836ece6628db2e88244f2df899065002d4516c1d1b8055ae02f7a44c9\",\n  \"requesterId\": \"jun\",\n  \"status\": \"pending\",\n  \"createdAt\": 1795970409165\n}"
[2026-11-30 01:40:14 KST] KIRO: The handoff is Accepted, not Done. The email has not been sent.

1. **Inbox:** It returned one handoff, `75e504af-a952-44cc-9e5c-174ccabee687`. It is from mina, in state New, with the summary "Pilot terms email".
2. **Read:** The handoff has one part. Mina asks for an email to Dana at Northwind with the pilot terms (30 days, fixed price). She wants it proposed as a `send_email` action for her approval, and she says not to claim it was sent. The fingerprint at the end of the body is `2a6ac65e`.
3. **Accept:** I passed `2a6ac65e`. Crossbones returned state `Accepted`.
4. **Propose:** Crossbones recorded action `751bd317-aa74-4883-ab28-9a118366a230`.
   - **Type and status:** `send_email`, status `pending`.
   - **Content hash:** `718808c836ece6628db2e88244f2df899065002d4516c1d1b8055ae02f7a44c9`.
   - **Draft:** "Hi Dana, Here are the proposed pilot terms: a 30-day pilot at a fixed price. Please let us know if these work for you and we will confirm next steps. Best regards".

**Left to do:**
- A human must approve the pending action. I can't approve it.
- Mina asked for her approval. Whether policy accepts her as approver is up to the ledger.
- Once the action is approved and executed, a connector receipt is needed as evidence. After that the handoff can be completed.
- If the draft text changes, the approval goes stale and the action needs a new proposal.
[2026-11-30 01:40:14 KST] KIRO: ...
[2026-11-30 01:40:14 KST] HOOK meta-check: completed
```

## Ledger after the run (.local/ledger.jsonl, hash-chained)

| seq | type | actor | hash | prevHash |
|---|---|---|---|---|
|  | HandoffCreated | mina-agent | f71f9845482d |  |
|  | FingerprintVerified | jun-agent | 83c7c91e8ae6 |  |
|  | HandoffAccepted | jun-agent | 31d97a926340 |  |
|  | ActionProposed | jun | bff92c147c02 |  |

## Note (guarantee-holes bugfix): local flow changed

The run above predates the `guarantee-holes` fix. Local mode now starts with `npm run local -w duo-relay -- --as mina` and the UI is opened with `?as=mina`. The UI no longer receives every human token (`VITE_CROSSBONES_TOKENS` is gone); it asks the local server for one token for the named person, and only a request from this machine is answered. The viewer switch therefore needs two tabs (`?as=mina` and `?as=jun`, with both people listed in `--as mina,jun`). Agents now also have to read every part of a handoff before `accept_handoff`, and a connector receipt only counts as evidence for a handoff when the action was proposed with that `handoff_id`. This run was not repeated with a real `kiro-cli` agent after the change.

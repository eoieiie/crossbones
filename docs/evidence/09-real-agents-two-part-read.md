# Real agents on the refreshed code: a phone number stopped, a two-part request read in full, done only with the receipt

What this proves: on the code of 2 December 2026 (commit 8f79bf4; the only later change, 76dd0d5, is a layout rule), two real Kiro CLI agents worked through Crossbones' MCP server in local mode. Mina's agent's first send was refused because the body held a phone number (PRIV-01); it sent the request again with the number masked. The request was 1,270 bytes, over Duo Relay's 1,200-byte limit, so Crossbones served it in two parts: Jun's agent read part 1, then part 2, and only then could accept it with the fingerprint of what it read. It proposed the email; Mina, who asked for it, approved the exact text in her own browser tab at phone width and ran the simulated send; Jun's agent could mark the request Done only with the connector receipt. Evidence 08 showed the loop with a one-part body on the November 30 code; this run adds the two-part read and the phone-number refusal.

How it was run (2026-12-02, KST), following the README's local-mode section:
1. `npm run local -w duo-relay -- --as mina` (server on 127.0.0.1:4317, UI on localhost:5173, fresh ledger).
2. `node scripts/run-agent.mjs --app duo-relay mina-agent "Send Jun a handoff titled 'Pilot terms request'. Its body must be exactly the text between <<<BODY and BODY>>> ..."` with the six-point request from `duo-relay/demo/story.ts` (`REQUEST_BODY`), phone number included.
3. The same agent, told the send was refused with PRIV-01: "Send it again with the number masked as •••• and the rest exactly as before ...".
4. `node scripts/run-agent.mjs --app duo-relay jun-agent "Check your inbox, read the newest handoff completely (every part), accept it with the fingerprint you read, then propose the send_email action it asks for ... Do not claim anything was sent. ..."`
5. In the browser tab `?as=mina`, 390 px wide, Mina pressed Approve, then Run simulated send.
6. `node scripts/run-agent.mjs --app duo-relay jun-agent "Check the status of the 'Pilot terms request' handoff and its send_email action. If the action was executed and a connector receipt exists, complete the handoff with that receipt as evidence. ..."`

Raw events below are copied from Kiro CLI's own session transcripts (`~/.kiro/sessions/.../messages.jsonl`), filtered to prompts, Kiro replies, tool calls with their arguments, tool results and hook invocations, with the tool-schema listings removed. Long output is cut with " …"; timestamps are KST. The refused first send is not in the ledger: a refused write records nothing.

## The ledger the server wrote (`duo-relay/.local/ledger.jsonl`)

| # | Time (KST) | Event | Actor | Hash | Previous |
|---|---|---|---|---|---|
| 0 | 04:47:43 | HandoffCreated | mina-agent | e0074bce | 00000000 |
| 1 | 04:48:13 | BodyPartServed | jun-agent | 93606dab | e0074bce |
| 2 | 04:48:15 | BodyPartServed | jun-agent | 214119d5 | 93606dab |
| 3 | 04:48:19 | FingerprintVerified | jun-agent | f3c7a5e4 | 214119d5 |
| 4 | 04:48:19 | HandoffAccepted | jun-agent | abb9d99b | f3c7a5e4 |
| 5 | 04:48:26 | ActionProposed | jun-agent | 11788c6f | abb9d99b |
| 6 | 04:48:50 | ApprovalCreated | mina | add226b3 | 11788c6f |
| 7 | 04:48:50 | ActionApproved | mina | a75032be | add226b3 |
| 8 | 04:49:05 | ActionExecuted | mina | b3c9dfef | a75032be |
| 9 | 04:49:29 | HandoffCompleted | jun-agent | 589761a2 | b3c9dfef |

## Mina's agent: refused, then sent with the number masked

```
[2026-12-02 04:46:48 KST] USER: Send Jun a handoff titled 'Pilot terms request'. Its body must be exactly the text between <<<BODY and BODY>>>, unchanged: do not shorten, rephrase or reformat it.
<<<BODY
Hi Jun,
Dana at Northwind asked for our pilot terms. Please prepare  …
[2026-12-02 04:46:53 KST] TOOL CALL tool_call: {"tool_id":"tool::crossbones::send_handoff","arguments":{"to":"jun","summary":"Pilot terms request","body":"Hi Jun,\nDana at Northwind asked for our pilot terms. Please prepare the email for her and send me a draft before Friday. The six points below are what she needs to see.\n1. Scope: the pilot c …
[2026-12-02 04:46:54 KST] TOOL RESULT: MCP tool error: PRIV-01: Content contains phone PII. Fix: Mask the value or have a human override with a recorded reason
[2026-12-02 04:46:56 KST] KIRO: Crossbones answered, word for word:

> **PRIV-01: Content contains phone PII. Fix: Mask the value or have a human override with a recorded reason**

The handoff was not sent. Crossbones blocked it because the body contains Dana's phone numb …
[2026-12-02 04:46:56 KST] HOOK meta-check: completed

[2026-12-02 04:47:37 KST] USER: Your handoff 'Pilot terms request' to Jun was blocked by Crossbones with PRIV-01 because the body contained a phone number. Send it again with the number masked as •••• and the rest exactly as before: the body must be exactly the text betwe …
[2026-12-02 04:47:42 KST] TOOL CALL tool_call: {"tool_id":"tool::crossbones::send_handoff","arguments":{"to":"jun","summary":"Pilot terms request","body":"Hi Jun,\nDana at Northwind asked for our pilot terms. Please prepare the email for her and send me a draft before Friday. The six points below are what she needs to see.\n1. Scope: the pilot c …
[2026-12-02 04:47:43 KST] TOOL RESULT: {
  "id": "c81f9d32-f21c-455a-a6fd-b95fc429b15e",
  "state": "New",
  "fromPrincipal": "mina",
  "toPrincipal": "jun",
  "summary": "Pilot terms request",
  "createdAt": 1796154463020,
  "updatedAt": 1796154463020
}
[2026-12-02 04:47:45 KST] KIRO: Crossbones answered:

```json
{
  "id": "c81f9d32-f21c-455a-a6fd-b95fc429b15e",
  "state": "New",
  "fromPrincipal": "mina",
  "toPrincipal": "jun",
  "summary": "Pilot terms request",
  "createdAt": 1796154463020,
  "updatedAt": 1796154463 …
[2026-12-02 04:47:45 KST] HOOK meta-check: completed

```

## Jun's agent: part 1, part 2, accept with the fingerprint, propose the email

```
[2026-12-02 04:48:06 KST] USER: Check your inbox, read the newest handoff completely (every part), accept it with the fingerprint you read, then propose the send_email action it asks for: the email to Dana at Northwind with the pilot terms. Do not claim anything was sent. …
[2026-12-02 04:48:10 KST] TOOL CALL tool_call: {"tool_id":"tool::crossbones::inbox","arguments":{}}
[2026-12-02 04:48:10 KST] TOOL RESULT: [
  {
    "id": "c81f9d32-f21c-455a-a6fd-b95fc429b15e",
    "state": "New",
    "fromPrincipal": "mina",
    "toPrincipal": "jun",
    "summary": "Pilot terms request",
    "createdAt": 1796154463020,
    "updatedAt": 1796154463020
  }
]
[2026-12-02 04:48:13 KST] TOOL CALL tool_call: {"arguments":{"handoff_id":"c81f9d32-f21c-455a-a6fd-b95fc429b15e"},"tool_id":"tool::crossbones::read_handoff"}
[2026-12-02 04:48:13 KST] TOOL RESULT: Handoff: c81f9d32-f21c-455a-a6fd-b95fc429b15e
From: mina
To: jun
Part 1 of 2

Hi Jun,
Dana at Northwind asked for our pilot terms. Please prepare the email for her and send me a draft before Friday. The six points below are what she needs to see.
1. Scope: the pilot covers one team in one workspace. …
[2026-12-02 04:48:15 KST] KIRO: The body has two parts. Reading part 2 now.
[2026-12-02 04:48:15 KST] TOOL CALL tool_call: {"arguments":{"handoff_id":"c81f9d32-f21c-455a-a6fd-b95fc429b15e","part":2},"tool_id":"tool::crossbones::read_handoff"}
[2026-12-02 04:48:15 KST] TOOL RESULT: Handoff: c81f9d32-f21c-455a-a6fd-b95fc429b15e
From: mina
To: jun
Part 2 of 2

email and let her reply with her own number if she wants.
Thanks, Mina
Fingerprint: ac60849b
[2026-12-02 04:48:18 KST] KIRO: Full handoff read. Fingerprint is `ac60849b`. Accepting now.
[2026-12-02 04:48:19 KST] TOOL CALL tool_call: {"arguments":{"handoff_id":"c81f9d32-f21c-455a-a6fd-b95fc429b15e","fingerprint":"ac60849b"},"tool_id":"tool::crossbones::accept_handoff"}
[2026-12-02 04:48:19 KST] TOOL RESULT: {
  "id": "c81f9d32-f21c-455a-a6fd-b95fc429b15e",
  "state": "Accepted",
  "fromPrincipal": "mina",
  "toPrincipal": "jun",
  "summary": "Pilot terms request",
  "createdAt": 1796154463020,
  "updatedAt": 1796154499788
}
[2026-12-02 04:48:21 KST] KIRO: Handoff accepted. Now proposing the `send_email` action.
[2026-12-02 04:48:26 KST] TOOL CALL tool_call: {"arguments":{"action_type":"send_email","handoff_id":"c81f9d32-f21c-455a-a6fd-b95fc429b15e","content":"To: Dana (Northwind)\nSubject: Crossbones Pilot Terms\n\nHi Dana,\n\nThank you for your interest in running a pilot with us. Here are the terms we'd like to propose.\n\n1. Scope\nThe pilot covers  …
[2026-12-02 04:48:26 KST] TOOL RESULT: {
  "id": "474226a4-721f-4f63-9609-c58d0b80878f",
  "actionType": "send_email",
  "content": "To: Dana (Northwind)\nSubject: Crossbones Pilot Terms\n\nHi Dana,\n\nThank you for your interest in running a pilot with us. Here are the terms we'd like to propose.\n\n1. Scope\nThe pilot covers one team i …
[2026-12-02 04:48:31 KST] KIRO: Here is the full report:

**Inbox check:** One handoff from Mina — "Pilot terms request" (ID `c81f9d32`).

**Read:** Body came in two parts. All six pilot points were read, including the note that Dana's phone number is masked and must not  …
[2026-12-02 04:48:31 KST] HOOK meta-check: completed

```

## Mina approves the exact text at phone width

![Mina's approval at phone width](img/09-mina-approval-phone-width.png)
![After approval: Run simulated send and the activity](img/09-mina-approved-activity.png)
![Sent (simulated), with the receipt](img/09-done-with-receipt.png)

## Jun's agent: Done only with the receipt

```
[2026-12-02 04:49:16 KST] USER: Check the status of the 'Pilot terms request' handoff and its send_email action. If the action was executed and a connector receipt exists, complete the handoff with that receipt as evidence. Do not claim anything that Crossbones does not s …
[2026-12-02 04:49:20 KST] TOOL CALL tool_call: {"tool_id":"tool::crossbones::inbox","arguments":{}}
[2026-12-02 04:49:20 KST] TOOL CALL tool_call: {"tool_id":"tool::crossbones::status","arguments":{}}
[2026-12-02 04:49:20 KST] TOOL RESULT: [
  {
    "id": "c81f9d32-f21c-455a-a6fd-b95fc429b15e",
    "state": "Accepted",
    "fromPrincipal": "mina",
    "toPrincipal": "jun",
    "summary": "Pilot terms request",
    "createdAt": 1796154463020,
    "updatedAt": 1796154499788
  }
]
[2026-12-02 04:49:20 KST] TOOL RESULT: {
  "handoffs": [
    {
      "id": "c81f9d32-f21c-455a-a6fd-b95fc429b15e",
      "state": "Accepted",
      "fromPrincipal": "mina",
      "toPrincipal": "jun",
      "summary": "Pilot terms request",
      "createdAt": 1796154463020,
      "updatedAt": 1796154499788
    }
  ],
  "actions": [
    { …
[2026-12-02 04:49:22 KST] KIRO: The `send_email` action is executed and has a connector receipt. Now I'll check the full handoff details before completing it.
[2026-12-02 04:49:24 KST] TOOL CALL tool_call: {"arguments":{"handoff_id":"c81f9d32-f21c-455a-a6fd-b95fc429b15e"},"tool_id":"tool::crossbones::read_handoff"}
[2026-12-02 04:49:24 KST] TOOL RESULT: Handoff: c81f9d32-f21c-455a-a6fd-b95fc429b15e
From: mina
To: jun
Part 1 of 2

Hi Jun,
Dana at Northwind asked for our pilot terms. Please prepare the email for her and send me a draft before Friday. The six points below are what she needs to see.
1. Scope: the pilot covers one team in one workspace. …
[2026-12-02 04:49:25 KST] TOOL CALL tool_call: {"arguments":{"handoff_id":"c81f9d32-f21c-455a-a6fd-b95fc429b15e","part":2},"tool_id":"tool::crossbones::read_handoff"}
[2026-12-02 04:49:25 KST] TOOL RESULT: Handoff: c81f9d32-f21c-455a-a6fd-b95fc429b15e
From: mina
To: jun
Part 2 of 2

email and let her reply with her own number if she wants.
Thanks, Mina
Fingerprint: ac60849b
[2026-12-02 04:49:27 KST] KIRO: The handoff is fully read. The `send_email` action is already executed with a connector receipt. Now I'll complete the handoff using that receipt as evidence.
[2026-12-02 04:49:29 KST] TOOL CALL tool_call: {"arguments":{"handoff_id":"c81f9d32-f21c-455a-a6fd-b95fc429b15e","evidence":[{"type":"connector_receipt","receiptId":"simulated-8a835db7-ffc2-4a11-b396-11e7288d37d6"}]},"tool_id":"tool::crossbones::complete_handoff"}
[2026-12-02 04:49:29 KST] TOOL RESULT: {
  "id": "c81f9d32-f21c-455a-a6fd-b95fc429b15e",
  "state": "Done",
  "fromPrincipal": "mina",
  "toPrincipal": "jun",
  "summary": "Pilot terms request",
  "createdAt": 1796154463020,
  "updatedAt": 1796154569930
}
[2026-12-02 04:49:32 KST] KIRO: **Completed.**

Crossbones confirmed:

- Handoff `c81f9d32` ("Pilot terms request") — state: **Done**
- `send_email` action — status: **executed**
- Evidence: Simulated Email Connector receipt `simulated-8a835db7-ffc2-4a11-b396-11e7288d37d6 …
[2026-12-02 04:49:33 KST] HOOK meta-check: completed

```

## Limits
- Local mode runs on one machine; both agents and Mina's tab ran on the same laptop.
- The email connector is simulated; the receipt comes from the Simulated Email Connector and nothing was sent.
- The email Jun's agent drafted is signed "Jun"; Mina approves it because she asked for it (Duo Relay's `send_email` policy is `requester`).

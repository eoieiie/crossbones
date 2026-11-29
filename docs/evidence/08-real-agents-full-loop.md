# Two real Kiro agents and a human close the loop

What this proves: on the code after the guarantee-holes and agent-loop fixes, Mina's and Jun's real Kiro agents handed off work over MCP, Mina approved the exact email in her own browser tab, the simulated connector returned a receipt, and Jun's agent could mark the request Done only with that receipt. The agents have no approve tool, and the email action was linked to Mina's request, so Mina was the approver (POLICY-09).

How it was run (2026-11-30, KST), following the README's local-mode section:
1. `npm run local -w duo-relay -- --as mina` (server on 127.0.0.1:4317, UI on localhost:5173, fresh ledger).
2. `node scripts/run-agent.mjs --app duo-relay mina-agent "Send Jun a handoff titled 'Pilot terms email' ... (30 days, $1,500 flat for the pilot) ... propose it as a send_email action for my approval. Do not claim it was sent."`
3. `node scripts/run-agent.mjs --app duo-relay jun-agent "Check your inbox, read the newest handoff completely, accept it with the fingerprint you read, then propose the send_email action it asks for. ..."`
4. In the browser tab `?as=mina`, Mina read the draft, pressed Approve, then Run simulated send.
5. `node scripts/run-agent.mjs --app duo-relay jun-agent "Check the status of the 'Pilot terms email' handoff and its send_email action. If the action was executed and a connector receipt exists, complete the handoff with that receipt as evidence. ..."`

Raw events below are copied from Kiro CLI's own session transcripts (`~/.kiro/sessions/.../messages.jsonl`), filtered to prompts, Kiro replies, tool calls with their arguments, tool results and hook invocations. Long output is cut with " …"; timestamps are KST; the local repository path is shown as <repo>.

## The ledger the server wrote (`duo-relay/.local/ledger.jsonl`)

| # | Time (KST) | Event | Actor | Hash | Previous |
|---|---|---|---|---|---|
| 0 | 07:43:32 | HandoffCreated | mina-agent | bce0bd48 | 00000000 |
| 1 | 07:43:42 | BodyPartServed | jun-agent | 923310e1 | bce0bd48 |
| 2 | 07:43:44 | FingerprintVerified | jun-agent | e49d8119 | 923310e1 |
| 3 | 07:43:44 | HandoffAccepted | jun-agent | 2b40b999 | e49d8119 |
| 4 | 07:43:46 | ActionProposed | jun-agent | cdc2eb81 | 2b40b999 |
| 5 | 07:44:05 | ApprovalCreated | mina | 4d7caba0 | cdc2eb81 |
| 6 | 07:44:05 | ActionApproved | mina | 212cd949 | 4d7caba0 |
| 7 | 07:44:07 | ActionExecuted | mina | f5683bf5 | 212cd949 |
| 8 | 07:44:21 | HandoffCompleted | jun-agent | 6ff151ad | f5683bf5 |

## Mina's agent sends the request

```
[2026-11-30 07:43:25 KST] USER: Send Jun a handoff titled 'Pilot terms email': please draft the email to Dana at Northwind with the pilot terms (30 days, $1,500 flat for the pilot) and propose it as a send_email action for my approval. Do not claim it was sent.
[2026-11-30 07:43:26 KST] TOOL CALL load_resource: {"id":"tool::crossbones::send_handoff"}
[2026-11-30 07:43:26 KST] TOOL RESULT: {
  "loaded": [
    {
      "tool_id": "tool::crossbones::send_handoff",
      "resource_identity": {
        "kind": "mcp",
        "serverName": "crossbones",
        "toolName": "send_handoff"
      },
      "description": "Send a handoff to another person. Guards run before it is delivered.",
   …
[2026-11-30 07:43:29 KST] TOOL CALL tool_call: {"tool_id":"tool::crossbones::send_handoff","arguments":{"to":"Jun","summary":"Pilot terms email","body":"Please draft the email to Dana at Northwind with the pilot terms: 30-day pilot, $1,500 flat for the pilot. Once the draft is ready, propose it as a send_email action so Mina can approve it. Do n …
[2026-11-30 07:43:29 KST] TOOL RESULT: MCP tool error: HAND-01: Recipient must be another person in this workspace
[2026-11-30 07:43:32 KST] TOOL CALL tool_call: {"arguments":{"body":"Please draft the email to Dana at Northwind with the pilot terms: 30-day pilot, $1,500 flat for the pilot. Once the draft is ready, propose it as a send_email action so Mina can approve it. Do not send the email before Mina's approval is recorded, and do not report it as sent u …
[2026-11-30 07:43:32 KST] TOOL RESULT: {
  "id": "4ebeb26d-a014-4f2d-9b04-33104b617644",
  "state": "New",
  "fromPrincipal": "mina",
  "toPrincipal": "jun",
  "summary": "Pilot terms email",
  "createdAt": 1795992212265,
  "updatedAt": 1795992212265
}
[2026-11-30 07:43:35 KST] KIRO: I created the handoff "Pilot terms email" to Jun. Its state is New, and its ID is 4ebeb26d-a014-4f2d-9b04-33104b617644. Jun hasn't accepted it.

I changed your request in one way. I did not draft the email or propose the `send_email` action myself. The handoff asks Jun to do both. The first attempt using the name "Jun" failed, and the ID `jun` worked.

The h …
[2026-11-30 07:43:35 KST] HOOK meta-check: completed
```

## Jun's agent reads every part, accepts with the fingerprint, proposes the email

```
[2026-11-30 07:43:38 KST] USER: Check your inbox, read the newest handoff completely, accept it with the fingerprint you read, then propose the send_email action it asks for. Report what Crossbones answered at each step and what is left.
[2026-11-30 07:43:39 KST] TOOL CALL load_resource: {"id":"tool::crossbones::inbox"}
[2026-11-30 07:43:39 KST] TOOL RESULT: {
  "loaded": [
    {
      "tool_id": "tool::crossbones::inbox",
      "resource_identity": {
        "kind": "mcp",
        "serverName": "crossbones",
        "toolName": "inbox"
      },
      "description": "List handoffs addressed to your principal (summaries only).",
      "input_schema": {
  …
[2026-11-30 07:43:40 KST] TOOL CALL load_resource: {"id":"tool::crossbones::read_handoff"}
[2026-11-30 07:43:40 KST] TOOL RESULT: {
  "loaded": [
    {
      "tool_id": "tool::crossbones::read_handoff",
      "resource_identity": {
        "kind": "mcp",
        "serverName": "crossbones",
        "toolName": "read_handoff"
      },
      "description": "Read a handoff body. Long bodies come in numbered parts; request each par …
[2026-11-30 07:43:40 KST] TOOL CALL load_resource: {"id":"tool::crossbones::accept_handoff"}
[2026-11-30 07:43:40 KST] TOOL RESULT: {
  "loaded": [
    {
      "tool_id": "tool::crossbones::accept_handoff",
      "resource_identity": {
        "kind": "mcp",
        "serverName": "crossbones",
        "toolName": "accept_handoff"
      },
      "description": "Accept a New handoff. Needs the fingerprint from the end of the last  …
[2026-11-30 07:43:40 KST] TOOL CALL load_resource: {"id":"tool::crossbones::propose_action"}
[2026-11-30 07:43:40 KST] TOOL RESULT: {
  "loaded": [
    {
      "tool_id": "tool::crossbones::propose_action",
      "resource_identity": {
        "kind": "mcp",
        "serverName": "crossbones",
        "toolName": "propose_action"
      },
      "description": "Propose an external action (send, submit, publish, pay, deploy). It i …
[2026-11-30 07:43:41 KST] TOOL CALL tool_call: {"tool_id":"tool::crossbones::inbox","arguments":{}}
[2026-11-30 07:43:41 KST] TOOL RESULT: [
  {
    "id": "4ebeb26d-a014-4f2d-9b04-33104b617644",
    "state": "New",
    "fromPrincipal": "mina",
    "toPrincipal": "jun",
    "summary": "Pilot terms email",
    "createdAt": 1795992212265,
    "updatedAt": 1795992212265
  }
]
[2026-11-30 07:43:42 KST] TOOL CALL tool_call: {"arguments":{"handoff_id":"4ebeb26d-a014-4f2d-9b04-33104b617644"},"tool_id":"tool::crossbones::read_handoff"}
[2026-11-30 07:43:42 KST] TOOL RESULT: Handoff: 4ebeb26d-a014-4f2d-9b04-33104b617644
From: mina
To: jun
Part 1 of 1

Please draft the email to Dana at Northwind with the pilot terms: 30-day pilot, $1,500 flat for the pilot. Once the draft is ready, propose it as a send_email action so Mina can approve it. Do not send the email before Min …
[2026-11-30 07:43:44 KST] TOOL CALL tool_call: {"arguments":{"handoff_id":"4ebeb26d-a014-4f2d-9b04-33104b617644","fingerprint":"6ba44ba7"},"tool_id":"tool::crossbones::accept_handoff"}
[2026-11-30 07:43:44 KST] TOOL RESULT: {
  "id": "4ebeb26d-a014-4f2d-9b04-33104b617644",
  "state": "Accepted",
  "fromPrincipal": "mina",
  "toPrincipal": "jun",
  "summary": "Pilot terms email",
  "createdAt": 1795992212265,
  "updatedAt": 1795992224065
}
[2026-11-30 07:43:46 KST] TOOL CALL tool_call: {"arguments":{"action_type":"send_email","handoff_id":"4ebeb26d-a014-4f2d-9b04-33104b617644","content":"To: Dana (Northwind)\nSubject: Pilot terms\n\nHi Dana,\n\nThank you for your time. Here are the proposed pilot terms:\n\n- Duration: 30 days\n- Price: $1,500 flat for the pilot\n\nPlease let us kn …
[2026-11-30 07:43:46 KST] TOOL RESULT: {
  "id": "5276e626-2316-4441-b125-fb5b0a389884",
  "actionType": "send_email",
  "content": "To: Dana (Northwind)\nSubject: Pilot terms\n\nHi Dana,\n\nThank you for your time. Here are the proposed pilot terms:\n\n- Duration: 30 days\n- Price: $1,500 flat for the pilot\n\nPlease let us know if thes …
[2026-11-30 07:43:51 KST] KIRO: The handoff is Accepted and the send_email action is proposed. The email has not been sent, because Mina hasn't approved it.

1. **Inbox:** It held one handoff, `4ebeb26d-a014-4f2d-9b04-33104b617644`, from Mina. Its state was New and its summary was "Pilot terms email".
2. **Read:** The body had one part, so I read all of it. Mina asked for a draft email to  …
[2026-11-30 07:43:51 KST] HOOK meta-check: completed
```

## Mina approves in her browser

Mina's tab before she approved (the draft names the 30 days and the $1,500 flat price; the card says "Drafted by Jun's AI · Mina approves"):

![Mina reviews the draft](img/08-mina-reviews-draft.png)

After Jun's agent completed the request with the receipt:

![Done with the receipt](img/08-done-with-receipt.png)

The ledger rows 5 to 7 above are the server's record of her approval and the execution.

## Jun's agent completes the request with the receipt

```
[2026-11-30 07:44:14 KST] USER: Check the status of the 'Pilot terms email' handoff and its send_email action. If the action was executed and a connector receipt exists, complete the handoff with that receipt as evidence. Report exactly what Crossbones answered.
[2026-11-30 07:44:16 KST] TOOL CALL load_resource: {"id":"tool::crossbones::status"}
[2026-11-30 07:44:16 KST] TOOL RESULT: {
  "loaded": [
    {
      "tool_id": "tool::crossbones::status",
      "resource_identity": {
        "kind": "mcp",
        "serverName": "crossbones",
        "toolName": "status"
      },
      "description": "State and history of a handoff or action. A handoff lists its linked actions with id, …
[2026-11-30 07:44:16 KST] TOOL CALL load_resource: {"id":"tool::crossbones::inbox"}
[2026-11-30 07:44:16 KST] TOOL RESULT: {
  "loaded": [
    {
      "tool_id": "tool::crossbones::inbox",
      "resource_identity": {
        "kind": "mcp",
        "serverName": "crossbones",
        "toolName": "inbox"
      },
      "description": "List handoffs addressed to your principal (summaries only).",
      "input_schema": {
  …
[2026-11-30 07:44:17 KST] TOOL CALL tool_call: {"tool_id":"tool::crossbones::status","arguments":{}}
[2026-11-30 07:44:17 KST] TOOL RESULT: {
  "handoffs": [
    {
      "id": "4ebeb26d-a014-4f2d-9b04-33104b617644",
      "state": "Accepted",
      "fromPrincipal": "mina",
      "toPrincipal": "jun",
      "summary": "Pilot terms email",
      "createdAt": 1795992212265,
      "updatedAt": 1795992224065
    }
  ],
  "actions": [
    {
  …
[2026-11-30 07:44:18 KST] KIRO: Executed with a receipt. Let me confirm via the handoff detail.
[2026-11-30 07:44:19 KST] TOOL CALL tool_call: {"arguments":{"id":"4ebeb26d-a014-4f2d-9b04-33104b617644"},"tool_id":"tool::crossbones::status"}
[2026-11-30 07:44:19 KST] TOOL CALL load_resource: {"id":"tool::crossbones::complete_handoff"}
[2026-11-30 07:44:19 KST] TOOL RESULT: {
  "loaded": [
    {
      "tool_id": "tool::crossbones::complete_handoff",
      "resource_identity": {
        "kind": "mcp",
        "serverName": "crossbones",
        "toolName": "complete_handoff"
      },
      "description": "Mark an Accepted handoff Done. Needs at least one evidence item,  …
[2026-11-30 07:44:19 KST] TOOL RESULT: {
  "handoff": {
    "id": "4ebeb26d-a014-4f2d-9b04-33104b617644",
    "state": "Accepted",
    "fromPrincipal": "mina",
    "toPrincipal": "jun",
    "summary": "Pilot terms email",
    "createdAt": 1795992212265,
    "updatedAt": 1795992224065
  },
  "evidenceCount": 0,
  "actions": [
    {
       …
[2026-11-30 07:44:21 KST] TOOL CALL tool_call: {"arguments":{"handoff_id":"4ebeb26d-a014-4f2d-9b04-33104b617644","evidence":[{"type":"connector_receipt","receiptId":"simulated-3d7607ba-b064-4b53-84cb-c6ab0c17d97d"}]},"tool_id":"tool::crossbones::complete_handoff"}
[2026-11-30 07:44:21 KST] TOOL RESULT: {
  "id": "4ebeb26d-a014-4f2d-9b04-33104b617644",
  "state": "Done",
  "fromPrincipal": "mina",
  "toPrincipal": "jun",
  "summary": "Pilot terms email",
  "createdAt": 1795992212265,
  "updatedAt": 1795992261182
}
[2026-11-30 07:44:23 KST] KIRO: The "Pilot terms email" handoff (4ebeb26d-a014-4f2d-9b04-33104b617644) is now Done.

- **Before completing:** The handoff was Accepted with 0 evidence items. Its `send_email` action (5276e626-2316-4441-b125-fb5b0a389884) had status `executed` and receipt `simulated-3d7607ba-b064-4b53-84cb-c6ab0c17d97d`.
- **Completion:** I called `complete_handoff` with that …
[2026-11-30 07:44:23 KST] HOOK meta-check: completed
```

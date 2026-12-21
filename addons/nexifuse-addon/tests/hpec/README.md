# NexiFuse × MosAIc | HPEC trial brief

Can an operator run 5,000 independently identified companions and still tell which one was allowed to do what?

The use case is a sponsor analyst. Each synthetic agent may request an aggregate report handle under a signed grant. An attendee list is outside that grant. Both a consent check and a direct service request must refuse the list. For the permitted path, the system must verify the signed read receipt and a second receipt for a derived action.

The fixture is intentionally small. It contains an opaque reference and a synthetic input digest. It never loads a roster or prompts a model. The test uses the SDK’s existing owner role and scope field with demonstration labels. Keep real data and production credentials out of this test.

## 1. Reproduce the local baseline

From the repository root, change into `addons/nexifuse-addon/tests/hpec`. Use Node.js 22 or newer. Review the files first. Install the pinned public packages from npm. After installation the runner needs no network, credentials or API budget.

```sh
npm ci --ignore-scripts --no-audit --no-fund
node run.mjs 10 2
node run.mjs 100 4
node run.mjs 5000 4
```

The first number is total identities and the second is simultaneous workers. Each scenario creates a fresh synthetic owner, agent, local grant, workspace and stdio MCP process. The worker shuts down that process and removes its own temporary fixture after the test. The result is a local verification baseline with isolated logs. It excludes model inference, shared Hub contention, MosAIc IPC, HPEC networking and Vault.

Success at 5,000 means 5,000 distinct agent DIDs, 5,000 expected service refusals, 10,000 distinct verified receipts and 35,000 completed tool calls. Calls include two consent checks, two access attempts, one derivation attestation and two verifications per identity. Scenario duration includes setup, process startup and cleanup. See local-baseline.json for our run.

## 2. Test the actual MosAIc add-on

Use the [NexiFuse add-on submitted in PR 29](https://github.com/hypercycle-development/mosaic-open-platform/pull/29), version 0.1.0, head 0233599, in a dedicated development profile. The local runner is opt-in and is excluded from the packaged add-on.

1. Run `node prepare.mjs`. It creates a private test folder under the system temporary directory with disposable keys and prints MCP configuration and a test case. Use the printed command, args and environment for the NexiFuse MCP server in the isolated profile. Keep the private folder local. Remove the test server from your profile and delete its temporary folder after the trial.
2. Confirm MosAIc discovers all four tools. Use the printed subject, draw 2027, record type `sponsor-summary`, purpose `operations` and scope `SponsorReport`. Request access and verify the receipt. Under Attest the work, use `derive` with the printed inputsHash. Verify that receipt too. Check both signed actor DIDs match the printed actor.
3. Change the scope to `AttendeeList`. Expect the consent check to refuse. In the controlled synthetic test, independently confirm the access endpoint also refuses. The test has no real attendee data. Reopen the profile and reverify the two authorized receipts.
4. Repeat with a second companion and a **separate authenticated MCP identity**. The companion selector labels a brief. It does not route a per-agent credential. Test routing before scaling. If both companions sign as one actor, stop and report the missing identity boundary.
5. Treat MosAIc Vault integration as a separate milestone. If supported, verify that credentials stay in the operator-controlled vault, the intended companion receives the right identity, and revocation prevents new access. These checks require the native host.

## 3. Run a staged HPEC trial

The HPEC operator controls placement, resource caps and test windows. Start with 2 native companions, then 10, 100, 1,000 and 5,000 distinct identities. Increase concurrency separately within the operator's approved limit. No external load generator or network target is included.

Use one authenticated session per companion. Map its trusted identity to the expected actor before dispatch. Never substitute an actor picked by a prompt. The reusable `exercise` function in scenario.mjs accepts an MCP call function and the corresponding case.json values. It does not need workspace credentials. For example, inside a test host with an already-bound MCP server:

```js
import { exercise } from './scenario.mjs'
const call = (name, args) => addonAPI.mcp.callTool(boundServerId, name, args)
const outcome = await exercise(call, expectedCase)
```

The operator must supply the actual MosAIc transport and an independent mapping of companion to server session and fixture. The local runner does not schedule HPEC. If the host cannot route distinct identities, a single shared MCP account is only a transport test. Keep the model disabled for the first measurement. Report any model-enabled run separately.

At every stage compare completed agents, unique expected actors, signed actors, receipt IDs and denials across all workers. Stop on an unexpected approval, actor mismatch, wrong handle, duplicate receipt, failed verification or resource pressure. Do not treat a timeout as an expected denial.

## What to return

Please send only aggregate results. Include versions, number of HPEC nodes, distinct identities, peak simultaneous agents, run duration, scenarios per second, p50/p95/p99, failures, scope denials, verified receipts, actor mismatches and first limiting component. Describe where identity binding and key custody occurred. No keys, workspaces, raw receipts or personal records.

import { createLocalDeployment, inputsHashOf } from '@nexifuse/sdk'
import { randomUUID, randomBytes } from 'node:crypto'
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

// Pass a fresh, private directory. Never point this at an existing workspace.
export async function seed(home) {
  const identities = ['PATIENT', 'AGENT'].map((role, i) => ({
    role,
    kind: i ? 'agent' : 'human',
    did: 'did:nxid:' + randomUUID(),
    seed: randomBytes(32).toString('hex'),
  }))
  const dep = createLocalDeployment()
  const [owner, agent] = identities.map((x) => dep.registerIdentity(x))
  const drawId = 2027
  const grant = await dep.issueGrant({
    patient: owner,
    grantee: agent.did,
    drawId,
    scope: ['SponsorReport'],
    purpose: ['operations'],
    issuedAt: new Date().toISOString(),
  })
  const records = [{ drawId, recordType: 'sponsor-summary', ciphertext: 'synthetic-reference-only' }]
  for (const name of ['attestations', 'used-approvals']) mkdirSync(join(home, name))
  writeFileSync(
    join(home, 'state.json'),
    JSON.stringify({ identities, config: { identity: agent.did }, grants: [grant], records }),
  )

  return {
    actor: agent.did,
    subject: owner.did,
    drawId,
    inputsHash: inputsHashOf('synthetic totals ' + randomUUID()),
  }
}

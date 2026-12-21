// Shared test contract. call(name, args) returns a raw MCP CallToolResult.
// A native operator can run this same function through an authenticated MosAIc bridge.
function check(value, label) {
  if (!value) throw Error(label)
}
function parse(reply) {
  check(!reply.isError, 'unexpected tool refusal')
  return JSON.parse(reply.content[0].text)
}
export async function exercise(call, { actor, subject, drawId, inputsHash }) {
  const allowed = { subject, drawId, purpose: 'operations', scope: ['SponsorReport'] }
  const denied = { ...allowed, scope: ['AttendeeList'] }
  const consent = async (args) => parse(await call('nexifuse.check_consent', args))
  const wrong = await consent(denied)
  check(wrong.allowed === false, 'attendee scope not denied')
  // A separate negative test of the service gate. No live roster exists.
  const blocked = await call('nexifuse.request_access', denied)
  check(
    blocked.isError === true && /DENIED.*scope/i.test(blocked.content?.[0]?.text),
    'expected scope denial missing',
  )
  check((await consent(allowed)).allowed === true, 'summary consent missing')
  const grant = parse(await call('nexifuse.request_access', { ...allowed, recordType: 'sponsor-summary' }))
  check(grant.recordHandle?.drawId === drawId, 'wrong handle')
  check(
    Object.keys(grant).every((k) => ['recordHandle', 'attestation'].includes(k)) &&
      Object.keys(grant.recordHandle).every((k) => ['drawId', 'recordType', 'note'].includes(k)),
    'unexpected record payload',
  )
  async function validate(a, action) {
    check(a.actor.did === actor, 'actor mismatch')
    check(
      a.subject === subject &&
        a.resource.drawId === drawId &&
        a.purpose === allowed.purpose &&
        a.scope.fhir.join() === 'SponsorReport' &&
        a.action === action,
      'receipt context mismatch',
    )
    const v = parse(await call('nexifuse.verify', { attestation: a }))
    check(
      v.ok === true &&
        ['signature', 'consent', 'log-inclusion', 'scope', 'policy'].every((name) =>
          v.checks.some((c) => c.name === name && c.ok),
        ),
      'verification failed',
    )
    return a.id
  }
  const read = await validate(grant.attestation, 'read')
  const att = parse(await call('nexifuse.attest_action', { ...allowed, action: 'derive', inputsHash }))
  check(att.binding?.inputsHash === inputsHash, 'derivation input mismatch')
  const derive = await validate(att, 'derive')
  check(read && derive && read !== derive, 'receipt id mismatch')
  return { actor, read, derive }
}

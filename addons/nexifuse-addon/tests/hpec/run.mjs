import { seed } from './fixture.mjs'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { createInterface } from 'node:readline'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { exercise } from './scenario.mjs'

const count = Number(process.argv[2] ?? 10),
  workers = Number(process.argv[3] ?? 2)
if (
  !Number.isInteger(count) ||
  count < 1 ||
  count > 5000 ||
  !Number.isInteger(workers) ||
  workers < 1 ||
  workers > 6
)
  throw Error('node run.mjs [identities 1..5000] [parallel workers 1..6]')
process.umask(0o077)
const entry = fileURLToPath(new URL('node_modules/@nexifuse/mcp/dist/server.js', import.meta.url))
const start = performance.now(),
  latencies = [],
  actorIds = new Set(),
  receipts = new Set()
let next = 0,
  failure,
  active = 0,
  peak = 0,
  calls = 0
async function test() {
  const home = mkdtempSync(join(tmpdir(), 'nxf-fixture-'))
  let child, done
  try {
    const fixture = await seed(home)
    child = spawn(process.execPath, [entry], {
      env: { HOME: home, NEXIFUSE_HOME: home, PATH: process.env.PATH },
      stdio: ['pipe', 'pipe', 'ignore'],
    })
    done = once(child, 'exit')
    const lines = createInterface({ input: child.stdout })[Symbol.asyncIterator]()
    let seq = 0
    const send = (msg) => child.stdin.write(JSON.stringify({ jsonrpc: '2.0', ...msg }) + '\n')
    const rpc = async (method, params = {}) => {
      const id = ++seq
      send({ id, method, params })
      const timeout = setTimeout(() => child.kill(), 15000)
      try {
        const line = await lines.next()
        if (line.done) throw Error('MCP timeout or exit')
        const msg = JSON.parse(line.value)
        if (msg.id !== id || msg.error) throw Error('MCP transport error')
        return msg.result
      } finally {
        clearTimeout(timeout)
      }
    }
    const init = await rpc('initialize', {
      protocolVersion: '2024-11-05',
      capabilities: {},
      clientInfo: { name: 'nxf-hpec-fixture', version: '1' },
    })
    if (init.serverInfo.version !== '1.0.2') throw Error('MCP version mismatch')
    send({ method: 'notifications/initialized' })
    const call = (name, args) => {
      calls++
      return rpc('tools/call', { name, arguments: args })
    }
    const { actor, read, derive } = await exercise(call, fixture)
    if (actorIds.has(actor) || receipts.has(read) || receipts.has(derive))
      throw Error('repeated identity or receipt')
    actorIds.add(actor)
    receipts.add(read)
    receipts.add(derive)
  } finally {
    if (child) {
      child.stdin.end()
      await done
    }
    rmSync(home, { recursive: true, force: true })
  }
}
async function worker() {
  while (!failure && next < count) {
    next++
    const t = performance.now()
    active++
    peak = Math.max(active, peak)
    try {
      await test()
      latencies.push(performance.now() - t)
      if (latencies.length % 500 === 0) console.error(latencies.length + ' complete')
    } catch (e) {
      failure = e.message
    } finally {
      active--
    }
  }
}
await Promise.all(Array.from({ length: workers }, worker))
const elapsed = performance.now() - start
latencies.sort((a, b) => a - b)
const q = (f) => Math.round(latencies[Math.ceil(latencies.length * f) - 1] || 0)
console.log(
  JSON.stringify(
    {
      mode: 'local isolated stdio MCP processes',
      mcp: '1.0.2',
      node: process.version,
      target: count,
      peakWorkers: peak,
      completed: latencies.length,
      distinctVerifiedAgentDIDs: actorIds.size,
      verifiedUniqueReceipts: receipts.size,
      expectedScopeDenialsConfirmed: latencies.length,
      actualToolCalls: calls,
      elapsedSeconds: +(elapsed / 1000).toFixed(2),
      fullScenarioMs: { p50: q(0.5), p95: q(0.95), p99: q(0.99) },
      success: !failure && latencies.length === count,
      failure: failure || null,
    },
    null,
    2,
  ),
)
if (failure) process.exitCode = 1

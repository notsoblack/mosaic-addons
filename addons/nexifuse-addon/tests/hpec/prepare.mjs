import { mkdtempSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { fileURLToPath } from 'node:url'
import { seed } from './fixture.mjs'
process.umask(0o077)
const root = mkdtempSync(join(tmpdir(), 'nxf-mosaic-private-'))
const config = await seed(root)
writeFileSync(join(root, 'case.json'), JSON.stringify(config, null, 2))
console.log(
  'Private local fixture. Keep this folder on this host.\n',
  JSON.stringify(
    {
      mcpServers: {
        nexifuse: {
          command: process.execPath,
          args: [fileURLToPath(new URL('node_modules/@nexifuse/mcp/dist/server.js', import.meta.url))],
          env: { NEXIFUSE_HOME: root },
        },
      },
    },
    null,
    2,
  ),
)
console.log('Test case:', JSON.stringify(config, null, 2))

// Regenerate the matching catalogue and artwork together. The cache stays outside the release.
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const script = fileURLToPath(new URL('./artwork.py', import.meta.url))
const cache = process.argv[2] ?? join(tmpdir(), 'emoji-extended-17')
const run = spawnSync(process.env.PYTHON ?? 'python3', [script, cache], { stdio: 'inherit' })
if (run.error) throw run.error
process.exitCode = run.status ?? 1

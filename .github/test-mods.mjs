// Runs the mods' tests inside a checkout of the game: node .github/test-mods.mjs <build> [mod...]
// Each mod folder is copied as it is to <build>/vxmods/<id>/, and its test/ runs with the game's
// Vitest setup, so @vx/modkit/* resolves to the kit and @game/* to the checkout's root. With no
// mod named, every folder with a test/ runs, all in one run.
import { spawnSync } from 'node:child_process'
import { cpSync, existsSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'

const here = resolve(import.meta.dirname, '..')
const [buildArg, ...named] = process.argv.slice(2)
if (!buildArg) throw new Error('Usage: node .github/test-mods.mjs <build> [mod...]')
const build = resolve(buildArg)

const mods = named.length
  ? named
  : readdirSync(here, { withFileTypes: true })
      .filter((entry) => entry.isDirectory() && existsSync(join(here, entry.name, 'package.json')))
      .map((entry) => entry.name)
const tested = mods.filter((mod) => existsSync(join(here, mod, 'test')))
if (!tested.length) {
  console.log('No mod has a test folder.')
  process.exit(0)
}

const target = join(build, 'vxmods')
rmSync(target, { recursive: true, force: true })
for (const mod of tested) {
  cpSync(join(here, mod), join(target, mod), {
    recursive: true,
    filter: (path) => !/[\\/](release|node_modules|art)$/.test(path)
  })
}

writeFileSync(
  join(build, 'vitest.vxmods.config.ts'),
  `import { defineConfig } from 'vitest/config'
import base from './vitest.config'

export default defineConfig({
  ...base,
  resolve: { ...base.resolve, alias: { ...base.resolve?.alias, '@game': __dirname } },
  test: { ...base.test, include: ['vxmods/*/test/**/*.test.{ts,tsx}'] }
})
`
)

console.log(`Testing ${tested.join(', ')}`)
const run = spawnSync('npx', ['vitest', 'run', '-c', 'vitest.vxmods.config.ts'], {
  cwd: build,
  stdio: 'inherit',
  shell: process.platform === 'win32'
})
process.exit(run.status ?? 1)

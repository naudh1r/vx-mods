// Run from the packed mod's folder before publishing its release.
import { createHash } from 'node:crypto'
import { readFileSync, writeFileSync } from 'node:fs'

const read = path => JSON.parse(readFileSync(path, 'utf8'))
const file = new URL('../vxsource.json', import.meta.url)
const source = read(file)
const manifest = read('release/vxmod.json')
const { id, version } = manifest
const mod = source.mods.find(entry => entry.id === id)
if (!mod) throw new Error(`Add ${id} to vxsource.json before its first release.`)
if (mod.releases.some(entry => entry.version === version)) {
  throw new Error(`${id} ${version} is already listed.`)
}

// Each bullet becomes a plain-text changelog entry, including its wrapped lines.
const changes = readFileSync('notes.md', 'utf8').trim()
  .split(/^[-*] +/m)
  .map(note => note.replaceAll('`', '').replace(/\s+/g, ' ').trim())
  .filter(Boolean)
if (!changes.length || changes.length > 40 || changes.some(line => line.length > 500)) {
  throw new Error('Release notes must have 1–40 bullets of up to 500 characters each.')
}

const name = `${id}-${version}.zip`
const bytes = readFileSync('release/' + name)
mod.releases.unshift({
  version,
  zip: `${manifest.source}/releases/download/${id}-v${version}/${name}`,
  size: bytes.length,
  sha256: createHash('sha256').update(bytes).digest('hex'),
  manifest,
  changes
})
writeFileSync(file, JSON.stringify(source, null, 2) + '\n')

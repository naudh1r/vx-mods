import { beforeEach, expect, it, vi } from 'vitest'
import { character, playthroughRecord } from '@game/test/fixtures'
import { useGameStore } from '@game/src/renderer/stores/gameStore'
import { characterFromDraft, editorFields, editorWrites, promptFields, promptRequired, setHookRules } from '@game/src/renderer/mods/hooks'
import { carryModSlices } from '@game/packages/modkit/src/renderer/saveField'
import { id } from '../src/mod'
import { baseline, changePreference, currentPreference, draw, labels, valid } from '../src/preferences'
import '../src/renderer'

// Use the real kit dispatch and persistence without booting Electron's window bridge.
vi.mock('@vx/modkit/renderer', async () => {
  const { registerHooks } = await import('@game/src/renderer/mods/hooks')
  const { saveField, recordField } = await import('@game/packages/modkit/src/renderer/saveField')
  return { registerHooks, saveField, recordField }
})

let on = true
const game = useGameStore.getState
const photo = { 'photo-feature': { v: '1', data: { build: 'toned' } } }
beforeEach(() => {
  on = true
  setHookRules({ isOn: (key) => key === id && on, order: () => 0 })
})

it('appears once in More settings and stays out of Generation settings', () => {
  expect(editorFields('more').map(entry => entry.modId)).toEqual([id])
  expect(editorFields('generation')).toEqual([])
})

it('leaves the generation schema unchanged', () => {
  on = false
  const fields = promptFields('character')
  const required = promptRequired('character')
  on = true
  expect(promptFields('character')).toEqual(fields)
  expect(promptRequired('character')).toEqual(required)
})

it('uses the four weighted intervals including exact cutoffs', () => {
  expect([0, .29999, .3, .54999, .55, .74999, .75, .99999].map(draw)).toEqual([
    'condoms', 'condoms', 'pills', 'pills', 'unprotected', 'unprotected', 'flexible', 'flexible'
  ])
})

it('assigns a stable default on older records without mutating them', () => {
  const old = character({ ex: photo })
  const first = baseline(old)
  expect(valid(first)).toBe(true)
  expect(baseline(structuredClone(old))).toBe(first)
  expect(old.ex).toEqual(photo)
  expect(baseline(character({ ex: { [id]: { v: '0', data: { preference: 'constructor' } } } }))).toBe(first)
})

it.each([undefined, 'male'] as const)('fills generated records and preserves other slices, gender %s', (gender) => {
  const original = character({ gender, ex: photo })
  const result = characterFromDraft({}, { baseAppearance: [] }, original)
  expect(result.ex).toMatchObject(photo)
  expect(result.ex?.[id].data).toEqual({ preference: expect.any(String) })
  expect(valid(baseline({ ...original, ...result }))).toBe(true)
  const field = editorFields().find(entry => entry.modId === id)!.field
  for (const key of Object.keys(labels)) {
    const edited = { ...original, ...editorWrites(original, () => key) }
    expect(field.read(edited)).toBe(key)
    expect(edited.ex).toMatchObject(photo)
    on = false
    expect(editorFields()).toHaveLength(0)
    expect(editorWrites(edited, () => 'flexible')).toEqual({})
    expect(characterFromDraft({}, { baseAppearance: [] }, edited)).toEqual({})
    on = true
    expect(field.read(edited)).toBe(key)
  }
})

it.each(['he', 'she', 'they'] as const)('isolates both NPC preferences across saves for player %s', (playerPronouns) => {
  const record = playthroughRecord({ playerPronouns })
  const clean = JSON.parse(JSON.stringify(game().toGameSave()))
  delete clean.ex?.[id]
  game().loadSave(clean, record, {})
  const a = character({ charId: 'a' })
  const b = character({ charId: 'b', gender: 'male' })
  expect(game().playerPronouns).toBe(playerPronouns)
  const first = baseline(a)
  const changed = first === 'pills' ? 'condoms' : 'pills'
  changePreference('a', changed)
  changePreference('b', 'flexible')
  const saved = JSON.parse(JSON.stringify(game().toGameSave()))
  game().loadSave(clean, record, {})
  expect(currentPreference(a)).toBe(first)
  on = false
  game().loadSave(saved, record, {})
  const copied = game().toGameSave()
  on = true
  expect(currentPreference(a)).toBe(changed)
  expect(currentPreference(b)).toBe('flexible')
  const next = carryModSlices({}, { [id]: copied.ex![id].data }, { term: 0, back: 90, characters: { a, b } })
  game().loadSave({ ...clean, ex: next }, record, {})
  expect(currentPreference(a)).toBe(changed)
  changePreference('a', null)
  expect(currentPreference(a)).toBe(first)
  expect(currentPreference(b)).toBe('flexible')
})

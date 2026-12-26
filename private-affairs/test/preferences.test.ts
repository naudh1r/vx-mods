import { buildScenePrompt, buildSoloPrompt } from '@game/src/renderer/prompts/scenePrompt'
import { buildTextingPrompt } from '@game/src/renderer/prompts/textingPrompt'
import { DEFAULT_ROMANCE } from '@shared/relationship'
import { calendarOf } from '@shared/semesters'
import { DEFAULT_MEMORY_BUDGETS } from '@shared/settingsRules'
import { beforeEach, expect, it, vi } from 'vitest'
import { character, charInfo, playthroughRecord } from '@game/test/fixtures'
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

function prompts(info?: ReturnType<typeof charInfo>, gender?: 'male') {
  const npc = character({ charId: 'partner', gender, ...editorWrites(character(), () => 'condoms') })
  const state = {
    playthroughId: 'test', date: 0, time: 0 as const, readerPronouns: game().playerPronouns,
    backgrounds: { interior: [], exterior: [] }, lorebook: [], roster: [],
    charInfo: info ? { [npc.charId]: info } : {}, npcRelationships: {},
    classes: {}, playerSchedule: {}, classRosters: {}, calendar: calendarOf('spring', [], {}),
    bg: null, classCode: null, projectClass: null, playerJob: null, jobId: null, visitJobId: null,
    giftNotes: [], emotions: {}, onStage: [], lessNsfwText: false, history: {},
    memoryBudgets: DEFAULT_MEMORY_BUDGETS, memoryBudget: 500, romance: DEFAULT_ROMANCE,
    cgReady: {}, customCgReady: {}, outfitReady: {}, roomReady: {}
  }
  const scene = (cast: typeof npc[]) =>
    buildScenePrompt(cast, 'Hello', state, 'SETTING', 'READER').user
  return {
    solo: buildSoloPrompt('Hello', state, 'SETTING', 'READER').user,
    pair: scene([npc]),
    group: scene([npc, character()]),
    dm: buildTextingPrompt(npc, info, undefined, 'Hello', state, 'READER').user
  }
}

it.each(['isLover', 'hasCrush', 'benefits'] as const)('limits private context to pairs and DMs for %s', flag => {
  const info = charInfo()
  info.flags[flag] = true
  const { pair, group, solo, dm } = prompts(info)
  for (const request of [pair, dm]) {
    expect(request.match(/requires condoms/g)).toHaveLength(1)
    expect(request).toContain('Never infer consent')
  }
  expect(group).not.toContain('requires condoms')
  expect(solo).not.toContain('requires condoms')
})

it('omits protection for missing or uninvolved contacts', () => {
  for (const info of [undefined, charInfo()]) {
    expect(JSON.stringify(prompts(info))).not.toContain('requires condoms')
  }
})

it('reads the current save on each request and respects disabling mid-game', () => {
  const info = charInfo()
  info.flags.benefits = true
  changePreference('partner', 'pills')
  const save = JSON.parse(JSON.stringify(game().toGameSave()))
  changePreference('partner', null)
  expect(prompts(info, 'male').pair).toContain('requires condoms')
  game().loadSave(save, playthroughRecord(), {})
  on = false
  expect(JSON.stringify(prompts(info, 'male'))).not.toContain('prefers birth control pills')
  on = true
  const { pair, dm } = prompts(info, 'male')
  for (const request of [pair, dm]) {
    expect(request).toContain('prefers birth control pills')
    expect(request).not.toContain('requires condoms')
  }
  changePreference('partner', null)
})

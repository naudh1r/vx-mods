import { beforeEach, expect, it, vi } from 'vitest'
import { character, charInfo, playthroughRecord } from '@game/test/fixtures'
import { gameOverWords, setHookRules } from '@game/src/renderer/mods/hooks'
import { useGameStore } from '@game/src/renderer/stores/gameStore'
import { carryModSlices } from '@game/packages/modkit/src/renderer/saveField'
import { families, flyHome, goHomeTo, picked } from '../src/home'
import { id } from '../src/mod'
import { relationships } from '../src/preferences'
import '../src/renderer'

const calls = vi.hoisted(() => ({ sent: 0, reply: {} as unknown }))
vi.mock('@vx/modkit/renderer', async () => {
  const { registerHooks } = await import('@game/src/renderer/mods/hooks')
  const { saveField, recordField } = await import('@game/packages/modkit/src/renderer/saveField')
  const { sceneField } = await import('@game/packages/modkit/src/renderer/sceneField')
  const { formatNumericGameDate, formatShortGameDate } = await import('@game/src/renderer/prompts/gameDate')
  const game = () => useGameStore.getState()
  return { registerHooks, saveField, recordField, sceneField, formatNumericGameDate, formatShortGameDate, isGraduationSlot: () => true, runStale: () => false, currentRun: () => ({}),
    readerPromptText: () => undefined, saveChanges: async () => ({ ok: true, data: 'written' }), objectSchema: (name: string, required: string[], properties: object) => ({ name, schema: { required, properties } }),
    completeStructured: async () => { calls.sent++; return { ok: true, data: calls.reply } },
    gameFacts: () => ({ playthroughId: game().playthroughId, readerPronouns: game().playerPronouns }), clock: () => ({ date: game().date, time: game().time, season: 'spring' }),
    character: (one: string) => game().characters[one], characterInfo: (one: string) => game().charInfo[one], scene: () => null, readerCommitment: () => null, addMemory: () => {} }
})
const state = () => relationships.read()
const own = { lines: ['a'], title: 'Thanks', message: ['b'] }
const words = () => gameOverWords(own, { reason: 'gameComplete', opening: null })

beforeEach(() => {
  setHookRules({ isOn: name => name === id, order: () => 0 })
  Object.assign(calls, { sent: 0, reply: { lines: Array.from({ length: 8 }, (_, i) => `Line ${i}.`) } })
  const cast = Object.fromEntries(['ann', 'bea', 'cat'].map(one => [one, character({ charId: one, firstName: one[0].toUpperCase() + one.slice(1), lastName: 'Vale' })]))
  const known = (more: object) => { const info = charInfo({ nameKnown: true }); Object.assign(info.flags, { hadSex: true, isLover: true, ...more }); return info }
  useGameStore.getState().reset()
  useGameStore.getState().loadSave({ ...JSON.parse(JSON.stringify(useGameStore.getState().toGameSave())), playthroughId: 'h', ex: {}, charInfo: { ann: known({ harem: true }), bea: known({ harem: true }), cat: known({}) } }, playthroughRecord({ playerPronouns: 'he', chars: Object.keys(cast) }), cast)
  const carried = { since: -60, paused: 0, by: '@reader', mark: 'm', day: 14 }
  relationships.set({ ...state(), pregnancies: { ann: carried, bea: carried, cat: carried }, told: { ann: '1/1', bea: '1/1', cat: '1/1' }, vows: { ann: true, cat: true } })
})

it('goes home only to those the reader has promised, and to several only where each of them shares', () => {
  expect(families()).toEqual(['ann', 'cat'])
  relationships.set({ ...state(), vows: { ann: true, bea: true, cat: true }, partings: { cat: { how: 'someone', now: 'living by the sea', on: 1, until: 11 } } })
  expect(families()).toEqual(['ann', 'bea'])
  expect([picked(['ann'], 'bea'), picked(['ann', 'bea'], 'cat'), picked(['cat'], 'ann'), picked(['ann'], 'ann')]).toEqual([['ann', 'bea'], ['cat'], ['ann'], []])
})

it('writes the ending once, plays it for a winning ending alone, and leaves nothing for the next semester', async () => {
  expect(words()).toBe(own)
  expect(await goHomeTo(['ann'])).toBeUndefined()
  expect([words().lines.length, words().title, gameOverWords(own, { reason: 'debt', opening: null })]).toEqual([8, 'Home', own])
  await flyHome()
  expect(words()).toBe(own)
  await goHomeTo(['ann'])
  expect([calls.sent, words().title]).toEqual([1, 'Home'])
  await goHomeTo(['cat'])
  await goHomeTo(['ann'])
  expect(calls.sent).toBe(2)
  relationships.set({ ...state(), partings: { ann: { how: 'someone', now: 'living by the sea', on: 1 } } })
  expect(words()).toBe(own)
  relationships.set({ ...state(), partings: {}, vows: { ann: true, bea: true, cat: true } })
  calls.reply = { lines: ['Too short.'] }
  expect((await goHomeTo(['bea']))?.code).toBe('HOME_EMPTY')
  expect(state().home?.who).toEqual(['ann'])
  expect(JSON.stringify(carryModSlices({}, { [id]: state() }, { term: 0, back: 210, characters: {} }))).not.toContain('Line 1.')
})

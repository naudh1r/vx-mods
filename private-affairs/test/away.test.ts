import { beforeEach, expect, it, vi } from 'vitest'
import { character, charInfo, playthroughRecord } from '@game/test/fixtures'
import { gameOverWords, modReachOut, modRequest, setHookRules, slotExpels, slotSettled, slotStatusLines } from '@game/src/renderer/mods/hooks'
import { useGameStore } from '@game/src/renderer/stores/gameStore'
import { spendPackage } from '@game/src/renderer/stores/inventoryActions'
import { castableIds, charAwayNow } from '@game/src/renderer/stores/timetable'
import type { GameSave } from '@shared/types'
import { reader } from '../src/conception'
import { leavingNow } from '../src/away'
import { id } from '../src/mod'
import { relationships } from '../src/preferences'
import { stage, type Choice } from '../src/stage'
import '../src/renderer'

const remembered = vi.hoisted(() => [] as [string, string][])
vi.mock('@vx/modkit/renderer', async () => {
  const { registerHooks } = await import('@game/src/renderer/mods/hooks')
  const { saveField, recordField } = await import('@game/packages/modkit/src/renderer/saveField')
  const { sceneField } = await import('@game/packages/modkit/src/renderer/sceneField')
  const { formatNumericGameDate, formatShortGameDate } = await import('@game/src/renderer/prompts/gameDate')
  const game = () => useGameStore.getState()
  const gameFacts = () => ({ playthroughId: game().playthroughId, readerPronouns: game().playerPronouns })
  return { registerHooks, saveField, recordField, sceneField, formatNumericGameDate, formatShortGameDate, gameFacts, useGameFacts: gameFacts, openPanel: () => true,
    // The game's own, but for the switch it asks first.
    leaveCampus: (_id: string, key: string, leaving: object) => { game().leaveCampus(key, leaving); return { ok: true, data: null } },
    clock: () => ({ date: game().date, time: game().time, season: 'spring' }), scene: () => null, freeForInvitation: () => true,
    addMemory: (_id: string, key: string, memory: { type: string }) => { remembered.push([key, memory.type]) },
    characterInfo: (key: string) => game().charInfo[key], character: (key: string) => game().characters[key],
    conversation: (key: string) => game().bunnyboard.conversations[key], currentRun: () => ({}), saveChanges: async () => ({ ok: true, data: null }),
    rosterIds: ({ alumni } = { alumni: false }) => alumni ? [...game().chars, ...game().alumni] : game().chars, botSays: () => true, bunnybotSays: () => true, useModOption: () => true }
})

const game = useGameStore.getState
const day = 70
const last = day + 3
const state = () => relationships.read()
const cast = ['Ann', 'Bea'].map(firstName => character({ charId: firstName.toLowerCase(), firstName, lastName: 'Vale' }))
const characters = Object.fromEntries(cast.map(c => [c.charId, c]))
const { year, dorm, major } = charInfo()
const settled = { year, dorm, major, schedule: { 0: 'MATH1' } }
const record = playthroughRecord({ playerPronouns: 'he', chars: ['ann', 'bea'], profiles: { ann: settled, bea: settled } })
const at = (date: number, time: 0 | 1) => { useGameStore.setState({ date, time }) }
const ctx = (ledger: object = {}) => ({ before: { ...game(), sceneLog: [], pendingLines: [] }, ledger: ledger as never, closingCast: [] })
const settle = (ledger?: object) => { slotSettled(ctx(ledger), spendPackage); stage.set({ item: null }) }
const load = (save: GameSave) => { game().loadSave(save, record, characters) }

/** Ann's hearing has gone against her while the reader stays. */
function start(told = true) {
  game().reset()
  remembered.length = 0
  const info = () => { const i = charInfo({ nameKnown: true, schedule: { 0: 'MATH1' } }); Object.assign(i.flags, { gaveContactInfo: true, isLover: told, hadSex: true }); return i }
  load({ ...JSON.parse(JSON.stringify(game().toGameSave())), playthroughId: 'away', charInfo: { ann: info(), bea: info() }, ex: {} })
  at(day, 0)
  relationships.set({ ...state(), pregnancies: { ann: { since: 0, paused: 0, by: reader } }, ...(told ? { told: { ann: '2/13' } } : {}),
    cases: { ann: { until: 63, hearing: day, verdict: 'out', letters: [{ kind: 'warning', on: 56 }, { kind: 'notice', on: 65 }] } } })
}
const goodbye = (choice: Choice, ledger?: object) => { at(last, 1); stage.set({ item: null, goodbye: { who: 'ann', choice } }); settle(ledger) }

beforeEach(() => { setHookRules({ isOn: name => name === id, order: () => 0 }) })

it('gives whoever is expelled three days, and leaves every earlier save alone', () => {
  start()
  const before = JSON.parse(JSON.stringify(game().toGameSave())) as GameSave
  settle()
  expect(state().away).toEqual({ ann: { last } })
  expect([game().chars, game().alumni, game().charInfo.ann.schedule]).toEqual([['bea'], ['ann'], {}])
  expect([day, last, last + 1].map(on => [charAwayNow('ann', on), castableIds(on).includes('ann')])).toEqual([[false, true], [false, true], [true, false]])
  // A reload keeps it, and settling again moves nothing.
  load(JSON.parse(JSON.stringify(game().toGameSave())))
  at(day, 1)
  settle()
  expect([state().away, game().alumni, charAwayNow('ann', last + 1)]).toEqual([{ ann: { last } }, ['ann'], true])
  load(before)
  expect([game().chars, game().charInfo.ann.schedule]).toEqual([['ann', 'bea'], { 0: 'MATH1' }])
})

it('asks for a goodbye on the last evening alone, and only of somebody close', () => {
  start()
  settle()
  const asked = () => ([[last - 1, 1], [last, 0], [last, 1], [last + 1, 1]] as const).map(([date, time]) => { at(date, time); return leavingNow() })
  expect(asked()).toEqual([undefined, undefined, 'ann', undefined])
  at(last, 1)
  expect(slotStatusLines({ nextSlot: 1, ...ctx() }).map(({ text }) => text)).toEqual(['Ann left Veridan tonight. You never said goodbye.'])
  settle()
  expect([state().away.ann, remembered]).toEqual([{ last, stand: 'missed' }, [['ann', 'hated']]])
  start(false)
  settle()
  expect(asked()).toEqual([undefined, undefined, undefined, undefined])
  at(last, 1)
  settle()
  expect([state().away.ann, remembered]).toEqual([{ last }, []])
})

it('has somebody stood by come back on a Saturday, texting first, and somebody let go stay gone', () => {
  start()
  settle()
  goodbye('heart', { privateAffairsNow: 'She is now living with her aunt and working at a bakery.' })
  const { visit } = state().away.ann
  expect(visit! % 7).toBe(5)
  expect(visit! - last).toBeGreaterThanOrEqual(10)
  expect(game().charInfo.ann.pursuing).toBe('living with her aunt and working at a bakery')
  expect([visit! - 1, visit!, visit! + 1].map(on => charAwayNow('ann', on))).toEqual([true, false, true])
  const texts = (date: number, time: 0 | 1) => modReachOut({ date, time, ledger: null, canText: () => true })?.charId
  expect([texts(last + 1, 0), texts(last + 5, 0), texts(visit!, 0), texts(visit!, 1)]).toEqual(['ann', undefined, 'ann', undefined])
  // Once the day is over another is picked, for as long as the semester has room.
  at(visit!, 1)
  settle()
  expect(state().away.ann.visit).toBeGreaterThan(visit!)
  expect(charAwayNow('ann', visit!)).toBe(state().away.ann.visit! < 123)

  start()
  settle()
  goodbye('over')
  expect(state().away.ann).toEqual({ last, stand: 'over' })
  expect([game().charInfo.ann.flags.isLover, game().charInfo.ann.left?.quiet, texts(last + 1, 0)]).toEqual([false, true, undefined])
})

it('keeps in touch with somebody who spent the evening with the reader anyway, and into the next semester', () => {
  start()
  settle()
  at(last, 1)
  slotSettled({ ...ctx(), closingCast: [cast[0]] }, spendPackage)
  expect([state().away.ann.stand, remembered]).toEqual(['seen', []])
  const [semester] = [{ index: 1, chars: ['bea'], alumni: ['ann'], classes: {}, occasions: [], jobClosures: {}, weather: [], before: { history: {}, playerSchedule: {}, events: [] },
    profiles: { bea: settled, ann: { ...settled, schedule: {}, pursuing: 'resting', left: { how: 'was expelled' } } } }]
  const { leavers: _gone, ...save } = JSON.parse(JSON.stringify(game().toGameSave())) as GameSave
  relationships.set({ ...state(), away: { ann: { last: last - 210, stand: 'heart' } } })
  game().loadSave({ ...save, ex: JSON.parse(JSON.stringify(game().toGameSave())).ex, semester: '2' }, { ...record, semesters: { 2: semester } }, characters)
  at(3, 1)
  settle()
  const { visit } = state().away.ann
  expect([visit! % 7, charAwayNow('ann', visit!), charAwayNow('ann', visit! + 1)]).toEqual([5, false, true])
})

it('has the morning after written from what was said the night before', () => {
  const asked = (choice?: Choice) => {
    start()
    settle()
    at(last, 1)
    if (choice) stage.set({ item: null, goodbye: { who: 'ann', choice } })
    const who = modReachOut({ date: last + 1, time: 0, ledger: null, canText: () => true })?.charId
    stage.set({ item: null })
    return who
  }
  expect([asked('money'), asked('heart'), asked('over'), asked()]).toEqual(['ann', 'ann', undefined, undefined])
})

it('settles an ending resumed from a save with the cast it was saved with', () => {
  start()
  settle()
  at(last, 1)
  useGameStore.setState({ cast: ['ann'] })
  slotSettled(ctx(), spendPackage)
  expect(state().away.ann.stand).toBe('seen')
})

it('gives two who are told on the same morning a day each', () => {
  start()
  relationships.set({ ...state(), pregnancies: { ...state().pregnancies, bea: { since: 0, paused: 0, by: reader } }, told: { ann: '2/13', bea: '2/13' }, cases: { ...state().cases, bea: state().cases.ann } })
  settle()
  expect(state().away).toEqual({ ann: { last }, bea: { last: last + 1 } })
})

it('ends the game for a reader who goes along', () => {
  start()
  settle()
  at(last, 1)
  expect(slotExpels({ ...ctx(), caught: false })).toBe(false)
  stage.set({ item: null, goodbye: { who: 'ann', choice: 'with' } })
  expect(slotExpels({ ...ctx(), caught: false })).toBe(true)
  const request = { user: 'x', schema: { schema: { properties: {}, required: [] } } } as never
  expect(modRequest('slot-intro', { input: { date: last + 1, time: 0 }, ledger: null } as never, request).schema.schema.required).toEqual(['privateAffairsFarewell'])
  slotSettled(ctx(), spendPackage)
  expect(gameOverWords({ lines: [], title: '', message: '' } as never, { reason: 'expulsion', opening: null }).title).toBe('Nobody made you')
  // Nothing of it goes on a save.
  load(JSON.parse(JSON.stringify(game().toGameSave())))
  expect(state().fate).toBeUndefined()
})

import { beforeEach, expect, it, vi } from 'vitest'
import { character, charInfo, playthroughRecord } from '@game/test/fixtures'
import { afterReachOut, gameOverWords, hangoutCheck, modReachOut, openingLook, readerBooked, modRequest, setHookRules, slotExpels, slotSettled, slotStatusLines } from '@game/src/renderer/mods/hooks'
import { useGameStore } from '@game/src/renderer/stores/gameStore'
import { spendPackage } from '@game/src/renderer/stores/inventoryActions'
import { castableIds, charAwayNow } from '@game/src/renderer/stores/timetable'
import type { GameSave } from '@shared/types'
import { reader } from '../src/conception'
import { leavingNow } from '../src/away'
import { settleTalk } from '../src/fallout'
import { acceptsWithout } from '../src/habit'
import { dropTrip, evenedAt, goHome, goOut, outNow } from '../src/saturdays'
import { id } from '../src/mod'
import { changePreference, relationships } from '../src/preferences'
import { stage, type Choice } from '../src/stage'
import '../src/renderer'

const remembered = vi.hoisted(() => [] as [string, string][])
const staged = vi.hoisted(() => ({ fail: false, cast: [] as readonly string[] }))
vi.mock('@vx/modkit/renderer', async () => {
  const { registerHooks } = await import('@game/src/renderer/mods/hooks')
  const { saveField, recordField } = await import('@game/packages/modkit/src/renderer/saveField')
  const { sceneField } = await import('@game/packages/modkit/src/renderer/sceneField')
  const { formatNumericGameDate, formatShortGameDate } = await import('@game/src/renderer/prompts/gameDate')
  const game = () => useGameStore.getState()
  const gameFacts = () => ({ playthroughId: game().playthroughId, readerPronouns: game().playerPronouns })
  return { registerHooks, saveField, recordField, sceneField, formatNumericGameDate, formatShortGameDate, gameFacts, useGameFacts: gameFacts, openPanel: () => true,
    startStagedScene: async (_: string, cast: readonly string[], _action: string, initialize: () => void) => { if (staged.fail) throw Error('no'); staged.cast = cast; initialize() },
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
  expect([state().away.ann, remembered]).toEqual([{ last, stand: 'missed', left: last }, [['ann', 'hated']]])
  start(false)
  settle()
  expect(asked()).toEqual([undefined, undefined, undefined, undefined])
  at(last, 1)
  settle()
  expect([state().away.ann, remembered]).toEqual([{ last }, []])
})

/** The first Saturday after she has left. */
const saturday = last + (12 - last % 7) % 7
const texts = (date: number, time: 0 | 1 = 0) => modReachOut({ date, time, ledger: null, canText: () => true })
const write = (date: number) => useGameStore.setState(s => ({ bunnyboard: { ...s.bunnyboard, conversations: { ann: { charId: 'ann', unread: 0, summary: null, messages: [{ id: 'm' + date, sender: 'player', text: 'Hey.', date, time: 0 }] } as never } } }))

it('spends a Saturday away, evening and night, and has the reader back on Sunday', async () => {
  start()
  settle()
  goodbye('heart', { privateAffairsNow: 'She is now living with her aunt and working at a bakery.' })
  expect(game().charInfo.ann.pursuing).toBe('living with her aunt and working at a bakery')
  expect([texts(last + 1)?.charId, texts(last + 3)?.charId]).toEqual(['ann', undefined])
  at(saturday, 0)
  expect([outNow(), charAwayNow('ann', saturday), readerBooked({ date: saturday, time: 1 })]).toEqual([['ann'], true, false])
  staged.fail = true
  await expect(goOut('ann')).rejects.toThrow()
  expect([outNow(), charAwayNow('ann', saturday)]).toEqual([['ann'], true])
  staged.fail = false
  await goOut('ann')
  expect([staged.cast, charAwayNow('ann', saturday), readerBooked({ date: saturday, time: 1 }), hangoutCheck({ charId: 'bea', startedBy: 'reader', date: saturday, time: 0 })]).toEqual([['ann'], false, true, false])
  settle()
  expect(state().away.ann).toMatchObject({ stand: 'heart', misses: 0 })
  at(saturday, 1)
  expect([evenedAt(), openingLook({ date: saturday, time: 1, reply: {} })?.room?.charId]).toEqual(['ann', 'ann'])
  expect(openingLook({ date: saturday + 1, time: 0, reply: { lines: ['a', 'b', 'c'] } })?.until).toBe(2)
  load(JSON.parse(JSON.stringify(game().toGameSave())))
  expect(evenedAt()).toBe('ann')
  settle()
  at(saturday + 1, 0)
  expect([openingLook({ date: saturday + 1, time: 0, reply: { lines: ['a', 'b', 'c'] } })?.until, charAwayNow('ann', saturday), readerBooked({ date: saturday + 1, time: 0 })]).toEqual([2, true, false])
  settle()
  expect([state().trip, outNow()]).toEqual([undefined, []])
  // A scene that never opened is no Saturday kept.
  at(saturday + 7, 0)
  await goOut('ann')
  stage.set({ item: null })
  dropTrip()
  expect([outNow(), charAwayNow('ann', saturday + 7), state().trip]).toEqual([['ann'], true, undefined])
  // Or home for the evening, with campus back as it was.
  at(saturday + 7, 0)
  await goOut('ann')
  at(saturday + 7, 1)
  goHome()
  expect([evenedAt(), charAwayNow('ann', saturday + 7), readerBooked({ date: saturday + 7, time: 1 })]).toEqual([undefined, true, false])
})

it('gives up on a reader who neither comes nor writes for three Saturdays, with a last word', () => {
  for (const writes of [true, false]) {
    start()
    settle()
    goodbye('heart')
    const said: (string | undefined)[] = []
    for (const week of [0, 1, 2]) {
      if (writes) write(saturday + 7 * week - 1)
      at(saturday + 7 * week, 0)
      settle()
      said.push(texts(saturday + 7 * week + 1)?.about)
    }
    expect(said.map(Boolean)).toEqual(writes ? [true, true, false] : [true, true, true])
    expect(state().away.ann.stand).toBe(writes ? 'heart' : 'over')
    if (writes) continue
    expect(game().charInfo.ann.flags.isLover).toBe(true)
    at(saturday + 15, 0)
    afterReachOut({ charId: 'ann', character: cast[0], reply: {} })
    // Only a text that says so is the last.
    expect(game().charInfo.ann.flags.isLover).toBe(true)
    afterReachOut({ charId: 'ann', character: cast[0], reply: { privateAffairsLastWord_ann: true } })
    expect([game().charInfo.ann.flags.isLover, game().charInfo.ann.left?.quiet, texts(saturday + 16)]).toEqual([false, true, undefined])
  }
  start()
  settle()
  goodbye('over')
  expect(state().away.ann).toEqual({ last, stand: 'over', left: last })
  expect([game().charInfo.ann.flags.isLover, game().charInfo.ann.left?.quiet, texts(last + 1)]).toEqual([false, true, undefined])
})

it('turns a friend of hers who loves the reader on them, until the two have had it out', () => {
  start()
  useGameStore.setState({ npcRelationships: { 'ann|bea': { affinity: 8 } } as never })
  settle()
  goodbye('over')
  expect(state().blamed).toEqual({})
  for (let date = last + 1; date < last + 5; date++) { at(date, 1); settle() }
  expect(state().blamed.bea).toMatchObject({ about: 'ann', friend: true, close: true })
  expect(remembered).toContainEqual(['bea', 'hated'])
  const bare = () => { changePreference('bea', 'flexible'); return acceptsWithout(cast[1], false, 'he') }
  expect(bare()).toBe(false)
  expect(texts(last + 6)?.charId).toBe('bea')
  afterReachOut({ charId: 'bea', character: cast[1], reply: { privateAffairsBlames_bea: true } })
  expect(texts(last + 20)?.charId).toBeUndefined()
  settleTalk('bea')
  expect([bare(), state().blamed.bea.talked]).toEqual([true, true])
})

it('keeps in touch with somebody who spent the evening with the reader anyway, and into the next semester', async () => {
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
  // Saturdays start over with the semester, though she is on no roster of it.
  at(12, 0)
  await goOut('ann')
  expect([staged.cast, charAwayNow('ann', 12), charAwayNow('ann', 13)]).toEqual([['ann'], false, true])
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
  expect([asked('heart'), asked('over'), asked()]).toEqual(['ann', undefined, undefined])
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

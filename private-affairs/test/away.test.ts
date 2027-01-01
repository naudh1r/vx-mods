import { beforeEach, expect, it, vi } from 'vitest'
import { character, charInfo, playthroughRecord } from '@game/test/fixtures'
import { afterReachOut, gameOverWords, hangoutCheck, modReachOut, modRequest, semesterEnds, setHookRules, slotExpels, slotSettled, slotStatusLines } from '@game/src/renderer/mods/hooks'
import { useGameStore } from '@game/src/renderer/stores/gameStore'
import { spendPackage } from '@game/src/renderer/stores/inventoryActions'
import { carryModSlices } from '@game/packages/modkit/src/renderer/saveField'
import { castableIds, charAwayNow } from '@game/src/renderer/stores/timetable'
import { READER_SPEAKER, type GameSave } from '@shared/types'
import { reader } from '../src/conception'
import { leavingNow } from '../src/away'
import { reachOutPrompt } from '../src/expecting'
import { settleTalk } from '../src/fallout'
import { acceptsWithout } from '../src/habit'
import { checkedUp, planLines, settleVisit, tripBlock, tripLines, tripNote } from '../src/saturdays'
import { id } from '../src/mod'
import { changePreference, relationships } from '../src/preferences'
import { settleSexes, sexOf } from '../src/sex'
import { stage, type Choice } from '../src/stage'
import '../src/renderer'

const remembered = vi.hoisted(() => [] as [string, string][])
const playing = vi.hoisted(() => ({ cast: [] as readonly string[], turns: 1 }))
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
    clock: () => ({ date: game().date, time: game().time, season: 'spring' }), scene: () => playing.cast.length ? { cast: playing.cast, created: false, replay: false, lines: Array.from({ length: playing.turns }, () => ({ speaker: READER_SPEAKER, text: '' })) } : null,
    charCommitment: () => null, readerCommitment: (date: number, time: number) => { const plans = game().events.filter(e => e.date === date && e.time === time); return plans.length ? { kind: 'plan', with: plans.flatMap(e => e.charIds) } : null }, freeForInvitation: () => true,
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
const texts = (date: number, time: 0 | 1 = 0) => modReachOut({ date, time, ledger: null, canText: () => true })[0]
const write = (date: number) => useGameStore.setState(s => ({ bunnyboard: { ...s.bunnyboard, conversations: { ann: { charId: 'ann', unread: 0, summary: null, messages: [{ id: 'm' + date, sender: 'player', text: 'Hey.', date, time: 0 }] } as never } } }))

/** A scene of the game's own with `who`, up to its settling. */
const plays = (date: number, time: 0 | 1, ...who: string[]) => { at(date, time); playing.cast = who }
const over = () => { slotSettled({ ...ctx(), before: { ...game(), cast: [...playing.cast], sceneLog: [], pendingLines: [] } }, spendPackage); playing.cast = []; stage.set({ item: null }) }
const plan = (date: number, time: 0 | 1, ...charIds: string[]) => { game().addEvents([{ id: `${date}/${time}/${charIds.join()}`, date, time, charIds, title: 'Out', description: 'Out', madeOn: { date: date - 1, time: 1 } }]) }

it('asks for Saturday on a Friday evening, and spends it away until the tram back', async () => {
  start()
  settle()
  goodbye('heart', { privateAffairsNow: 'She is now living with her aunt and working at a bakery.' })
  expect(game().charInfo.ann.pursuing).toBe('living with her aunt and working at a bakery')
  expect([texts(last + 1)?.charId, texts(last + 3)?.charId]).toEqual(['ann', undefined])
  // Her first text away may fall on the Friday morning, and only the evening's asks for Saturday.
  const asks = (time: 0 | 1) => { texts(saturday - 1, time); return reachOutPrompt.lines!({ character: cast[0], info: game().charInfo.ann, date: saturday - 1 }).join().includes('does ask the reader') }
  expect([asks(0), asks(1), asks(0)]).toEqual([false, true, false])
  // Nor is anything settled by then, whatever is said of it.
  const plans = (time: 0 | 1) => { at(saturday - 1, time); return planLines(['ann_vale']).join().includes('never counts') }
  expect([plans(0), plans(1)]).toEqual([true, false])
  // Only that Saturday can be planned with her.
  expect([saturday - 1, saturday, saturday + 1].map(date => charAwayNow('ann', date))).toEqual([true, false, true])
  at(saturday - 1, 1)
  expect(texts(saturday - 1, 1)?.about).toContain('check-up')
  afterReachOut({ charId: 'ann', character: cast[0], reply: {} })
  expect(state().away.ann).toMatchObject({ asked: saturday, check: saturday })
  expect(planLines(['ann_vale']).join()).toContain('Check-up with Ann')
  plan(saturday, 0, 'ann')
  expect(texts(saturday - 1, 1)?.charId).toBeUndefined()
  plays(saturday, 0, 'ann')
  expect([checkedUp(['ann'], saturday), hangoutCheck({ charId: 'bea', startedBy: 'reader', date: saturday, time: 0 })]).toEqual([['ann'], false])
  // What is said of tonight or of next week is no plan, by the scene's own books or by the calendar.
  const chars = { items: { enum: ['ann_vale', 'bea_vale'] } }
  const asked = settleVisit({ user: '', schema: { schema: { properties: { plans: { items: { properties: { chars } } } } } } } as never)
  expect((asked.schema.schema as { properties: { plans: { items: { properties: { chars: typeof chars } } } } }).properties.plans.items.properties.chars.items.enum).toEqual(['bea_vale'])
  expect(planLines(['ann_vale']).join()).toContain('never counts')
  over()
  expect(state().away.ann).toMatchObject({ stand: 'heart', misses: 0, met: saturday })
  load(JSON.parse(JSON.stringify(game().toGameSave())))
  at(saturday, 1)
  const planned = game().events.length
  plan(saturday, 1, 'ann')
  expect([game().events.length - planned, charAwayNow('ann', saturday), charAwayNow('ann', saturday + 7), hangoutCheck({ charId: 'bea', startedBy: 'reader', date: saturday, time: 1 })]).toEqual([0, true, false, true])
  settle()
  expect(state().away.ann.misses).toBe(0)
})

it('has two of them ask at once, and be seen one after the other or together', () => {
  start()
  settle()
  goodbye('heart')
  game().leaveCampus('bea', { how: 'was expelled', now: 'resting' })
  relationships.set({ ...state(), away: { ...state().away, bea: { last, stand: 'heart' } }, pregnancies: { ...state().pregnancies, bea: { since: 0, paused: 0, by: reader } }, told: { ...state().told, bea: '2/13' } })
  at(saturday - 2, 0)
  settle()
  at(saturday - 1, 1)
  const both = modReachOut({ date: saturday - 1, time: 1, ledger: null, canText: () => true })
  expect(both.map(({ charId, about }) => [charId, about.includes('check-up')])).toEqual([['ann', true], ['bea', true]])
  for (const one of cast) afterReachOut({ charId: one.charId, character: one, reply: {} })
  const before = JSON.parse(JSON.stringify(game().toGameSave()))
  const told = (text: string) => modRequest('dm', { character: cast[0], info: game().charInfo.ann, state: { date: saturday - 1, time: 1, charInfo: {} } as never, newMessage: text }, { user: '', schema: { schema: {} } } as never).user
  expect([told('Can Beas checkup be with yours?'), told('Bea says hi.')].map(text => text.includes('on one visit'))).toEqual([true, false])
  // By day with one, back on the tram, and the evening with the other.
  plays(saturday, 0, 'ann')
  over()
  expect([charAwayNow('ann', saturday), charAwayNow('bea', saturday)]).toEqual([true, false])
  plays(saturday, 1, 'bea')
  // A night over is for After Hours to say, and the morning after it still starts out of town.
  expect([{ stayedOverWith: 'bea_vale' }, { stayedOverWith: 'none' }].map(ledger => tripBlock(saturday + 1, 0, ledger).split('\n')[0])).toEqual(['STILL OUT OF TOWN', 'BACK FROM OUT OF TOWN'])
  over()
  expect([state().away.ann.misses, state().away.bea.misses]).toEqual([0, 0])
  // Or in the same waiting room, where each learns of the other.
  load(before)
  plays(saturday, 0, 'ann', 'bea')
  expect(checkedUp(['ann', 'bea'], saturday)).toEqual(['ann', 'bea'])
  // Whoever the reader sits with hears with them what it is, and the other one alone.
  const kept = state()
  relationships.set({ ...kept, pregnancies: Object.fromEntries(['ann', 'bea'].map(one => [one, { ...kept.pregnancies[one], since: saturday - 130 }])) })
  settleSexes({ before: { date: saturday, time: 1, cast: ['ann'] } as never, ledger: null })
  expect(['ann', 'bea'].map(one => state().pregnancies[one].seen)).toEqual(['both', 'hers'])
  relationships.set(kept)
  // In with one after the other, and nobody hidden for longer than a turn.
  const moves = [1, 2, 3, 4, 5, 6].map(turns => { playing.turns = turns; return tripLines(['ann', 'bea'], saturday, 0).join().match(/(?:show|hide):\w+/g) })
  const ends = [4, 5].map(turns => { playing.turns = turns; return 'end_scene' in (modRequest('scene', { cast, state: { date: saturday, time: 0 }, query: '' } as never, { user: '', schema: { schema: { properties: { end_scene: {} }, required: ['end_scene'] } } } as never).schema.schema.properties as object) })
  expect(ends).toEqual([false, true])
  playing.turns = 1
  // Agreed to by both, it is no news to either.
  const news = () => tripLines(['ann', 'bea'], saturday, 0).join().includes('none of this is news')
  const alone = news()
  plan(saturday, 0, 'ann', 'bea')
  expect([alone, news()]).toEqual([false, true])
  expect(moves).toEqual([null, ['hide:bea_vale'], ['show:bea_vale'], ['hide:ann_vale'], ['show:ann_vale'], null])
  over()
  expect([state().rumors.ann.who.bea?.father, state().rumors.bea.who.ann?.father]).toEqual([true, true])
})

it('gives up on a reader who neither comes nor writes for three Saturdays, with a last word', () => {
  for (const writes of [true, false]) {
    start()
    settle()
    goodbye('heart')
    const said: (string | undefined)[] = []
    for (const week of [0, 1, 2]) {
      const date = saturday + 7 * week
      at(date - 1, 1)
      afterReachOut({ charId: 'ann', character: cast[0], reply: {} })
      if (writes) write(date - 1)
      // Stood up on the first of them.
      if (!week) plan(date, 0, 'ann')
      at(date, 1)
      settle()
      said.push(texts(date + 1)?.about)
    }
    expect(said.map(Boolean)).toEqual(writes ? [true, false, false] : [true, false, true])
    expect(state().away.ann).toMatchObject({ stand: writes ? 'heart' : 'over', misses: 3 })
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
  // Nor can she say yes to a visit that no day is open for.
  expect([tripNote(cast[0], last, 0), tripNote(cast[0], last + 1, 0), tripNote(cast[1], last + 1, 0)].map(lines => lines.length)).toEqual([0, 1, 0])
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
  const bare = () => { changePreference('bea', 'flexible'); return acceptsWithout(cast[1], day, 'he') }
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
  expect([charAwayNow('ann', 5), charAwayNow('ann', 6)]).toEqual([false, true])
})

it('has the morning after written from what was said the night before', () => {
  const asked = (choice?: Choice) => {
    start()
    settle()
    at(last, 1)
    if (choice) stage.set({ item: null, goodbye: { who: 'ann', choice } })
    const who = modReachOut({ date: last + 1, time: 0, ledger: null, canText: () => true })[0]?.charId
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

it('has everybody pregnant by the reader live out of town after the break, and write from there', () => {
  start()
  const about = (date: number, time: 0 | 1 = 0) => { at(date, time); return modReachOut({ date, time, ledger: null, canText: () => true }) }
  useGameStore.setState({ graduating: ['bea'], date: 123, time: 0 })
  relationships.set({ ...state(), cases: {}, pregnancies: Object.fromEntries([['ann', 60], ['bea', 112]].map(([one, since]) => [one, { since: since as number, paused: 0, by: reader, day: 14, mark: 'a' }])), told: { ann: '4/1' }, decisions: { ann: { what: 'register', along: 30, known: true } },
    checks: { ann: { next: 70, strikes: 1 } }, chances: [{ slot: 244, carrier: 'bea', by: reader, percent: 100 }] })
  semesterEnds({ graduating: ['bea'] })
  expect([game().chars, game().charInfo.ann.left?.graduated, game().charInfo.bea.left?.graduated, state().chances]).toEqual([[], undefined, true, []])
  // Gone on from twice, as from a save of the ending, it changes nothing more.
  const once = state()
  semesterEnds({ graduating: [] })
  expect(state()).toEqual(once)
  expect([once.away.ann, once.checks]).toEqual([{ last: 123, stand: 'seen', moved: 'out' }, {}])

  const ex = carryModSlices({}, { [id]: state() }, { term: 0, back: 210, characters: {} })
  const semester = { index: 1, chars: [], alumni: ['ann', 'bea'], classes: {}, occasions: [], jobClosures: {}, weather: [], before: { history: {}, playerSchedule: {}, events: [] },
    profiles: Object.fromEntries(['ann', 'bea'].map(one => [one, { ...settled, schedule: {}, pursuing: 'resting', left: { how: 'moved' } }])) }
  const { leavers: _gone, ...save } = JSON.parse(JSON.stringify(game().toGameSave())) as GameSave
  game().loadSave({ ...save, ex, semester: '2' }, { ...record, semesters: { 2: semester } }, characters)
  expect(about(0).map(one => one.charId)).toEqual(['ann'])
  afterReachOut({ charId: 'ann', character: cast[0], reply: {} })
  expect(about(1).some(one => one.charId === 'ann')).toBe(false)
  settle()
  expect([charAwayNow('ann', 5), charAwayNow('ann', 6)]).toEqual([false, true])
  // Whoever has not told the reader yet does so before anything else.
  const { ann: _told, ...told } = state().told
  relationships.set({ ...state(), told, texted: {} })
  expect(about(3)[0].about).toContain('she found out she is pregnant')
})

it('ends the game for a reader who goes along', () => {
  start()
  settle()
  at(last, 1)
  expect(slotExpels({ ...ctx(), caught: false })).toBe(false)
  stage.set({ item: null, goodbye: { who: 'ann', choice: 'with' } })
  expect(slotExpels({ ...ctx(), caught: false })).toBe(true)
  const request = { user: 'x', schema: { schema: { properties: {}, required: [] } } } as never
  expect(modRequest('slot-intro', { input: { date: last + 1, time: 0 }, ledger: null } as never, request).schema.schema.required).toEqual(['privateAffairsFarewell', 'privateAffairsLater'])
  slotSettled(ctx(), spendPackage)
  expect(gameOverWords({ lines: [], title: '', message: '' } as never, { reason: 'expulsion', opening: null }).title).toBe('Nobody made you')
  // Some months on there is a baby, written with the goodbye or not.
  const words = (opening: object | null) => gameOverWords({ lines: [], title: '', message: [] }, { reason: 'expulsion', opening: opening as never }).lines
  const own = ['One.', 'Two.']
  expect([words({ privateAffairsLater: own }).slice(-2), state().fate?.baby]).toEqual([own, sexOf('ann')])
  expect(words({ privateAffairsLater: ['One.'] })).toEqual(words(null))
  // Nothing of it goes on a save.
  load(JSON.parse(JSON.stringify(game().toGameSave())))
  expect(state().fate).toBeUndefined()
})

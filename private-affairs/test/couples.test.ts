import { beforeEach, expect, it, vi } from 'vitest'
import { character, charInfo, playthroughRecord } from '@game/test/fixtures'
import { fileFeedPost, modRequest, setHookRules, slotSettled } from '@game/src/renderer/mods/hooks'
import { useGameStore } from '@game/src/renderer/stores/gameStore'
import { spendPackage } from '@game/src/renderer/stores/inventoryActions'
import { carryModSlices } from '@game/packages/modkit/src/renderer/saveField'
import { READER_SPEAKER } from '@shared/types'
import { expose, reader } from '../src/conception'
import { applyCouple, askCouple, coupleLines, couplePosterNote, coupleText, shownOnPage } from '../src/couples'
import { settleDoubts } from '../src/doubt'
import { id } from '../src/mod'
import { relationships, type Couple } from '../src/preferences'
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
    npcRelationships: () => game().npcRelationships, clock: () => ({ date: game().date, time: game().time, season: 'spring' }), scene: () => playing.cast.length ? { cast: playing.cast, created: false, replay: false, lines: Array.from({ length: playing.turns }, () => ({ speaker: READER_SPEAKER, text: '' })) } : null,
    charCommitment: () => null, readerCommitment: (date: number, time: number) => { const plans = game().events.filter(e => e.date === date && e.time === time); return plans.length ? { kind: 'plan', with: plans.flatMap(e => e.charIds) } : null }, freeForInvitation: () => true,
    addMemory: (_id: string, key: string, memory: { type: string }) => { remembered.push([key, memory.type]) },
    characterInfo: (key: string) => game().charInfo[key], character: (key: string) => game().characters[key],
    conversation: (key: string) => game().bunnyboard.conversations[key], currentRun: () => ({}), saveChanges: async () => ({ ok: true, data: null }),
    rosterIds: ({ alumni } = { alumni: false }) => alumni ? [...game().chars, ...game().alumni] : game().chars, botSays: () => true, bunnybotSays: () => true, useModOption: () => true }
})

const game = useGameStore.getState
const state = () => relationships.read()
const cast = [character({ charId: 'ann', firstName: 'Ann', lastName: 'Vale' }), character({ charId: 'bob', firstName: 'Bob', lastName: 'Vale', gender: 'male' })]
const settled = { year: charInfo().year, dorm: charInfo().dorm, major: charInfo().major, schedule: {} }
const record = playthroughRecord({ playerPronouns: 'he', chars: ['ann', 'bob'], profiles: { ann: settled, bob: settled } })

function start(run: number, dating = true) {
  game().reset()
  const info = () => { const i = charInfo({ nameKnown: true }); i.flags.gaveContactInfo = true; return i }
  game().loadSave({ ...JSON.parse(JSON.stringify(game().toGameSave())), playthroughId: `c${run}`, charInfo: { ann: info(), bob: info() }, ex: {} }, record, Object.fromEntries(cast.map(c => [c.charId, c])))
  useGameStore.setState({ npcRelationships: { 'ann|bob': { affinity: 5, ...(dating ? { dating: 0 } : {}) } } })
  relationships.set({ ...state(), pills: { ann: false } })
}
/** A half-day the two spend in Ann's room, or anywhere else. */
function slot(date: number, time: 0 | 1, location = 'room') {
  useGameStore.setState({ date, time, npcOverlay: { date, time, groups: [{ location, host: 'ann', members: ['ann', 'bob'] }], wentOut: [] } })
  slotSettled({ before: { ...game(), cast: [], sceneLog: [], pendingLines: [] }, ledger: { acts: [] } as never, closingCast: [] }, spendPackage)
}
/** How many of forty games have one after a month of it. */
function share(setUp: () => void = () => {}, dating = true, location = 'room') {
  let count = 0
  for (let run = 0; run < 40; run++) {
    start(run, dating)
    setUp()
    for (let date = 31; date < 61; date++) slot(date, 1, location)
    if (state().couples.ann) count++
  }
  return count
}

beforeEach(() => { setHookRules({ isOn: name => name === id, order: () => 0 }) })

it('takes a night in of two who are dating, and never leaves the father in doubt', () => {
  expect(share()).toBeGreaterThan(5)
  expect([share(undefined, false), share(undefined, true, 'gym')]).toEqual([0, 0])
  expect(share(() => { relationships.set({ ...state(), pregnancies: { ann: { since: 20, paused: 0, by: reader } } }) })).toBe(0)
  // The other way round as well.
  start(0)
  relationships.set({ ...state(), couples: { ann: { with: 'bob', on: 30, mark: 'm' } } })
  expose(80, 'ann', reader, 100)
  expect(state().chances).toEqual([])
})

const hidden: Couple = { with: 'bob', on: 5, mark: '', what: 'hide', since: 30, out: 40 }
/** Plays it from the day campus knows to the end of March. */
function hearing(run: number) {
  start(run)
  relationships.set({ ...state(), couples: { ann: { ...hidden, mark: `m${run}` } } })
  for (let date = 41; date < 70; date++) slot(date, 1, 'gym')
  return state().couples.ann
}

it('has the Dean send away whoever the hearing goes against, and nobody else', () => {
  const seen = new Set<string>()
  for (let run = 0; run < 40; run++) {
    const { verdict, what } = hearing(run)
    if (!verdict) continue
    seen.add(verdict)
    expect([what, game().alumni.toSorted()]).toEqual(['register', { warned: [], him: ['bob'], her: ['ann'], both: ['ann', 'bob'] }[verdict]])
  }
  expect(seen).toEqual(new Set(['warned', 'him', 'her', 'both']))
})

it('leaves what they post to them, and lets campus read it', async () => {
  start(0)
  relationships.set({ ...state(), couples: { ann: { with: 'bob', on: 5, mark: 'm', what: 'hide', since: 38 } } })
  useGameStore.setState({ date: 45, time: 0 })
  const post = async (text: string) => {
    const filing = { charId: 'bob', post: { id: 'p', text, date: 45, time: 0, likes: 0 }, reply: { char: 'bob', text }, held: false, featured: false }
    await fileFeedPost(filing as never, { nudge: () => {} })
    return [filing.held, state().couples.ann.out]
  }
  expect([await post('Leg day.'), await post('Gonna be a dad lol')]).toEqual([[false, undefined], [false, 45]])
})

it('asks one of the two what they settled only while it is open', () => {
  start(0)
  playing.cast = ['bob']
  const ask = () => Object.keys((modRequest('ledger', { charKeys: ['bob_vale'], state: { date: 45, charInfo: game().charInfo } as never } as never, { user: "SCENE SO FAR\n'''\nhi\n'''", system: '', schema: { name: 'l', schema: { properties: {}, required: [] } } } as never) as never as { schema: { schema: { properties: object } } }).schema.schema.properties).includes('privateAffairsCouple')
  useGameStore.setState({ date: 45, time: 0 })
  expect(ask()).toBe(false)
  relationships.set({ ...state(), couples: { ann: { with: 'bob', on: 5, mark: 'm' } } })
  expect(ask()).toBe(true)
  slotSettled({ before: { ...game(), cast: ['bob'], sceneLog: [{ speaker: READER_SPEAKER, text: 'hi' }], pendingLines: [] }, ledger: { acts: [], privateAffairsCouple: 'register' } as never, closingCast: [cast[1]] }, spendPackage)
  expect(state().couples.ann).toMatchObject({ told: true, what: 'register', since: 45 })
  expect(ask()).toBe(false)
  playing.cast = []
})

it('goes on through the break, with the days counted from the new semester', () => {
  start(0)
  relationships.set({ ...state(), couples: { ann: { with: 'bob', on: 60, mark: 'm', what: 'hide', since: 90, out: 100, told: true }, bea: { with: 'bob', on: 5, mark: 'n', over: { how: 'ended', on: 110 } } } })
  const ex = carryModSlices({}, { [id]: state() }, { term: 0, back: 155, characters: {} })
  game().reset()
  game().loadSave({ ...JSON.parse(JSON.stringify(game().toGameSave())), ex } as never, record, {})
  expect(state().couples).toEqual({ ann: { with: 'bob', on: -95, mark: 'm', what: 'hide', since: -65, out: -55, told: true } })
})

/** Ann was with the reader on day 45 and with Bob the evening after, and one of the two has a child coming. */
function both(mine: boolean) {
  start(0)
  relationships.set({ ...state(), overrides: { ann: 'unprotected', bob: 'unprotected' } })
  if (mine) relationships.set({ ...state(), pregnancies: { ann: { since: 45, paused: 0, by: reader, day: 15, mark: 'm' } } })
  else relationships.set({ ...state(), couples: { ann: { with: 'bob', on: 45, mark: 'm' } }, near: { ann: { mine: 45 } } })
  slot(46, 1)
}
/** Everything a model or the reader could read the father off. */
const told = (date: number) => JSON.stringify([...cast.flatMap(npc => (['scene', 'dm', 'group'] as const).map(where => coupleLines(npc, date, '', where))),
  cast.map(npc => couplePosterNote(npc, date)), coupleText(date, 0, () => true), shownOnPage('ann', date, state()),
  cast.map(npc => askCouple({ user: 'dna', system: '', schema: { name: 'x', schema: { properties: {}, required: [] } } }, npc, date, true))])

it('keeps the father in doubt between the reader and another, and lets nothing on before the test', () => {
  const said = [true, false].map(mine => {
    both(mine)
    expect([state().pregnancies, state().couples.ann.doubt]).toEqual([{}, mine ? { mine: true } : {}])
    const open = [told(75)]
    applyCouple('ann', { couple: 'told', dna: true }, 75)
    open.push(told(76))
    relationships.set({ ...state(), couples: { ann: { ...state().couples.ann, doubt: { ...state().couples.ann.doubt, test: 95 } } } })
    open.push(told(101))
    expect(told(102)).toContain(mine ? 'the reader is the father' : 'Bob is the father')
    return open
  })
  expect(said[0]).toEqual(said[1])
  expect(said[0][0]).toContain('either the reader or')
  // A last time with him in another cycle leaves nothing in doubt.
  start(0)
  relationships.set({ ...state(), overrides: { ann: 'unprotected', bob: 'unprotected' }, pregnancies: { ann: { since: 45, paused: 0, by: reader, day: 15, mark: 'm' } }, near: { ann: { his: 20, with: 'bob' } } })
  slot(46, 1, 'gym')
  expect(Object.keys(state().pregnancies)).toEqual(['ann'])
})

it('makes one that is the reader’s after all theirs in every way, and leaves any other with the two', () => {
  both(true)
  applyCouple('ann', { couple: 'register' }, 75)
  settleDoubts(102, 'spring')
  expect(state()).toMatchObject({ couples: {}, pregnancies: { ann: { since: 45, by: reader, mark: 'm' } }, told: { ann: expect.any(String) }, toldAt: { ann: 57 }, decisions: { ann: { what: 'register', along: 30, known: true } }, fathers: [['ann', 'bob']] })
  both(false)
  settleDoubts(102, 'spring')
  expect([state().pregnancies, state().couples.ann.doubt]).toEqual([{}, undefined])
})

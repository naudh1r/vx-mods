import { seededRand } from '@vx/modkit/shared'
import { beforeEach, expect, it, vi } from 'vitest'
import { character, charInfo, playthroughRecord } from '@game/test/fixtures'
import { afterDmReply, fileFeedPost, modRequest, setHookRules, slotSettled } from '@game/src/renderer/mods/hooks'
import { useGameStore } from '@game/src/renderer/stores/gameStore'
import { spendPackage } from '@game/src/renderer/stores/inventoryActions'
import { carryModSlices } from '@game/packages/modkit/src/renderer/saveField'
import { READER_SPEAKER } from '@shared/types'
import { expose, reader } from '../src/conception'
import { independentTests, paternityFor, applyCouple, askCouple, coupleLines, couplePosterNote, coupleText, shownOnPage } from '../src/couples'
import { testCosts, settleTest, settleFather, settleDoubts, testRow } from '../src/doubt'
import { heldOn } from '../src/hearing'
import { lettersOf, paragraphs } from '../src/letters'
import { giveSample, sampleDue } from '../src/proof'
import { stage, type Denial } from '../src/stage'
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

it('keeps the original peak odds and multiplier for off-screen nights', () => {
  for (const [date, base] of [[42, 25], [43, 25], [44, 30]]) {
    for (let run = 0; run < 40; run++) {
      start(run)
      relationships.set({ ...state(), overrides: { ann: 'unprotected', bob: 'unprotected' } })
      slot(date, 1)
      const roll = seededRand(`${id}:couple:conceive:v1:c${run}:ann:0:${date * 2 + 1}`)()
      expect(!!state().couples.ann).toBe(roll * 100 < base * 1.5)
    }
  }
})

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

it('keeps two of one man apart, and lets a second begin beside another', () => {
  start(0)
  const cara = character({ charId: 'cara', firstName: 'Cara', lastName: 'Moss' })
  useGameStore.setState({ date: 60, time: 0, chars: ['ann', 'bob', 'cara'], characters: { ...game().characters, cara }, charInfo: { ...game().charInfo, cara: charInfo({ nameKnown: true }) } })
  const quiet: Couple = { with: 'bob', on: 5, mark: 'm', what: 'register', since: 30, told: true, out: 40 }
  relationships.set({ ...state(), couples: { ann: quiet, cara: { with: 'bob', on: 10, mark: 'n' } } })
  expect(coupleLines(cast[1], 60, '', 'scene')).toHaveLength(2)
  expect(paternityFor('bob', 60, state()).map(row => row.her)).toEqual(['ann'])
  // With Ann there he says nothing of the one nobody knows about.
  expect(coupleLines(cast[1], 60, '', 'group', ['ann', 'bob'])).toEqual([])
  // A reply that does not say which of the two it is about settles neither.
  applyCouple('bob', { couple: 'hide' }, 60)
  expect(state().couples.cara.what).toBeUndefined()
  applyCouple('bob', { couple: 'hide', of: { her: 'cara', mark: 'n' } }, 60)
  expect([state().couples.ann, state().couples.cara]).toEqual([quiet, { with: 'bob', on: 10, mark: 'n', told: true, disclosedOn: 60, what: 'hide', since: 60 }])
  expect(paternityFor('bob', 60, state()).map(row => row.her).sort()).toEqual(['ann', 'cara'])
  let begun = 0
  for (let run = 0; run < 40; run++) {
    start(run)
    relationships.set({ ...state(), couples: { cara: quiet } })
    useGameStore.setState({ chars: ['ann', 'bob', 'cara'], characters: { ...game().characters, cara } })
    for (let date = 31; date < 61; date++) slot(date, 1)
    if (state().couples.ann) begun++
  }
  expect(begun).toBeGreaterThan(5)
})

it('takes back what a reply settled of another couple when it is written again', () => {
  const texts = (first: object, second: object) => {
    start(0)
    useGameStore.setState({ date: 60, time: 0 })
    relationships.set({ ...state(), couples: { ann: { with: 'bob', on: 5, mark: 'm', doubt: {} } } })
    const thread = (exReplyTo?: string) => ({ charId: 'bob', unread: 0, summary: null, messages: [{ id: 'p1', sender: 'player', text: 'so?', date: 60, time: 0 }, { id: 'r', sender: 'contact', text: 'x', date: 60, time: 0, ...(exReplyTo ? { exReplyTo } : {}) }] })
    for (const reply of [first, second]) {
      useGameStore.setState({ bunnyboard: { ...game().bunnyboard, conversations: { bob: thread(reply === second ? 'p1' : undefined) } } } as never)
      afterDmReply({ charId: 'bob', character: cast[1], reply: { messages: ['x'], ...reply } } as never)
    }
    return state().couples.ann
  }
  const none = { privateAffairsCouple: 'none', privateAffairsHeKnows: false }
  remembered.length = 0
  expect(texts({ privateAffairsCouple: 'end', privateAffairsHeKnows: true }, none)).toEqual({ with: 'bob', on: 5, mark: 'm', doubt: {} })
  slot(60, 0, 'gym')
  expect(remembered).toEqual([])
  expect(texts({ privateAffairsCouple: 'end' }, { privateAffairsCouple: 'register' })).toMatchObject({ what: 'register', told: true })
  texts(none, { privateAffairsHeKnows: true })
  slot(60, 0, 'gym')
  slot(60, 1, 'gym')
  expect(remembered).toEqual([['bob', 'hated']])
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
  // Whoever was first is the father, though his is rolled that night and the reader's days later.
  const first = new Set<string>()
  for (let run = 0; run < 60; run++) {
    start(run)
    relationships.set({ ...state(), couples: { ann: { with: 'bob', on: 46, mark: 'm' } }, near: { ann: { mine: 45 } }, chances: [{ slot: 90, carrier: 'ann', by: reader, percent: 30 }] })
    slot(48, 1, 'gym')
    expect(state().pregnancies).toEqual({})
    const { on, doubt } = state().couples.ann
    first.add(`${on} ${JSON.stringify(doubt)}`)
  }
  expect(first).toEqual(new Set(['45 {"mine":true}', '46 {}']))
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

/** Ann's hidden pregnancy, with campus naming the reader beside Bob, brought to the hearing the reader is called to. */
function called(mine: boolean, denial: Denial[], sampled = false) {
  both(mine)
  relationships.set({ ...state(), couples: { ann: { ...state().couples.ann, what: 'hide', since: 55, out: 56, doubt: { ...state().couples.ann.doubt, named: true } } } })
  let date = 57
  for (; date < 95 && !heldOn(date, true).length; date++) {
    slot(date, 1, 'gym')
    // She answers no letter by herself.
    if (state().cases.ann) relationships.set({ ...state(), cases: { ann: { ...state().cases.ann, answered: true } } })
  }
  expect([lettersOf(date).map(({ letter }) => letter.kind), state().couples.ann.told]).toEqual([['warning', 'notice'], undefined])
  if (sampled) {
    const { ann } = state().couples
    relationships.set({ ...state(), couples: { ann: { ...ann, told: true, doubt: { ...ann.doubt, agreed: true } } } })
    useGameStore.setState({ date, time: 0 })
    expect(testRow({ date, time: 0 })).toEqual([])
    relationships.set({ ...state(), couples: { ann: { ...ann, told: true, doubt: { ...ann.doubt, agreed: true, test: date - 1 } } } })
  }
  stage.set({ item: null, hearing: { carriers: ['ann'], notes: denial.map((one, i) => ({ at: i, mood: 'stern', turn: true, read: true, denial: one, answers: [{ question: 'knew', mark: 'honest' }, { question: 'why', mark: 'honest' }, { question: 'hush', mark: 'honest' }] })) } })
  slot(date, 0, 'gym')
  stage.set({ item: null })
  return date
}
/** Gives the sample on the first morning there is for it, and plays on until the Dean has written. */
function tested(date: number) {
  slot(date, 1, 'gym')
  while (sampleDue(++date) === undefined) slot(date, 1, 'gym')
  giveSample('ann', date)
  for (const by = date + 12; date < by && !lettersOf(date).some(({ letter }) => letter.kind === 'found' || letter.kind === 'result'); date++) slot(date, 1, 'gym')
  const { carrier, letter, own } = lettersOf(date).at(-1)!
  return { date, kind: letter.kind, text: paragraphs(carrier, letter, own, 'spring').join(' ') }
}

it('hears the reader over a child that may not be theirs, and lets the test clear them', () => {
  const date = called(false, ['unsure', 'agreed'])
  expect(state()).toMatchObject({ couples: { ann: { told: true, what: 'register', doubt: { dean: true, agreed: true } } }, cases: { ann: { test: { other: 'bob', unsure: true } } }, pregnancies: {} })
  const { kind, text, date: on } = tested(date)
  expect([kind, text.includes('you are not the father')]).toEqual(['found', true])
  slot(on, 1, 'gym')
  slot(on + 1, 1, 'gym')
  slot(on + 2, 1, 'gym')
  // It is Bob's to answer for from here on, and nothing calls the reader back.
  expect([state().cases, state().pregnancies, state().couples.ann.doubt, Object.keys(state().couples)]).toEqual([{}, {}, undefined, ['ann']])
  expect(state().couples.ann.trial ?? state().couples.ann.verdict).toBeDefined()
})

it('takes the samples the two gave by themselves, and closes in writing what it had written about', () => {
  for (const mine of [true, false]) {
    const held = called(mine, ['unsure', 'agreed'], true)
    expect(state().cases.ann.test).toMatchObject({ given: held - 1, unsure: true })
    const kinds = new Set<string>()
    for (let date = held; date < held + 14; date++) {
      expect(sampleDue(date)).toBeUndefined()
      for (const { letter } of lettersOf(date)) kinds.add(letter.kind)
      slot(date, 1, 'gym')
    }
    expect([kinds.has('found'), kinds.has('result'), state().cases, Object.keys(state().pregnancies)]).toEqual([true, false, {}, mine ? ['ann'] : []])
  }
  // Cleared before any hearing was held, which is then off.
  both(false)
  relationships.set({ ...state(), couples: { ann: { ...state().couples.ann, told: true, what: 'hide', since: 55, out: 56, doubt: { named: true, agreed: true, test: 60 } } },
    cases: { ann: { until: 64, hearing: 75, answered: true, letters: [{ kind: 'warning', on: 58, reader: true }, { kind: 'notice', on: 66, reader: true }] } } })
  const kinds = new Set<string>()
  for (let date = 66; date < 76; date++) {
    slot(date, 1, 'gym')
    for (const { letter } of lettersOf(date + 1)) kinds.add(letter.kind)
    if (date > 69) expect(heldOn(75, true)).toEqual([])
  }
  expect([kinds.has('found'), state().couples.ann.doubt]).toEqual([true, undefined])
})

it('calls the reader back over one that is theirs only where they had flatly denied it', () => {
  const honest = tested(called(true, ['unsure', 'agreed']))
  expect([honest.kind, honest.text.includes('you are the father')]).toEqual(['found', true])
  for (let date = honest.date; date < honest.date + 4; date++) slot(date, 1, 'gym')
  expect([state().cases, Object.keys(state().pregnancies), state().decisions.ann.what]).toEqual([{}, ['ann'], 'register'])
  const liar = tested(called(true, ['denied', 'agreed']))
  expect([liar.kind, state().cases.ann.test!.hearing! > liar.date]).toEqual(['result', true])
  // Theirs by the time it is held, and still held.
  for (let date = liar.date; date < state().cases.ann.test!.hearing!; date++) slot(date, 1, 'gym')
  expect([Object.keys(state().pregnancies), heldOn(state().cases.ann.test!.hearing!, true)]).toEqual([['ann'], ['ann']])
})

it('leaves the reader out of it until somebody names them', () => {
  const seen = new Set<string>()
  for (let run = 0; run < 40; run++) {
    both(false)
    relationships.set({ ...state(), couples: { ann: { ...state().couples.ann, mark: `n${run}`, what: 'hide', since: 55, out: 56 } } })
    for (let date = 57; date < 80; date++) {
      slot(date, 1, 'gym')
      const { doubt, verdict } = state().couples.ann
      if (!state().cases.ann) continue
      // Only what she told the Dean has him write, and it asks for the test at once.
      expect([doubt?.named, verdict, state().cases.ann.letters[0].kind]).toEqual([true, undefined, 'test'])
      seen.add('named')
      break
    }
    if (state().couples.ann?.verdict) seen.add('kept')
  }
  expect(seen).toEqual(new Set(['named', 'kept']))
})

it('uses room stock only for the host and respects a guest’s empty bag on retry', () => {
  start(1)
  const empty = { classic: 0, premium: 0, oil: 0, lubricant: 0, blindfold: 0, vibrator: 0 }
  const one = { term: 0, day: 31, total: { ...empty, classic: 2 }, bag: empty }
  relationships.set({ ...state(), overrides: { bob: 'condoms', ann: 'flexible' }, stock: { ann: one, bob: one } })
  slot(31, 0)
  slot(31, 0)
  expect(state().stock.ann.total.classic).toBe(1)
  expect(state().stock.bob.total.classic).toBe(2)
  slot(31, 1)
  expect(state().stock.ann.total.classic).toBe(0)
})

it('keeps a private DNA result out of group context and ignores a group disclosure mark', () => {
  const prompts = [false, true].map(mine => {
    both(mine)
    applyCouple('ann', { couple: 'told', dna: true }, 75)
    const ann = state().couples.ann
    relationships.set({ ...state(), couples: { ann: { ...ann, doubt: { ...ann.doubt, test: 95 } } } })
    const groups = [['ann', 'bob'], ['ann', 'bob', 'cara']].map(ids =>
      cast.flatMap(npc => coupleLines(npc, 102, '', 'group', ids)))
    const before = { ...game(), date: 102, time: 0 as const, cast: ['ann', 'bob'], sceneLog: [], pendingLines: [], npcOverlay: null }
    slotSettled({ before, ledger: { acts: [], privateAffairsCouple: 'told' } as never, closingCast: cast }, spendPackage)
    expect(state().couples.ann.doubt?.test).toBe(95)
    expect(state().pregnancies.ann).toBeUndefined()
    return { groups, private: coupleLines(cast[0], 102, '', 'scene') }
  })
  expect(prompts[0].groups).toEqual(prompts[1].groups)
  expect(prompts[0].private).not.toEqual(prompts[1].private)
})

it('reuses one player profile across pregnancies and semesters, including a Dean request', () => {
  both(true)
  applyCouple('ann', { couple: 'told', dna: true }, 75)
  expect(testCosts()).toBe(200)
  stage.set({ item: null, dna: 'ann' })
  settleTest(95)
  settleTest(96)
  expect(state().couples.ann.doubt?.test).toBe(95)
  expect(testCosts()).toBe(100)
  settleFather('ann', 102, 'spring')
  settleFather('ann', 103, 'spring')
  expect(state().results).toHaveLength(1)
  expect(state().told.ann).not.toBe(state().results[0].date)
  const ex = carryModSlices({}, { [id]: JSON.parse(JSON.stringify(state())) }, { term: 0, back: 155, characters: {} })
  game().reset()
  game().loadSave({ ...JSON.parse(JSON.stringify(game().toGameSave())), ex } as never, record, {})
  expect(testCosts()).toBe(100)
  expect(state().results).toHaveLength(1)
  const date = called(true, ['unsure', 'agreed'])
  expect(testCosts()).toBe(200)
  giveSample('ann', date + 1)
  giveSample('ann', date + 2)
  expect(state().cases.ann.test?.given).toBe(date + 1)
  expect(testCosts()).toBe(100)
})

it('keeps independent testing private, skips busy mornings and respects an agreement', () => {
  both(true)
  const ann = { ...state().couples.ann, doubt: { mine: true as const, he: true as const } }
  relationships.set({ ...state(), couples: { ann } })
  expect(paternityFor('bob', 95, state())).toEqual([])
  independentTests(95, [])
  const due = state().couples.ann.doubt!.offer!
  expect(due).toBeGreaterThan(95)
  const saved = state()
  independentTests(due, ['bob'])
  expect(state().couples.ann.doubt?.test).toBeUndefined()
  applyCouple('ann', { dna: true }, due)
  independentTests(due, [])
  expect(state().couples.ann.doubt?.test).toBeUndefined()
  relationships.set(saved)
  independentTests(due, [])
  expect(state().couples.ann.doubt?.test).toBe(due)
  expect(state().dnaOnFile).toEqual({ bob: true })
  expect(testCosts()).toBe(200)
  expect(state().results).toEqual([])
  applyCouple('ann', { couple: 'told' }, due)
  expect(paternityFor('bob', due, state())).toHaveLength(1)
  settleFather('ann', due + 7, 'spring')
  expect(paternityFor('bob', due + 7, state())).toEqual([])
  expect(state().results[0]).toMatchObject({ mine: true, informed: true })
})

import { beforeEach, expect, it, vi } from 'vitest'
import { character, charInfo, playthroughRecord } from '@game/test/fixtures'
import { afterDmReply, afterReachOut, modReachOut, promptRequired, fileFeedPost, setHookRules, slotSettled, slotStatusLines } from '@game/src/renderer/mods/hooks'
import { useGameStore } from '@game/src/renderer/stores/gameStore'
import { spendPackage } from '@game/src/renderer/stores/inventoryActions'
import { carryModSlices } from '@game/packages/modkit/src/renderer/saveField'
import { charKeyOf } from '@shared/types'
import { reader } from '../src/conception'
import { applyDecisions, finish, readerField, readerLines } from '../src/decide'
import { expectingLines } from '../src/expecting'
import { id } from '../src/mod'
import { foundOut, relationships, type Knower, type State } from '../src/preferences'
import { allOver, askRumors, heardLines, howField, othersField, spreadRumors } from '../src/rumors'
import '../src/renderer'

const { filed } = vi.hoisted(() => ({ filed: [] as { who: string; type: string; desc: string }[] }))
vi.mock('@vx/modkit/renderer', async () => {
  const { registerHooks } = await import('@game/src/renderer/mods/hooks')
  const { saveField, recordField } = await import('@game/packages/modkit/src/renderer/saveField')
  const { sceneField } = await import('@game/packages/modkit/src/renderer/sceneField')
  const { formatNumericGameDate } = await import('@game/src/renderer/prompts/gameDate')
  const game = () => useGameStore.getState()
  const gameFacts = () => ({ playthroughId: game().playthroughId, readerPronouns: game().playerPronouns })
  return { scene: () => null, charCommitment: () => null, readerCommitment: () => null, readerSick: () => false, registerHooks, saveField, recordField, sceneField, formatNumericGameDate, gameFacts, useGameFacts: gameFacts,
    clock: () => ({ date: game().date, time: game().time, season: 'spring' }),
    addMemory: (_: string, who: string, { type, desc }: { type: string; desc: string }) => { filed.push({ who, type, desc }) },
    characterInfo: (key: string) => game().charInfo[key], character: (key: string) => game().characters[key],
    conversation: (key: string) => game().bunnyboard.conversations[key], currentRun: () => ({}), saveChanges: async () => ({ ok: true, data: null }),
    rosterIds: () => game().chars, botSays: () => true, bunnybotSays: () => true, useModOption: () => true }
})

const game = useGameStore.getState
const names = ['Ann', 'Bea', 'Cat', 'Dee', 'Eve', 'Fay', 'Gia', 'Hal', 'Ivy', 'Joy', 'Kim', 'Lee']
const cast = names.map(firstName => character({ charId: firstName.toLowerCase(), firstName }))
const [ann, bea, cat] = cast
const state = () => relationships.read()
const set = (next: Partial<State>) => relationships.set({ ...state(), ...next })
const pair = (a: string, b: string) => (a < b ? `${a}|${b}` : `${b}|${a}`)
/** Everybody is friends with the next three round the circle. */
const circle = Object.fromEntries(cast.flatMap((one, i) => [1, 2, 3].map(step => [pair(one.charId, cast[(i + step) % 12].charId), { affinity: 6 }])))
const knows = (more: Partial<Knower> = {}): Knower => ({ on: 0, said: 0, ...more })

function start(playerPronouns: 'he' | 'she', pairs: object = circle, run = 'rumors') {
  filed.length = 0
  game().reset()
  game().loadSave({ ...JSON.parse(JSON.stringify(game().toGameSave())), playthroughId: run, ex: {} }, playthroughRecord({ playerPronouns }), {})
  const info = () => { const i = charInfo({ nameKnown: true }); i.flags.hadSex = true; return i }
  useGameStore.setState({ chars: cast.map(c => c.charId), characters: Object.fromEntries(cast.map(c => [c.charId, c])),
    charInfo: Object.fromEntries(cast.map(c => [c.charId, info()])), npcRelationships: pairs as never })
}
/** The reader's own, by Ann's stand-in, known since day 20. */
const yours = (since = 0, pairs?: object, run?: string) => { start('she', pairs, run); set({ offset: 10, known: true, learned: 20, pregnancies: { [reader]: { since, paused: 0, by: 'ann' } } }) }
/** Ann's, by the reader, told of on day 25. */
const hers = (pairs?: object, run?: string) => { start('he', pairs, run); set({ pregnancies: { ann: { since: 0, paused: 0, by: reader, day: 14, mark: '0:0' } }, told: { ann: '2/13' }, toldAt: { ann: 25 } }) }
const evening = (date: number) => { useGameStore.setState({ date, time: 1 }); spreadRumors({ before: game() }) }
const end = (date: number, ledger: object | null = { acts: [] }, closingCast: typeof cast = []) => {
  useGameStore.setState({ date, time: 1 })
  const ctx = { before: { ...game(), sceneLog: [], pendingLines: [] }, ledger: ledger as never, closingCast }
  const report = slotStatusLines({ nextSlot: 1, ...ctx }).map(line => line.text)
  slotSettled(ctx, spendPackage)
  return report
}
const request = { user: '', schema: { schema: { properties: {}, required: [] } } } as never
const required = (npcs: typeof cast, text: string) => askRumors(request, npcs, text).schema.schema.required

beforeEach(() => setHookRules({ isOn: name => name === id, order: () => 0 }))

it('makes hiding a gamble that hangs on who was told', () => {
  const caught = (who: Record<string, Partial<Knower>>, since: number, until: number, dislike = false) => {
    let out = 0
    const runs = 120
    for (let i = 0; i < runs; i++) {
      yours(since, circle, `run${i}`)
      if (dislike) game().charInfo.bea.memories.push(...Array.from({ length: 6 }, () => ({ date: 1, type: 'hated' as const, desc: 'x' })))
      set({ rumors: { [reader]: { who: Object.fromEntries(Object.entries(who).map(([one, more]) => [one, knows({ on: 20, from: reader, seen: true, ...more })])) } } })
      for (let date = 21; date < until; date++) evening(date)
      if (state().rumors[reader].out !== undefined) out++
    }
    return out / runs
  }
  const nobody = caught({}, 0, 123)
  const trusted = caught({ bea: { quiet: true } }, 0, 123)
  const three = caught({ bea: {}, eve: {}, ivy: { quiet: true } }, 0, 123)
  const angry = caught({ bea: {} }, 0, 123, true)
  expect(nobody).toBeGreaterThan(0.12)
  expect(nobody).toBeLessThan(0.5)
  expect(trusted).toBeGreaterThanOrEqual(nobody - 0.05)
  expect(three).toBeGreaterThan(trusted + 0.15)
  expect(angry).toBeGreaterThan(trusted + 0.15)
  // Too late in the semester to show.
  expect(caught({}, 60, 123)).toBeLessThan(0.1)
}, 60000)

it('repeats the same talk on a reload, and stays quiet before anybody knows', () => {
  const talk = () => { yours(); set({ rumors: { [reader]: { who: { bea: knows() } } } }); for (let date = 1; date < 90; date++) evening(date); return state().rumors }
  expect(talk()).toEqual(talk())
  yours()
  set({ known: undefined })
  for (let date = 1; date < 100; date++) evening(date)
  expect(state().rumors).toEqual({})
})

it('keeps the father a second secret', () => {
  let without = 0, withFather = 0
  for (let i = 0; i < 60; i++) {
    yours(0, circle, `f${i}`)
    set({ rumors: { [reader]: { who: { bea: knows({ on: 20, father: true }) } } } })
    for (let date = 21; date < 55; date++) evening(date)
    for (const [who, k] of Object.entries(state().rumors[reader].who)) if (who !== 'bea' && who !== 'ann') k.father ? withFather++ : without++
  }
  expect(without).toBeGreaterThan(0)
  expect(withFather).toBeGreaterThan(0)
  yours()
  set({ rumors: { [reader]: { who: { bea: knows({ from: 'cat' }) } } } })
  expect(readerLines(bea, 5, 'Hi.', 'scene')[0]).toContain('not heard who the father is')
  expect(readerLines(cat, 5, 'I am pregnant.', 'scene')[0]).toContain('does not know')
})

it('hurts the father and a lover who hear it from somebody else, once, and has them text', () => {
  yours(0, {})
  game().charInfo.cat.flags.isLover = true
  set({ rumors: { [reader]: { who: { ann: knows({ from: 'bea', father: true }), cat: knows({ from: 'bea', father: true }), dee: knows({ from: 'bea' }) } } } })
  evening(30)
  evening(31)
  expect(filed.map(({ who, type }) => [who, type])).toEqual([['ann', 'disliked'], ['cat', 'hated']])
  const ask = { date: 32, time: 0 as const, ledger: null, canText: (who: string) => who === 'cat' }
  expect(modReachOut(ask)[0]?.about).toContain('pregnant')
  const [field] = promptRequired('slot-reach-outs')
  afterReachOut({ charId: 'cat', character: cat, reply: { [field]: true } })
  expect(state().rumors[reader].who.cat.seen).toBe(true)
  expect(modReachOut({ ...ask, date: 40 })[0]).toBeUndefined()
  // Somebody the reader told is not hurt that way.
  yours(0, {})
  set({ confided: { ann: '2/1' } })
  evening(30)
  expect(filed).toEqual([])
})

it('counts a text for the pregnancy it was about, whatever else she has heard by then', () => {
  const hurt = { on: 1, said: 0, hurt: true as const }
  set({ rumors: { ann: { who: { cat: hurt } } }, told: { ann: '2/13' }, pregnancies: { ann: { since: 0, paused: 0, by: reader } } })
  expect(modReachOut({ date: 10, time: 0, ledger: null, canText: who => who === 'cat' })[0]?.charId).toBe('cat')
  const [field] = promptRequired('slot-reach-outs')
  set({ rumors: { bea: { who: { cat: hurt } }, ann: { who: { cat: hurt } } }, told: { ann: '2/13', bea: '2/13' }, pregnancies: { ...state().pregnancies, bea: { since: 0, paused: 0, by: reader } } })
  afterReachOut({ charId: 'cat', character: cat, reply: { [field]: true } })
  expect([state().rumors.ann.who.cat.seen, state().rumors.bea.who.cat.seen]).toEqual([true, undefined])
})

it('gives nothing of hers away before she has told the reader', () => {
  hers({})
  game().charInfo.cat.flags.isLover = true
  set({ told: {}, toldAt: {}, rumors: { ann: { friend: true, who: { bea: knows({ on: 30, from: 'ann', father: true }), cat: knows({ on: 30, from: 'bea', father: true }) } } } })
  evening(31)
  expect(filed).toEqual([])
  expect(heardLines(bea, ['bea'], 32, 'Hi.', 'scene')[0]).not.toMatch(/pregnan|father/)
  expect(modReachOut({ date: 32, time: 0, ledger: null, canText: who => who === 'cat' })[0]).toBeUndefined()
  set({ told: { ann: '3/1' } })
  evening(33)
  expect(filed).toEqual([{ who: 'cat', type: 'hated', desc: 'Cat heard from Bea that the reader got Ann pregnant' }])
  expect(expectingLines(ann, game().charInfo.ann, 33, 'Hi.', 'scene')[0]).toContain('told only Bea')
  expect(expectingLines(ann, game().charInfo.ann, 33, 'Hi.', 'group', ['ann', 'bea'])[0]).toContain('So does Bea')
})

it('files whom the reader tells, of whose, and what they promised', () => {
  hers()
  // Few words are enough, but not what lovers call each other.
  expect(["ann's baby. and mine", 'anns baby is mine', 'We went to her check-up', 'Hey baby, miss you'].map(text => (required([bea], text) as string[]).includes(othersField))).toEqual([true, true, true, false])
  hers({})
  const about = charKeyOf(ann.firstName, ann.lastName)
  expect(required([bea], 'Dinner?')).toEqual([])
  expect(required([ann], 'She is pregnant.')).toEqual([])
  expect(required([bea], 'Ann is pregnant.')).toEqual([othersField, howField])
  const report = end(30, { acts: [], [othersField]: [{ who: charKeyOf(bea.firstName, bea.lastName), about }], [howField]: ['father', 'secret'] }, [bea])
  expect(report).toContain('You told Bea that Ann is pregnant.')
  expect(state().rumors.ann.who.bea).toMatchObject({ from: reader, father: true, quiet: true, seen: true })
  yours(0, {})
  useGameStore.setState({ date: 30, time: 0 })
  afterDmReply({ charId: 'bea', character: bea, reply: { messages: ['...'], [readerField]: true, [howField]: ['father'] } as never })
  expect(state().rumors[reader].who.bea).toMatchObject({ from: reader, father: true })
  expect(state().confided).toHaveProperty('bea')
  // Two at once, and the father of both named only in a later text.
  hers({})
  set({ pregnancies: { ...state().pregnancies, cat: { since: 0, paused: 0, by: reader } }, told: { ann: '3/1', cat: '3/1' }, toldAt: { ann: 0, cat: 0 }, rumors: { ann: { who: { bea: knows({ on: 30, from: reader, seen: true }) } }, cat: { who: { bea: knows({ on: 30, from: reader, seen: true }) } } } })
  const says = (how: string[]) => { afterDmReply({ charId: 'bea', character: bea, reply: { messages: ['...'], [howField]: how } as never }); return ['ann', 'cat'].map(one => state().rumors[one].who.bea.father) }
  const word = (npc: typeof ann) => `father_${charKeyOf(npc.firstName, npc.lastName)}`
  expect(says([])).toEqual([undefined, undefined])
  expect(says([word(ann), word(cat)])).toEqual([true, true])
})

it('says once that everybody knows, stops at an ending, and starts afresh with the next', () => {
  yours(0, {})
  const who = Object.fromEntries(names.slice(1, 1 + allOver).map(name => [name.toLowerCase(), knows()]))
  set({ rumors: { [reader]: { who } } })
  evening(20)
  expect(state().rumors[reader].out).toBe(20)
  const said = [end(21), end(22)].map(report => report.filter(line => line.includes('Conversations stop')).length)
  expect(said).toEqual([1, 0])
  finish(reader, '2/20', 30)
  expect(state().rumors[reader].over).toBe(true)
  const before = state().rumors
  evening(31)
  expect(state().rumors).toEqual(before)
  expect(foundOut(state()).rumors).toEqual({})
})

it('moves with a new semester, and is dropped with what the break ends', () => {
  for (const since of [60, 90]) {
    yours(since, {})
    set({ rumors: { [reader]: { out: 110, who: { bea: knows({ on: 100 }) } } } })
    const ex = carryModSlices({}, { [id]: state() }, { term: 0, back: 155, characters: {} })
    const save = JSON.parse(JSON.stringify(game().toGameSave()))
    game().loadSave({ ...save, playthroughId: 'rumors', ex }, playthroughRecord({ playerPronouns: 'she' }), {})
    if (since === 60) expect(state().rumors).toEqual({})
    else expect(state().rumors[reader]).toMatchObject({ out: -45, who: { bea: { on: -55 } } })
  }
})

it('keeps an ending of hers from showing until she tells of it', () => {
  hers({})
  const talked = 'Is Ann pregnant?'
  set({ rumors: { ann: { friend: true, who: { bea: knows({ on: 30, from: 'ann' }) } } } })
  finish('ann', '2/20', 32)
  expect(heardLines(bea, ['bea'], 33, talked, 'scene')[0]).toContain('is pregnant')
  applyDecisions('ann', { news: true }, '2/21', 33)
  expect(heardLines(bea, ['bea'], 33, talked, 'scene')[0]).toContain('was pregnant')
  hers({})
  set({ told: {}, toldAt: {}, rumors: { ann: { friend: true, who: { bea: knows({ on: 30, from: 'ann' }) } } } })
  finish('ann', '2/20', 32)
  expect(heardLines(bea, ['bea'], 33, talked, 'scene')[0]).not.toMatch(/pregnan/)
  expect(heardLines(bea, ['bea'], 33, talked, 'group')).toEqual([])
})

it('takes the reader telling somebody who had already heard as told', () => {
  hers({})
  game().charInfo.cat.flags.isLover = true
  set({ rumors: { ann: { friend: true, who: { cat: knows({ on: 29, from: 'bea', father: true }) } } } })
  const key = charKeyOf(cat.firstName, cat.lastName)
  const ledger = { acts: [], [othersField]: [{ who: key, about: charKeyOf(ann.firstName, ann.lastName) }], [howField]: ['father'] }
  set({ rumors: { ann: { ...state().rumors.ann, who: { cat: knows({ on: 29, from: 'bea', father: true, hurt: true }) } } } })
  expect(modReachOut({ date: 31, time: 0, ledger: ledger as never, canText: () => true })[0]).toBeUndefined()
  set({ rumors: { ann: { ...state().rumors.ann, who: { cat: knows({ on: 29, from: 'bea', father: true }) } } } })
  expect(end(30, ledger, [cat])).toContain('You told Cat that Ann is pregnant.')
  expect(state().rumors.ann.who.cat.seen).toBe(true)
  expect(filed).toEqual([])
})

it('keeps a hidden pregnancy off the feed, and takes an announcement for the news it is', async () => {
  const post = async (text: string, reply: object = {}) => {
    const filing = { charId: 'ann', post: { id: 'p', text, date: 31, time: 0, likes: 0 }, reply: { char: 'ann', text, photoScenePost: true, ...reply }, held: false, featured: false }
    await fileFeedPost(filing as never, { nudge: () => {} })
    return filing.held
  }
  const scene = (text: string) => {
    useGameStore.setState({ date: 30, time: 1 })
    slotSettled({ before: { ...game(), cast: ['ann'], sceneLog: [{ speaker: '', text }], pendingLines: [] }, ledger: { acts: [] } as never, closingCast: [ann] }, spendPackage)
  }
  hers()
  scene('You talk about the baby on the tram.')
  expect(await post('What a trip.')).toBe(true)
  // An ordinary one goes by its words.
  expect([await post('Still hearing that little heartbeat on the ultrasound.', { photoScenePost: false }), await post('Thorns again.', { photoScenePost: false })]).toEqual([true, false])
  // Nothing is lost of an evening about something else.
  scene('You share a pizza.')
  expect(await post('What a trip.')).toBe(false)
  set({ decisions: { ann: { what: 'register', along: 25, known: true } } })
  scene('You talk about the baby on the tram.')
  expect([await post('What a trip.'), state().rumors.ann?.aired]).toEqual([false, undefined])
  // Under a post of the scene talk of names is enough, under any other it is nothing.
  await post('Still arguing over names.', { photoScenePost: false })
  expect(state().rumors.ann?.aired).toBeUndefined()
  await post('Still arguing over names.')
  expect(state().rumors.ann?.aired).toBe(true)
  set({ rumors: {} })
  expect(await post('One more cabin boy aboard.', { comments: [{ from: charKeyOf(bea.firstName, bea.lastName), text: 'A boy! Congratulations!' }] })).toBe(false)
  expect(state().rumors.ann).toMatchObject({ out: 30, aired: true, who: { bea: { father: true, seen: true } } })
})

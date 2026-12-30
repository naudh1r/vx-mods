import { beforeEach, expect, it, vi } from 'vitest'
import { character, charInfo, playthroughRecord } from '@game/test/fixtures'
import { gameOverWords, modRequest, sceneCut, sceneReplyLanded, sceneStaging, setHookRules, settleSceneStats, slotExpels, slotSettled, slotStatusLines } from '@game/src/renderer/mods/hooks'
import { useGameStore } from '@game/src/renderer/stores/gameStore'
import { spendPackage } from '@game/src/renderer/stores/inventoryActions'
import { charKeyOf } from '@shared/types'
import { reader } from '../src/conception'
import { companions, dueNow, fateOf, heldOn } from '../src/hearing'
import { id } from '../src/mod'
import { lettersOf } from '../src/letters'
import { READER_SPEAKER } from '@vx/modkit/shared'
import { giveSample, mayOwnUp, ownUp, refuseSample, sampleDue } from '../src/proof'
import { relationships, type State } from '../src/preferences'
import { sexOf } from '../src/sex'
import { stage, type Mark } from '../src/stage'
import '../src/renderer'

const free = vi.hoisted(() => ({ who: [] as string[] }))
vi.mock('@vx/modkit/renderer', async () => {
  const { registerHooks } = await import('@game/src/renderer/mods/hooks')
  const { saveField, recordField } = await import('@game/packages/modkit/src/renderer/saveField')
  const { sceneField } = await import('@game/packages/modkit/src/renderer/sceneField')
  const { leaveCampus } = await import('@game/src/renderer/mods/records')
  const { formatNumericGameDate, formatShortGameDate } = await import('@game/src/renderer/prompts/gameDate')
  const game = () => useGameStore.getState()
  const gameFacts = () => ({ playthroughId: game().playthroughId, readerPronouns: game().playerPronouns })
  return { charCommitment: () => null, readerCommitment: () => null, readerSick: () => false, registerHooks, leaveCampus, saveField, recordField, sceneField, formatNumericGameDate, formatShortGameDate, gameFacts, useGameFacts: gameFacts, openPanel: () => true,
    clock: () => ({ date: game().date, time: game().time, season: 'spring' }), addMemory: () => undefined, scene: () => null, freeForInvitation: (one: string) => free.who.includes(one),
    characterInfo: (key: string) => game().charInfo[key], character: (key: string) => game().characters[key],
    conversation: (key: string) => game().bunnyboard.conversations[key], currentRun: () => ({}), saveChanges: async () => ({ ok: true, data: null }),
    rosterIds: () => game().chars, botSays: () => true, bunnybotSays: () => true, useModOption: () => true }
})

const game = useGameStore.getState
const day = 70
const state = () => relationships.read()
const names = ['Ann', 'Bea', 'Cat']
/** A hearing called for `day`: over the reader's own pregnancy, or over Ann's. */
function start(own: boolean, called = true, more: Partial<State> = {}) {
  game().reset()
  game().loadSave({ ...JSON.parse(JSON.stringify(game().toGameSave())), playthroughId: 'hearing', ex: {} }, playthroughRecord({ playerPronouns: own ? 'she' : 'he' }), {})
  const cast = names.map(firstName => character({ charId: firstName.toLowerCase(), firstName }))
  const info = (lover: boolean) => { const i = charInfo({ nameKnown: true }); i.flags.gaveContactInfo = true; i.flags.isLover = lover; return i }
  useGameStore.setState({ date: day, time: 0, chars: cast.map(c => c.charId), characters: Object.fromEntries(cast.map(c => [c.charId, c])),
    charInfo: { ann: info(true), bea: info(true), cat: info(false) } })
  const carrier = own ? reader : 'ann'
  relationships.set({ ...state(), pregnancies: { [carrier]: { since: 0, paused: 0, by: own ? 'bea' : reader } },
    ...(own ? { known: true as const, learned: 20, confided: { bea: '2/13' } } : { told: { ann: '2/13' }, rumors: { ann: { who: { bea: { on: 60, said: 0 }, cat: { on: 60, said: 0 } } } } }),
    cases: { [carrier]: { until: 63, hearing: day, letters: [{ kind: 'warning', on: 56, ...(called ? { reader: true as const } : {}) }, { kind: 'notice', on: 65, ...(called ? { reader: true as const } : {}) }] } }, ...more })
  return carrier
}
const ctx = () => ({ before: { ...game(), sceneLog: [], pendingLines: [] }, ledger: {} as never, closingCast: [] })
const sit = (carrier: string, by?: string) => stage.set({ item: null, hearing: { carriers: [carrier], ...(by ? { with: by } : {}), notes: [] } })
let at = 0
const say = (answers: [string, Mark][] | undefined, spot = 'continue', last = false) => sceneReplyLanded({ at: at += 5, modReply: {}, spot: { spot, cast: [] } as never,
  reply: { deanMood: 'angry', ...(last ? { hearingLastWord: true } : {}), ...(answers ? { hearingAnswers: answers.map(([question, answer]) => ({ question, answer })) } : {}) } })
const out = () => slotExpels({ ...ctx(), caught: false })
const honest: [string, Mark][] = [['knew', 'honest'], ['why', 'honest'], ['hush', 'honest']]

beforeEach(() => { at = 0; free.who = []; setHookRules({ isOn: name => name === id, order: () => 0 }) })

it('decides by the last word on each question, and forgives one for whoever came along', () => {
  const carrier = start(true)
  const verdict = (by: string | undefined, ...replies: ([string, Mark][] | undefined)[]) => { sit(carrier, by); say([], 'opening'); replies.forEach(one => { say(one) }); return out() }
  expect(verdict(undefined, honest)).toBe(false)
  expect(verdict(undefined, [['knew', 'lie']], [['why', 'honest'], ['hush', 'honest']])).toBe(false)
  expect(verdict(undefined, [['knew', 'lie']], [['why', 'dodged'], ['hush', 'honest']])).toBe(true)
  expect(verdict('bea', [['knew', 'lie']], [['why', 'dodged'], ['hush', 'honest']])).toBe(false)
  expect(verdict(undefined, [['knew', 'lie'], ['why', 'lie']], [['knew', 'honest'], ['hush', 'honest']])).toBe(false)
  // Ended before anything was said, and a model that never marks anything.
  expect(verdict(undefined)).toBe(true)
  expect(verdict(undefined, undefined, undefined)).toBe(false)
  relationships.set({ ...state(), sat: {} })
  expect(verdict(undefined, [['knew', 'lie']], [['why', 'honest'], ['hush', 'honest']])).toBe(true)
})

it('takes back what a rewound reply made of an answer', () => {
  sit(start(true))
  say(honest)
  say([['knew', 'lie'], ['why', 'lie']])
  expect(out()).toBe(true)
  sceneCut({ length: 10 })
  expect(stage.read().hearing!.notes).toHaveLength(1)
  expect(out()).toBe(false)
})

it('expels whoever spends the morning elsewhere, and has no word on any other slot', () => {
  start(true)
  expect(dueNow()).toEqual([reader])
  expect(out()).toBe(true)
  expect(slotStatusLines({ nextSlot: 1, ...ctx() }).map(({ text }) => text)[0]).toContain('didn’t go')
  // A held night reports from this very morning, which is still ahead.
  expect(slotStatusLines({ nextSlot: 2 * day, ...ctx() })).toEqual([])
  useGameStore.setState({ time: 1 })
  expect([dueNow(), out()]).toEqual([[], false])
  useGameStore.setState({ time: 0, date: day - 1 })
  expect(out()).toBe(false)
  expect(slotExpels({ ...ctx(), caught: true })).toBe(true)
})

it('registers a pregnancy that is let go on, and never calls the same hearing twice', () => {
  const carrier = start(false)
  sit(carrier)
  say(honest)
  slotSettled(ctx(), spendPackage)
  expect(state()).toMatchObject({ cases: {}, record: { ann: true }, sat: { on: day }, decisions: { ann: { what: 'register', known: true } } })
  // A hearing of hers alone goes one way or the other, and is never called again.
  const verdicts = new Set<unknown>()
  for (let date = day; date < day + 21; date++) {
    start(false, false)
    relationships.set({ ...state(), cases: { ann: { ...state().cases.ann, hearing: date } } })
    useGameStore.setState({ date })
    expect(out()).toBe(false)
    const [line] = slotStatusLines({ nextSlot: 1, ...ctx() })
    slotSettled(ctx(), spendPackage)
    verdicts.add(state().cases.ann?.verdict)
    expect(line.text.includes('leave VU')).toBe(state().cases.ann?.verdict === 'out')
    useGameStore.setState({ time: 1 })
    slotSettled(ctx(), spendPackage)
    expect([heldOn(date, false), state().sat]).toEqual([[], undefined])
  }
  expect(verdicts).toEqual(new Set([undefined, 'out']))
})

it('offers whoever knows and likes the reader, a lover even out of class', () => {
  start(false)
  const slot = (day % 7) * 2
  const list = () => companions(day, ['ann']).map(({ npc, free: can }) => [npc.charId, can])
  useGameStore.setState(s => ({ charInfo: { ...s.charInfo, bea: { ...s.charInfo.bea, schedule: { [slot]: 'MATH1' } } } }))
  expect(list()).toEqual([['bea', true]])
  useGameStore.setState(s => ({ charInfo: { ...s.charInfo, bea: { ...s.charInfo.bea, schedule: {} } } }))
  expect(list()).toEqual([['bea', false]])
  free.who = ['bea']
  expect(list()).toEqual([['bea', true]])
})

it('tells whoever comes along of no father they have not heard of', () => {
  start(true)
  const { characters, charInfo: info } = game()
  const told = (by: string) => { sit(reader, by); return modRequest('scene', { cast: [characters[by]], state: { date: day, charInfo: info } as never, query: '' }, { system: '', user: 'YOUR TURN', schema: { name: 'scene', schema: {
    required: ['lines'], properties: { lines: { type: 'array', items: { required: [], properties: { speaker: { enum: [''] } } } } } } } } as never).user }
  relationships.set({ ...state(), confided: { bea: '2/13', cat: '2/13' } })
  expect(told('cat')).toContain('never told who the father is')
  expect(told('bea')).not.toContain('never told who the father is')
  relationships.set({ ...state(), rumors: { [reader]: { who: { cat: { on: 60, said: 0, father: true } } } } })
  expect(told('cat')).not.toContain('never told who the father is')
})

it('asks for marks only while he still listens, and lets the scene end only once he has decided', () => {
  const carrier = start(false)
  const { characters, charInfo: info } = game()
  const cast = [characters.ann]
  const ask = (fields: string[]) => modRequest('scene', { cast, state: { date: day, charInfo: info } as never, query: '' }, { system: '', user: 'CAST\nYOUR TURN\nWrite.', schema: { name: 'scene', schema: {
    required: ['lines', ...fields.filter(one => one === 'summary')],
    properties: { lines: { type: 'array', items: { required: ['speaker', 'actions', 'bg', 'text'], properties: { speaker: { enum: ['', charKeyOf('Ann', characters.ann.lastName)] }, actions: {}, bg: { enum: ['', 'quad'] }, text: {} } } },
      ...Object.fromEntries(fields.map(one => [one, {}])) } } } } as never) as unknown as { user: string; schema: { schema: { properties: Record<string, any>; required: string[] } } }
  const has = (fields: string[]) => Object.keys(ask(fields).schema.schema.properties).filter(one => one !== 'lines' && one !== 'deanMood')
  expect([has(['end_scene']), sceneStaging()]).toEqual([['end_scene'], null])
  sit(carrier)
  expect(has(['end_scene'])).toEqual([])
  expect(has(['summary', 'end_scene'])).toEqual(['summary', 'hearingAnswers', 'hearingLastWord', 'hearingDenial', 'hearingHerSide', 'hearingHers', 'hearingBlame'])
  const line = ask(['summary', 'end_scene']).schema.schema.properties.lines.items
  expect(line.properties.speaker.enum).toContain(sceneStaging()!.voices![0].name)
  expect(line.required).toEqual(['speaker', 'bg', 'text'])
  say(honest)
  expect(has(['summary', 'end_scene'])).toEqual(['summary', 'end_scene'])
  // Asked for a last word, there is no second round of it.
  sit(carrier)
  say([['knew', 'honest'], ['why', 'honest']], 'continue', true)
  expect(has(['summary', 'end_scene'])).toEqual(['summary', 'end_scene'])
  expect(out()).toBe(false)
  sit(carrier)
  for (let i = 0; i < 8; i++) say([])
  expect(has(['summary', 'end_scene'])).toEqual(['summary', 'end_scene'])
  expect(ask(['summary']).user).toContain('expelled')
})

it('judges whoever was called in apart, once the reader goes, and ends on what came of it', () => {
  const own = { lines: ['You receive an email.'], title: 'Game over', message: ['Expelled.'] }
  const words = (opening: Record<string, unknown> | null = null) => gameOverWords(own, { reason: 'expulsion', opening })
  const bad: [string, Mark][] = [['knew', 'lie'], ['why', 'dodged'], ['hush', 'honest']]
  const reply = (extra: object) => sceneReplyLanded({ at: at += 5, modReply: {}, spot: { spot: 'continue', cast: [] } as never,
    reply: { deanMood: 'stern', hearingAnswers: bad.map(([question, answer]) => ({ question, answer })), ...extra } })
  const end = (...extras: object[]) => {
    sit(start(false))
    extras.forEach(reply)
    const [{ text }] = slotStatusLines({ nextSlot: 2 * day + 1, ...ctx() })
    slotSettled(ctx(), spendPackage)
    return [state().fate?.kind, text.includes('can stay')]
  }
  expect(words()).toEqual(own)
  expect(end({})).toEqual(['behind', true])
  expect(end({ hearingHers: 'evasive' }, { hearingHers: 'open' })).toEqual(['behind', true])
  expect(end({ hearingHers: 'evasive', hearingBlame: 'self' })).toEqual(['behind', true])
  expect(end({ hearingBlame: 'her' }, { hearingBlame: 'none', hearingHers: 'open' })).toEqual(['apart', false])
  expect(end({ hearingHers: 'evasive' })).toEqual(['together', false])
  expect(state().fate?.baby).toBe(sexOf('ann'))
  const { lines, title, message } = words()
  expect([title === own.title, lines.length > 4, message[0].includes('Ann')]).toEqual([false, true, true])
  // Its own words where the last call wrote enough of them.
  const farewell = ['One.', 'Two.', ' ', 'Three.', 'Four.', 7]
  expect(words({ privateAffairsFarewell: farewell }).lines.slice(0, 4)).toEqual(['One.', 'Two.', 'Three.', 'Four.'])
  expect(words({ privateAffairsFarewell: ['One.'] }).lines).toEqual(lines)
  relationships.set({ ...state(), fate: { kind: 'missed', who: ['ann'], gone: true } })
  expect(words().message[0]).toContain('Ann went in alone, and was expelled too.')
  // Nobody is expelled where the reader is let stay, and nothing is kept of it.
  sit(start(false))
  say(honest)
  slotSettled(ctx(), spendPackage)
  expect([state().fate, words()]).toEqual([undefined, own])
})

it('lets the father go with her only where he came along and loves her', () => {
  start(true)
  const hearing = (by?: string) => ({ carriers: [reader], notes: [], ...(by ? { with: by } : {}) })
  expect([fateOf(hearing('bea'), [], day), fateOf(hearing('ann'), [], day), fateOf(hearing(), [], day), fateOf(undefined, [reader], day), fateOf(undefined, [], day)].map(one => one?.kind))
    .toEqual(['father', 'alone', 'alone', 'missed', undefined])
})

it('leaves whoever came along nothing to find out afterwards', () => {
  sit(start(false), 'bea')
  say(honest)
  slotSettled(ctx(), spendPackage)
  stage.set({ item: null })
  expect([state().rumors.ann.who.bea, state().rumors.ann.who.cat.seen]).toEqual([expect.objectContaining({ father: true, seen: true }), undefined])
  useGameStore.setState({ time: 1 })
  slotSettled(ctx(), spendPackage)
  expect(state().rumors.ann.who.bea.hurt).toBeUndefined()
})

it('puts the decision off for a DNA test both agree to, and calls the reader back over it', () => {
  const deny = (hearingDenial: string, more: object = {}, answers = honest) => sceneReplyLanded({ at: at += 5, modReply: {}, spot: { spot: 'continue', cast: [] } as never,
    reply: { deanMood: 'stern', hearingDenial, hearingAnswers: answers.map(([question, answer]) => ({ question, answer })), ...more } })
  const verdict = (denial: string, by?: string) => { sit(start(false), by); deny(denial); return out() }
  expect([verdict('denied'), verdict('refused'), verdict('refused', 'bea'), verdict('hers'), verdict('owned'), verdict('agreed')]).toEqual([false, true, false, false, false, false])
  const heart = (denial: string, more: object, answers = honest) => { sit(start(false)); deny(denial, more, answers)
    return settleSceneStats({ deltas: { brain: 0, body: 0, heart: 0 }, lines: [] }, { ledger: undefined, ctx: { solo: false } as never }).deltas.heart }
  expect([heart('denied', { hearingHerSide: 'backs' }), heart('agreed', { hearingHerSide: 'against' }), heart('refused', { hearingBlame: 'her' }, [['knew', 'lie']]), heart('owned', { hearingHerSide: 'against', hearingBlame: 'self' })]).toEqual([0, -2, -3, 1])
  // Agreed to, nothing is held against anybody yet, and she is registered.
  const agreed = () => {
    sit(start(false))
    deny('denied', {}, [])
    deny('agreed', { hearingHers: 'evasive' }, [['knew', 'lie'], ['why', 'lie']])
    expect(out()).toBe(false)
    slotSettled(ctx(), spendPackage)
    stage.set({ item: null })
  }
  const go = (date: number, time: 0 | 1) => { useGameStore.setState({ date, time }) }
  const evenings = (from: number, to: number) => { for (let date = from; date <= to; date++) { go(date, 1); slotSettled(ctx(), spendPackage) } }
  const own = () => state().cases.ann
  agreed()
  // The Dean's day is a Monday, so the three mornings are the days after it.
  expect([state().decisions.ann.what, own().test]).toEqual(['register', { on: day, by: day + 3 }])
  go(day + 1, 0)
  expect([sampleDue(day), sampleDue(day + 1), sampleDue(day + 3), sampleDue(day + 4)]).toEqual([undefined, 'ann', 'ann', undefined])
  // A sample counts once the scene of giving it is over, and any other morning gives none.
  for (const text of ['I go for a run.', 'I go to Student Health to give my sample for the DNA test.']) {
    expect(own().test!.given).toBeUndefined()
    slotSettled({ ...ctx(), before: { ...ctx().before, sceneLog: [{ speaker: READER_SPEAKER, text }] } }, spendPackage)
  }
  expect(own().test!.given).toBe(day + 1)
  evenings(day + 1, day + 8)
  expect([own().test!.hearing, lettersOf(day + 9).at(-1)!.letter]).toEqual([day + 9, { kind: 'result', on: day + 8, reader: true }])
  const saved = JSON.parse(JSON.stringify(game().toGameSave()))
  game().loadSave(saved, playthroughRecord({ playerPronouns: 'he' }), game().characters)
  expect(own().test!.given).toBe(day + 1)
  go(day + 9, 0)
  expect([dueNow(), out()]).toEqual([['ann'], true])
  // One bad answer is enough by now, and she has nothing left to lose.
  sit('ann')
  say([['knew', 'lie'], ['why', 'honest'], ['hush', 'honest']])
  expect([out(), fateOf(stage.read().hearing, [], day + 9)?.kind]).toEqual([true, 'behind'])
  sit('ann')
  say(honest)
  slotSettled(ctx(), spendPackage)
  expect(state()).toMatchObject({ cases: {}, decisions: { ann: { what: 'register', along: day } } })
  // Nobody showing up for it, by choice or not, is called back all the same.
  for (const refuses of [true, false]) {
    agreed()
    go(day + 1, 0)
    if (refuses) refuseSample('ann')
    evenings(day + 1, day + 4)
    expect(own().test).toMatchObject({ refused: true, hearing: refuses ? day + 3 : day + 8 })
  }
  // Owning up in time calls it off.
  agreed()
  go(day + 1, 0)
  giveSample('ann', day + 1)
  evenings(day + 1, day + 3)
  expect([mayOwnUp(own(), day + 7), mayOwnUp(own(), day + 8)]).toEqual([true, false])
  ownUp('ann', day + 4)
  // The slot it was sent in pays for it, once.
  const paid = () => settleSceneStats({ deltas: { brain: 0, body: 0, heart: 0 }, lines: [] }, { ledger: undefined, ctx: { solo: false } as never }).deltas.heart
  expect(paid()).toBe(1)
  // His answer comes on the next day the office is open, and is all there is left to read.
  evenings(day + 4, day + 6)
  expect(paid()).toBe(0)
  expect([lettersOf(day + 6), lettersOf(day + 7).map(({ letter }) => letter.kind)]).toEqual([[], ['thanks']])
  evenings(day + 7, day + 10)
  expect(state().cases).toEqual({})
})

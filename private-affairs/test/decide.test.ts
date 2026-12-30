import { beforeEach, expect, it, vi } from 'vitest'
import { character, charInfo, playthroughRecord } from '@game/test/fixtures'
import { afterDmReply, afterReachOut, modReachOut, promptRequired, relaxRows, setHookRules, settleSceneStats, slotSettled, slotStatusLines } from '@game/src/renderer/mods/hooks'
import { useGameStore } from '@game/src/renderer/stores/gameStore'
import { spendPackage } from '@game/src/renderer/stores/inventoryActions'
import { carryModSlices } from '@game/packages/modkit/src/renderer/saveField'
import { askDecisions, askGroup, goesField, newsField, wentField, checkupDue, decideField, hasNews, mayEnd, mayRegister, openTo, overField, readerField, readerLines, settleDecisions } from '../src/decide'
import { charKeyOf } from '@shared/types'
import { reader } from '../src/conception'
import { expecting, expectingLines } from '../src/expecting'
import { id } from '../src/mod'
import { relationships, type State } from '../src/preferences'
import '../src/renderer'

const { bot } = vi.hoisted(() => ({ bot: [] as string[] }))
vi.mock('@vx/modkit/renderer', async () => {
  const { registerHooks } = await import('@game/src/renderer/mods/hooks')
  const { saveField, recordField } = await import('@game/packages/modkit/src/renderer/saveField')
  const { sceneField } = await import('@game/packages/modkit/src/renderer/sceneField')
  const { formatNumericGameDate } = await import('@game/src/renderer/prompts/gameDate')
  const game = () => useGameStore.getState()
  const gameFacts = () => ({ playthroughId: game().playthroughId, readerPronouns: game().playerPronouns })
  return { scene: () => null, charCommitment: () => null, readerCommitment: () => null, readerSick: () => false, registerHooks, saveField, recordField, sceneField, formatNumericGameDate, gameFacts, useGameFacts: gameFacts,
    clock: () => ({ date: game().date, time: game().time, season: 'spring' }),
    characterInfo: (key: string) => game().charInfo[key], character: (key: string) => game().characters[key],
    conversation: (key: string) => game().bunnyboard.conversations[key], currentRun: () => ({}), saveChanges: async () => ({ ok: true, data: null }),
    rosterIds: () => game().chars, botSays: (_: string, lines: string[]) => { bot.push(...lines); return true }, bunnybotSays: () => true, useModOption: () => true }
})

const game = useGameStore.getState
const ann = character({ charId: 'ann', firstName: 'Ann' })
const set = (next: Partial<State>) => relationships.set({ ...relationships.read(), ...next })
const state = () => relationships.read()
const at = (date: number, time: 0 | 1 = 0) => useGameStore.setState({ date, time })
const end = (date: number, time: 0 | 1 = 1, ledger: object | null = null, closingCast = [] as typeof ann[]) => {
  at(date, time)
  slotSettled({ before: { ...game(), sceneLog: [], pendingLines: [] }, ledger: ledger as never, closingCast }, spendPackage)
}
const start = (playerPronouns: 'he' | 'she') => {
  game().reset()
  game().loadSave({ ...JSON.parse(JSON.stringify(game().toGameSave())), playthroughId: 'decide', ex: {} }, playthroughRecord({ playerPronouns }), {})
  const info = charInfo({ nameKnown: true })
  info.flags.hadSex = info.flags.isLover = true
  const thread = { charId: 'ann', unread: 0, summary: null, messages: [{ id: 'q', sender: 'player', text: 'What now?', date: 40, time: 0 }] }
  useGameStore.setState({ chars: ['ann'], characters: { ann }, charInfo: { ann: info }, bunnyboard: { ...game().bunnyboard, conversations: { ann: thread as never } } })
}
/** Hers, begun on day 10 and told of on day 40. */
const hers = () => { start('he'); set({ pregnancies: { ann: { since: 10, paused: 0, by: reader, day: 14, mark: '0:20' } }, told: { ann: '2/28' }, toldAt: { ann: 30 } }) }
/** The reader's, begun on day 10 by Ann's stand-in and known of. */
const yours = () => { start('she'); set({ offset: 10, known: true, learned: 20, pregnancies: { [reader]: { since: 10, paused: 0, by: 'ann' } } }) }
const dm = (reply: object) => afterDmReply({ charId: 'ann', character: ann, reply: { messages: ['...'], ...reply } as never })
const request = { user: '', schema: { schema: { properties: {}, required: [] } } } as never
const asked = (date: number, text: string) => (askDecisions(request, ann, date, text, { slot: date * 2 }).schema.schema.required as string[])

beforeEach(() => {
  setHookRules({ isOn: name => name === id, order: () => 0 })
  bot.length = 0
})

it('closes registering after week 8 and ending after week 10', () => {
  expect([openTo(55), openTo(56), openTo(70)]).toEqual([['register', 'hide', 'end'], ['hide', 'end'], ['hide']])
  expect([mayRegister(56), mayRegister(60, 55), mayRegister(62, 55), mayEnd(69), mayEnd(70)]).toEqual([false, true, false, true, false])
})

it('takes a decision from her own words, and back when the reply is rewritten', () => {
  hers()
  at(41)
  expect(asked(41, 'Dinner?')).toEqual([])
  expect(asked(41, 'Should you register?')).toEqual([decideField, goesField])
  dm({ [decideField]: 'register' })
  expect(state().decisions.ann).toMatchObject({ what: 'register', known: true })
  dm({ [decideField]: 'none' })
  expect(state().decisions).toEqual({})
  dm({ [decideField]: 'hide' })
  expect(asked(43, 'Will you still not register?')).toEqual([decideField, goesField])
  dm({ [decideField]: 'none' })
  expect(state().decisions).toEqual({})
  // A rewrite gives back what stood before it.
  const { ann: thread } = game().bunnyboard.conversations
  useGameStore.setState({ bunnyboard: { ...game().bunnyboard, conversations: { ann: { ...thread, messages: [{ ...thread.messages[0], id: 'r' }] } } } })
  set({ decisions: { ann: { what: 'hide', along: 31, known: true } } })
  dm({ [decideField]: 'register' })
  dm({ [decideField]: 'none' })
  expect(state().decisions.ann.what).toBe('hide')
})

it('settles alone after ten days, then tells him, by text if need be', () => {
  hers()
  end(49)
  expect(state().decisions).toEqual({})
  end(50)
  expect(state().decisions.ann.known).toBe(false)
  expect(hasNews('ann')).toBe(true)
  const ledger = null
  expect(modReachOut({ date: 51, time: 0, ledger, canText: () => true })[0]?.charId).toBe('ann')
  const [field] = promptRequired('slot-reach-outs')
  at(51)
  afterReachOut({ charId: 'ann', character: ann, reply: { [field]: true } })
  expect(state().decisions.ann.known).toBe(true)
  expect(modReachOut({ date: 60, time: 0, ledger, canText: () => true })[0]).toBeUndefined()
})

it('waits for nobody she cannot reach', () => {
  const settledOn = (contact: boolean) => {
    start('he')
    game().charInfo.ann.flags.gaveContactInfo = contact
    set({ pregnancies: { ann: { since: 10, paused: 0, by: reader, day: 14, mark: '0:20' } } })
    for (let date = 20; date < 109; date++) { end(date); if (state().decisions.ann) return date }
    return undefined
  }
  const [reached, alone] = [settledOn(true), settledOn(false)]
  expect(alone).toBeDefined()
  expect(reached! - alone!).toBeGreaterThanOrEqual(0)
  expect(reached! - alone!).toBeLessThanOrEqual(7)
})

it('waits for the weekday she has named, and has nothing to tell whoever went with her', () => {
  for (const went of [true, false]) {
    hers()
    at(41)
    // Day 41 is a Sunday.
    dm({ [decideField]: 'end', [goesField]: 'Wednesday' })
    end(42); end(43)
    expect(state().decisions.ann.what).toBe('end')
    expect(asked(43, 'Hi.')).toEqual([])
    settleDecisions(44, '3/4', { [wentField]: went })
    expect([state().pregnancies, state().endings.ann.on, state().endings.ann.known]).toEqual([{}, 44, went])
  }
})

it('counts no check-up as missed on the late night before it', () => {
  hers()
  set({ decisions: { ann: { what: 'register', along: 31, known: true } }, checks: { ann: { next: 34 } } })
  at(44)
  const report = (nextSlot: number) => slotStatusLines({ nextSlot, before: { ...game(), sceneLog: [], pendingLines: [] }, ledger: null, closingCast: [] }).map(({ text }) => text)
  expect([report(88), report(89).length]).toEqual([[], 1])
})

it('ends hers the day after she decides to, and keeps only that', () => {
  hers()
  at(41)
  dm({ [decideField]: 'end' })
  end(41)
  expect(expecting('ann', 41)!.stage).toBe('told')
  end(42)
  expect(state()).toMatchObject({ pregnancies: {}, told: {}, decisions: {}, endings: { ann: { how: 'ended', knew: true, known: false } } })
  const info = game().charInfo.ann
  // Hers to say, and then only when it comes up.
  expect(hasNews('ann')).toBe(true)
  expect(expectingLines(ann, info, 43, 'Hi.', 'group')[0]).not.toMatch(/pregnan/)
  dm({ [newsField]: true })
  expect(state().endings.ann.known).toBe(true)
  expect(expectingLines(ann, info, 55, 'Hi.', 'dm')).toHaveLength(1)
  expect(expectingLines(ann, info, 56, 'Hi.', 'dm')).toEqual([])
  expect(expectingLines(ann, info, 43, 'Are you still pregnant?', 'dm')[0]).toContain('not pregnant now')
})

it('keeps to herself what he never knew of', () => {
  hers()
  set({ told: {}, toldAt: {}, decisions: { ann: { what: 'end', along: 31, known: false } } })
  end(42)
  expect(state().endings.ann).toMatchObject({ knew: false })
  expect(hasNews('ann')).toBe(false)
  // She only seems down.
  expect(expectingLines(ann, game().charInfo.ann, 43, 'Hi.', 'scene')[0]).not.toMatch(/pregnan|baby/)
})

it('keeps a registration alive on check-ups, and lets it go after two missed', () => {
  yours()
  set({ decisions: { [reader]: { what: 'register', along: 20, known: true } } })
  expect([checkupDue(state(), 43), checkupDue(state(), 44)]).toEqual([false, true])
  for (let date = 40; date < 46; date++) end(date)
  expect(bot.filter(line => line.includes('due'))).toHaveLength(1)
  at(46)
  const [row] = relaxRows({ date: 46, time: 0 })
  row.onPick()
  end(46, 0)
  expect(checkupDue(state(), 59)).toBe(false)
  for (let date = 47; date < 80; date++) end(date)
  expect(state().decisions[reader]).toBeDefined()
  end(80)
  expect(state().decisions).toEqual({})
  expect(state().known).toBe(true)
})

it('takes what she says in a scene over what she would settle alone that night', () => {
  hers()
  end(50, 1, { acts: [], [decideField]: 'register' }, [ann])
  expect(state().decisions.ann).toMatchObject({ what: 'register', known: true })
})

it('counts everybody the reader tells in company', () => {
  yours()
  const bea = character({ charId: 'bea', firstName: 'Bea' })
  const keys = [ann, bea].map(npc => charKeyOf(npc.firstName, npc.lastName))
  expect(askGroup(request, [ann, bea], 'I am pregnant.').schema.schema.required).toEqual([readerField])
  end(41, 1, { acts: [], [readerField]: [keys[1]] }, [ann, bea])
  expect(Object.keys(state().confided)).toEqual(['bea'])
})

it('ends the reader’s only by the visit booked for it', () => {
  yours()
  end(40, 0)
  expect(state().known).toBe(true)
  set({ appointment: true })
  at(41)
  const [row] = relaxRows({ date: 41, time: 0 })
  row.onPick()
  end(41, 0)
  expect(state()).toMatchObject({ pregnancies: {}, known: undefined, appointment: undefined, endings: { [reader]: { how: 'ended' } } })
})

it('keeps an appointment to week 10, and check-ups going beside it', () => {
  yours()
  set({ appointment: true, decisions: { [reader]: { what: 'register', along: 20, known: true } } })
  expect(relaxRows({ date: 50, time: 0 }).map(row => row.label)).toEqual(['Go to your appointment', 'Go to your check-up'])
  end(78)
  expect(state().appointment).toBe(true)
  expect(relaxRows({ date: 79, time: 0 })[0].label).toBe('Go to your appointment')
  end(79)
  expect(state()).toMatchObject({ appointment: undefined, known: true })
})

it('gives nothing away of a second pregnancy she has not told of', () => {
  hers()
  set({ pregnancies: {}, told: {}, toldAt: {}, endings: { ann: { how: 'ended', date: '3/1', knew: true, known: true } },
    chances: Array.from({ length: 12 }, (_, i) => ({ slot: 100, carrier: 'ann', by: `x${i}`, percent: 100 })) })
  end(53)
  expect(state().pregnancies.ann).toBeDefined()
  expect(state().endings.ann).toBeDefined()
})

it('files whom the reader told, and lets nobody know before', () => {
  yours()
  at(41)
  expect(readerLines(ann, 41, 'Hi.', 'dm')).toEqual([])
  expect(asked(41, 'I am pregnant.')).toEqual([readerField])
  dm({ [readerField]: true })
  expect(Object.keys(state().confided)).toEqual(['ann'])
  expect(readerLines(ann, 42, 'Hi.', 'dm')[0]).toContain('is the father')
  expect(asked(42, 'I am pregnant.')).toEqual([])
})

it('ends over the break what the reader is two months along with, says so once, and carries the rest', () => {
  for (const [since, over] of [[67, true], [68, false]] as const) {
    yours()
    set({ pregnancies: { [reader]: { since, paused: 0, by: 'ann' } }, decisions: { [reader]: { what: 'register', along: 20, known: true } } })
    const ex = carryModSlices({}, { [id]: state() }, { term: 0, back: 210, characters: {} })
    const save = JSON.parse(JSON.stringify(game().toGameSave()))
    game().loadSave({ ...save, playthroughId: 'decide', ex }, playthroughRecord({ playerPronouns: 'she' }), {})
    useGameStore.setState({ characters: { ann }, chars: ['ann'] })
    expect(!Object.hasOwn(state().pregnancies, reader)).toBe(over)
    const report = () => slotStatusLines({ nextSlot: 1, before: { ...game(), sceneLog: [], pendingLines: [] }, ledger: { acts: [] } as never, closingCast: [] })
    expect(report()).toHaveLength(over ? 1 : 0)
    end(0, 0, { acts: [] })
    expect(report()).toHaveLength(0)
    if (!over) expect(state().decisions[reader]).toMatchObject({ what: 'register' })
  }
})

/** The reader's, ended by a visit on the morning of day 41. */
const ended = () => {
  yours()
  set({ appointment: true })
  at(41)
  relaxRows({ date: 41, time: 0 })[0].onPick()
  end(41, 0)
  bot.length = 0
}

it('has the reader rest three days, asked after once as they end', () => {
  ended()
  const brain = (date: number, solo = true) => {
    at(date, 1)
    return settleSceneStats({ deltas: { brain: 2, body: 0, heart: 0 }, lines: [] }, { ledger: { brain: true, body: false, heart: false }, ctx: { solo } as never }).deltas.brain
  }
  expect([brain(41), brain(43), brain(43, false), brain(44)]).toEqual([1, 1, 2, 2])
  const asks = () => bot.filter(line => line.includes('after your visit')).length
  end(42)
  expect(asks()).toBe(0)
  for (let date = 43; date < 60; date++) end(date)
  expect(asks()).toBe(1)
})

it('leaves whoever knew of the reader’s pregnancy to be told it is over', () => {
  ended()
  expect(readerLines(ann, 42, 'I am pregnant.', 'dm')).toEqual([])
  set({ confided: { ann: '3/1' } })
  expect(readerLines(ann, 42, 'Hi.', 'dm')[0]).toContain('does not know')
  expect(asked(42, 'I ended it.')).toEqual([overField])
  dm({ [overField]: true })
  expect(readerLines(ann, 42, 'Hi.', 'dm')[0]).toContain('was the father')
  expect(asked(42, 'I ended it.')).toEqual([])
  expect(readerLines(ann, 60, 'Hi.', 'dm')).toEqual([])
})

it('shows nothing of a second pregnancy of the reader’s before it is found', () => {
  ended()
  set({ confided: { ann: '3/1' }, chances: Array.from({ length: 12 }, (_, i) => ({ slot: 86, carrier: reader, by: `x${i}`, percent: 100 })) })
  end(46)
  expect(state().pregnancies[reader]).toBeDefined()
  expect(state()).toMatchObject({ confided: { ann: '3/1' }, endings: { [reader]: { how: 'ended' } } })
  set({ visit: 60 * 2 })
  end(60, 0)
  expect(state()).toMatchObject({ known: true, confided: {}, endings: {} })
})

it('leaves the two weeks behind with the semester', () => {
  ended()
  const ex = carryModSlices({}, { [id]: state() }, { term: 0, back: 210, characters: {} })
  const save = JSON.parse(JSON.stringify(game().toGameSave()))
  game().loadSave({ ...save, playthroughId: 'decide', ex }, playthroughRecord({ playerPronouns: 'she' }), {})
  expect(state().endings[reader]).toMatchObject({ how: 'ended', on: 41 - 210 })
})

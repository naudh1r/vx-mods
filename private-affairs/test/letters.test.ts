import { beforeEach, expect, it, vi } from 'vitest'
import { character, charInfo, playthroughRecord } from '@game/test/fixtures'
import { setHookRules, slotSettled } from '@game/src/renderer/mods/hooks'
import { useGameStore } from '@game/src/renderer/stores/gameStore'
import { spendPackage } from '@game/src/renderer/stores/inventoryActions'
import { carryModSlices } from '@game/packages/modkit/src/renderer/saveField'
import { reader } from '../src/conception'
import { decisionLine, finish, openTo, readerLines } from '../src/decide'
import { fileShown, hearingDay, letterBlock, letterId, letterLine, lettersOf, mail, mayRegisterLate, officeDay, openLetter, stands } from '../src/letters'
import { id } from '../src/mod'
import { relationships, type State } from '../src/preferences'
import '../src/renderer'

vi.mock('@vx/modkit/renderer', async () => {
  const { registerHooks } = await import('@game/src/renderer/mods/hooks')
  const { saveField, recordField } = await import('@game/packages/modkit/src/renderer/saveField')
  const { sceneField } = await import('@game/packages/modkit/src/renderer/sceneField')
  const { formatNumericGameDate, formatShortGameDate } = await import('@game/src/renderer/prompts/gameDate')
  const game = () => useGameStore.getState()
  const gameFacts = () => ({ playthroughId: game().playthroughId, readerPronouns: game().playerPronouns })
  return { charCommitment: () => null, readerCommitment: () => null, readerSick: () => false, registerHooks, saveField, recordField, sceneField, formatNumericGameDate, formatShortGameDate, gameFacts, useGameFacts: gameFacts, openPanel: () => true,
    clock: () => ({ date: game().date, time: game().time, season: 'spring' }), addMemory: () => undefined,
    characterInfo: (key: string) => game().charInfo[key], character: (key: string) => game().characters[key],
    conversation: (key: string) => game().bunnyboard.conversations[key], currentRun: () => ({}), saveChanges: async () => ({ ok: true, data: null }),
    rosterIds: () => game().chars, botSays: () => true, bunnybotSays: () => true, useModOption: () => true }
})

const game = useGameStore.getState
const ann = character({ charId: 'ann', firstName: 'Ann' })
const state = () => relationships.read()
const set = (next: Partial<State>) => relationships.set({ ...state(), ...next })
const talk = (fathers = 0) => ({ out: 20, aired: true as const, friend: true as const, who: Object.fromEntries(Array.from({ length: 6 }, (_, i) =>
  [`x${i}`, { on: 0, said: 9, ...(i < fathers ? { father: true as const } : {}) }])) })
const start = (playerPronouns: 'he' | 'she', run = 'letters') => {
  game().reset()
  game().loadSave({ ...JSON.parse(JSON.stringify(game().toGameSave())), playthroughId: run, ex: {} }, playthroughRecord({ playerPronouns }), {})
  const info = charInfo({ nameKnown: true })
  info.flags.hadSex = info.flags.isLover = true
  useGameStore.setState({ chars: ['ann'], characters: { ann }, charInfo: { ann: info } })
}
const yours = () => { start('she'); set({ offset: 10, known: true, learned: 20, pregnancies: { [reader]: { since: 0, paused: 0, by: 'ann' } }, rumors: { [reader]: talk() } }) }
const hers = (fathers = 6, run?: string) => { start('he', run); set({ pregnancies: { ann: { since: 0, paused: 0, by: reader, day: 14, mark: '0:0' } }, told: { ann: '2/13' }, toldAt: { ann: 25 },
  decisions: { ann: { what: 'hide', along: 30, known: true } }, rumors: { ann: talk(fathers) } }) }
const end = (date: number) => {
  useGameStore.setState({ date, time: 1 })
  slotSettled({ before: { ...game(), sceneLog: [], pendingLines: [] }, ledger: null, closingCast: [] }, spendPackage)
}
const through = (from: number, to: number) => { for (let date = from; date <= to; date++) end(date) }
const held = (date = game().date) => mail(date).map(({ letter }) => [letter.kind, letter.read])
/** Reads the newest letter there is. */
const read = () => { const [{ carrier, at }] = mail(game().date); openLetter(carrier, at) }

beforeEach(() => setHookRules({ isOn: name => name === id, order: () => 0 }))

it('keeps the office shut on weekends, holidays and the break', () => {
  expect([57, 61, 49, 74, 88].map(date => officeDay(date, 'spring'))).toEqual([57, 63, 56, 77, 91])
  expect(officeDay(98, 'fall')).toBe(105)
  expect([hearingDay(43, 'spring'), hearingDay(50, 'fall'), hearingDay(57, 'spring')]).toEqual([56, 56, 57])
})

it('writes once campus talks, again when the week is up, and lets a letter be read', () => {
  yours()
  end(57)
  const [on, until] = [59, 66]
  expect(state().cases[reader]).toMatchObject({ until, letters: [{ kind: 'warning', on, reader: true }] })
  useGameStore.setState({ date: 58, time: 0 })
  expect(held()).toEqual([])
  const asked = (date: number, time: 0 | 1) => letterBlock(date, time).includes('Dean')
  expect([asked(58, 0), asked(on, 0), asked(on, 1), asked(60, 0)]).toEqual([false, true, false, false])
  // Past week 8, open again until the letter's day.
  expect([on, until, until + 1].map(date => mayRegisterLate(reader, date))).toEqual([true, true, false])
  useGameStore.setState({ date: on, time: 0 })
  expect(held()).toEqual([['warning', undefined]])
  expect(letterLine(on, 'spring')).toBe('')
  read()
  expect(held()).toEqual([['warning', true]])
  expect(letterLine(on, 'spring')).toContain('Office of the Dean')
  expect(letterLine(on, 'spring')).not.toContain('Ann')
  through(58, until)
  expect(state().cases[reader]).toMatchObject({ hearing: 73, letters: [{ kind: 'warning' }, { kind: 'notice', on: 70 }] })
  through(until + 1, 80)
  expect([lettersOf(80).length, held(80)]).toEqual([2, [['notice', undefined]]])
})

it('drops the case once she registers, for the record, or ends it', () => {
  yours()
  through(57, 60)
  set({ decisions: { [reader]: { what: 'register', along: 60, known: true } } })
  end(61)
  expect(state()).toMatchObject({ cases: {}, record: { [reader]: true } })
  yours()
  through(57, 60)
  finish(reader, '3/20', 60)
  end(60)
  expect(state()).toMatchObject({ cases: {}, record: {} })
})

it('calls no hearing that would fall after classes end', () => {
  yours()
  through(95, 123)
  expect(state().cases).toEqual({})
})

it('writes to the father once he is named, told by her or not, and lets her answer', () => {
  hers(2)
  end(57)
  expect(state().cases.ann.letters[0].reader).toBeUndefined()
  hers(3)
  end(57)
  expect(state().cases.ann.letters[0].reader).toBe(true)
  hers(6)
  set({ told: {}, toldAt: {} })
  end(57)
  expect(lettersOf(59).map(({ carrier, letter }) => [carrier, letter.kind])).toEqual([['ann', 'warning']])
  let registered = 0
  for (let i = 0; i < 60; i++) {
    hers(6, `run${i}`)
    through(57, 63)
    if (state().decisions.ann?.what === 'register') registered++
  }
  expect(registered).toBeGreaterThan(25)
  expect(registered).toBeLessThan(55)
})

it('gives every hearing a morning of its own', () => {
  hers()
  const { ann: one } = state().rumors
  set({ pregnancies: { ...state().pregnancies, bea: { since: 0, paused: 0, by: reader, day: 14, mark: '0:1' } }, told: { ann: '2/13', bea: '2/13' }, rumors: { ann: one, bea: one },
    decisions: { ...state().decisions, bea: { what: 'hide', along: 30, known: true } } })
  useGameStore.setState(s => ({ chars: ['ann', 'bea'], characters: { ...s.characters, bea: character({ charId: 'bea', firstName: 'Bea' }) }, charInfo: { ...s.charInfo, bea: s.charInfo.ann } }))
  end(57)
  set({ cases: Object.fromEntries(Object.entries(state().cases).map(([who, own]) => [who, { ...own, answered: true as const }])) })
  end(66)
  const days = Object.values(state().cases).map(({ hearing }) => hearing!)
  expect(days).toHaveLength(2)
  expect(days[1]).toBeGreaterThan(days[0])
  // With no morning left before classes end, the second is never called.
  set({ cases: Object.fromEntries(Object.entries(state().cases).map(([who, own]) => [who, { ...own, hearing: undefined, until: 102, letters: own.letters.slice(0, 1) }])) })
  end(103)
  expect(Object.values(state().cases).every(({ hearing }) => hearing! <= 108)).toBe(true)
  // One settled before its day is nothing to go to.
  const own = (closed?: true) => ({ carrier: reader, own: { ...state().cases.ann, ...(closed ? { closed } : {}) } })
  expect([stands(own()), stands(own(true))]).toEqual([true, false])
})

it('tells a scene of a letter only as far as it is known', () => {
  hers()
  through(57, 59)
  expect(decisionLine(ann, 59, 'scene')).toContain('has written to her')
  expect([openTo(59), openTo(59, true)]).toEqual([['hide', 'end'], ['register', 'hide', 'end']])
  yours()
  set({ confided: { ann: '2/20' } })
  through(57, 59)
  expect(readerLines(ann, 59, 'I am pregnant.', 'scene')[0]).not.toContain('has written')
  read()
  expect(readerLines(ann, 59, 'I am pregnant.', 'scene')[0]).toContain('has written to the reader')
})

it('starts over with a semester, but for the record', () => {
  yours()
  set({ pregnancies: { [reader]: { since: 90, paused: 0, by: 'ann' } }, cases: { [reader]: { until: 110, letters: [{ kind: 'warning', on: 103 }] } }, record: { ann: true } })
  const ex = carryModSlices({}, { [id]: state() }, { term: 0, back: 155, characters: {} })
  const save = JSON.parse(JSON.stringify(game().toGameSave()))
  game().loadSave({ ...save, playthroughId: 'letters', ex }, playthroughRecord({ playerPronouns: 'she' }), {})
  expect(state()).toMatchObject({ cases: {}, record: { ann: true } })
})

it('keeps the father’s letters until she says it is settled, and one already told of', () => {
  hers()
  through(57, 59)
  useGameStore.setState({ date: 60, time: 0 })
  set({ decisions: { ann: { what: 'register', along: 60, known: false, was: 'hide' } } })
  end(60)
  expect(state().cases.ann.closed).toBe(true)
  expect(lettersOf(61)).toHaveLength(1)
  expect(mayRegisterLate('ann', 61)).toBe(false)
  expect(decisionLine(ann, 61, 'scene')).not.toContain('has written to her')
  const save = JSON.parse(JSON.stringify(game().toGameSave()))
  game().loadSave(save, playthroughRecord({ playerPronouns: 'he' }), {})
  expect(lettersOf(61)).toHaveLength(1)
  set({ decisions: { ann: { ...state().decisions.ann, known: true } } })
  end(61)
  expect(state().cases).toEqual({})
  // The opening of day 59 is written during the evening of day 58.
  yours()
  end(57)
  set({ decisions: { [reader]: { what: 'register', along: 58, known: true } } })
  end(58)
  expect(lettersOf(59)).toHaveLength(1)
  end(59)
  expect(state().cases).toEqual({})
})

it('calls nothing late that comes in time, and quotes only an opened letter', () => {
  yours()
  set({ pregnancies: { [reader]: { since: 25, paused: 0, by: 'ann' } }, confided: { ann: '2/20' } })
  through(57, 59)
  read()
  expect(state().cases[reader].late).toBeUndefined()
  expect(letterLine(59, 'spring')).not.toContain('record')
  set({ decisions: { [reader]: { what: 'register', along: 34, known: true } } })
  end(60)
  expect(state().record).toEqual({})
  yours()
  set({ confided: { ann: '2/20' } })
  through(57, 59)
  read()
  through(60, 70)
  const line = () => readerLines(ann, 70, 'I am pregnant.', 'scene')[0]
  expect(line()).not.toContain('10 in the morning')
  read()
  expect(line()).toContain('10 in the morning')
})

it('keeps whom each letter was shown to', () => {
  yours()
  through(57, 59)
  fileShown([{ who: 'ann', which: letterId(reader, 0) }])
  fileShown([{ who: 'ann', which: letterId(reader, 0) }, { who: 'bea', which: letterId(reader, 1) }])
  expect(state().cases[reader].letters[0].seen).toEqual(['ann'])
  through(60, 70)
  expect(state().cases[reader].letters.map(({ seen }) => seen)).toEqual([['ann'], undefined])
})

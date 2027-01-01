import { beforeEach, expect, it, vi } from 'vitest'
import { checkUpBooked, checkUpReport, checkUpTexts, keepCheckUps, nextCheckUp, settleCheckUps } from '../src/checkups'
import { useGameStore } from '@game/src/renderer/stores/gameStore'
import { reader } from '../src/conception'
import { relationships } from '../src/preferences'
import { knownSex, saidSex, settleSexes, sexOf, untold } from '../src/sex'
import { stage } from '../src/stage'

type Said = { sender: string; date: number; time: number }
const now = vi.hoisted(() => ({ season: 'fall', date: 60, time: 1, classes: [] as number[], shifts: [] as number[], sick: false, lover: false, messages: [] as Said[], schedule: {} as Record<number, string>, remembers: [] as string[] }))
vi.mock('@vx/modkit/renderer', async () => ({
  ...await import('@game/packages/modkit/src/renderer/saveField'), ...await import('@game/packages/modkit/src/renderer/sceneField'),
  conversation: () => ({ messages: now.messages }), rosterIds: () => ['ann', 'bea'],
  clock: () => ({ date: now.date, time: now.time, season: now.season }),
  gameFacts: () => ({ playthroughId: 'x', readerPronouns: 'he' }), formatShortGameDate: String,
  character: (charId: string) => ({ charId, firstName: charId, lastName: 'Vale', gender: 'female' }),
  characterInfo: () => ({ nameKnown: true, flags: { hadSex: true, blocked: false, isLover: now.lover }, schedule: now.schedule, moodCycleOffset: 0 }),
  charCommitment: () => null, readerCommitment: (date: number) => now.shifts.includes(date % 7) ? { kind: 'shift', employer: 'X' } : now.classes.includes(date % 7) ? { kind: 'class', name: 'X' } : null,
  readerSick: () => now.sick, addMemory: (_id: string, _charId: string, { type }: { type: string }) => now.remembers.push(type), scene: () => null
}))

// 63 is a Monday.
const friday = 60
const put = (...who: string[]) => relationships.set({ ...relationships.read(), visits: {}, checks: {}, away: {}, cases: {},
  pregnancies: Object.fromEntries(who.map(one => [one, { since: 20, paused: 0, by: reader }])), told: Object.fromEntries(who.map(one => [one, '2/13'])),
  decisions: Object.fromEntries(who.map(one => [one, { what: 'register' as const, along: 30, known: true }])) })
const next = (charId = 'ann') => nextCheckUp(charId, now.date)
beforeEach(() => {
  stage.set({ item: null })
  useGameStore.setState({ playthroughId: 'x' })
  Object.assign(now, { season: 'fall', date: friday, time: 1, classes: [], shifts: [], sick: false, lover: false, messages: [], schedule: {}, remembers: [] })
  put('ann')
})
/** Lives through the morning of her next one, and the evening after it. */
function morning(came = false) {
  Object.assign(now, { date: next()!, time: 0 })
  stage.set({ item: null, ...(came ? { checkup: 'ann' } : {}) })
  const before = { date: now.date, time: 0 } as never
  const texts = checkUpTexts(now.date, 1, null)
  const report = checkUpReport({ before, ledger: null } as never).map(line => line.status?.polarity)
  settleSexes({ before: { date: now.date, time: 0, cast: ['ann'] } as never, ledger: null })
  settleCheckUps({ before, ledger: null })
  stage.set({ item: null })
  now.time = 1
  return { texts: texts.map(({ about }) => about), report }
}

it('sets a morning that suits both, then Saturday, then whichever costs least, and never one with a shift', () => {
  const set = () => { put('ann'); keepCheckUps(now.date, 1); return next()! % 7 }
  expect(set()).toBe(0)
  now.classes = [0, 1, 2, 3, 4]
  expect(set()).toBe(5)
  now.shifts = [5]
  now.schedule = { 0: 'A', 2: 'A', 4: 'A', 8: 'A' }
  expect(set()).toBe(3)
  now.shifts = [0, 1, 2, 3, 4, 5]
  put('ann')
  keepCheckUps(now.date, 1)
  expect(next()).toBeUndefined()
})

it('comes back every two weeks, never with two on one morning or on one the Dean has taken', () => {
  put('ann', 'bea')
  keepCheckUps(now.date, 1)
  expect([next('ann'), next('bea')]).toEqual([63, 64])
  morning(true)
  expect(next('ann')).toBe(77)
  const state = relationships.read()
  relationships.set({ ...state, cases: { bea: { until: 60, hearing: 77, letters: [{ kind: 'notice', on: 63 }] } } })
  keepCheckUps(now.date, 1)
  expect(next('ann')).toBe(78)
  expect([checkUpBooked(78, 0)?.with, checkUpBooked(78, 1), checkUpBooked(77, 0)]).toEqual([['ann'], undefined, undefined])
})

it('counts a missed one, has her say so that evening, and takes a strike back for coming', () => {
  keepCheckUps(now.date, 1)
  const first = morning()
  expect([first.texts.length, first.report, relationships.read().checks.ann.strikes]).toEqual([1, ['negative'], 1])
  // Whoever could not text says it later, and once.
  expect(checkUpTexts(now.date + 1, 0, null)).toHaveLength(1)
  now.messages = [{ sender: 'contact', date: now.date, time: 1 }]
  expect(checkUpTexts(now.date + 1, 0, null)).toHaveLength(0)
  expect(morning(true).report).toEqual(['positive'])
  expect(relationships.read().checks.ann.strikes).toBeUndefined()
  now.sick = true
  expect([morning().texts, relationships.read().checks.ann.strikes, now.remembers]).toEqual([[], undefined, ['disliked']])
})

it('is done with the reader after the third, but for a lover who relents', () => {
  keepCheckUps(now.date, 1)
  morning(); morning()
  expect(morning().texts).toHaveLength(1)
  expect([next(), now.remembers]).toEqual([undefined, ['disliked', 'hated', 'hated']])
  now.date += 7
  keepCheckUps(now.date, 1)
  expect(next()).toBeUndefined()
  now.lover = true
  keepCheckUps(now.date, 1)
  keepCheckUps(now.date, 1)
  expect([next() !== undefined, relationships.read().checks.ann.strikes]).toEqual([true, 2])
})

it('waits for the end of spring break, when she may be away', () => {
  Object.assign(now, { season: 'spring', date: 36, classes: [0, 1, 2, 3, 4] })
  relationships.set({ ...relationships.read(), visits: { ann: 36 - 20 } })
  for (; now.date < 55 && next() === undefined; now.date++) keepCheckUps(now.date, 1)
  expect(next()).toBeGreaterThan(54)
})

it('keeps the one a save from before had asked the reader along to', () => {
  relationships.set({ ...relationships.read(), visits: { ann: 64 - 20 } })
  keepCheckUps(now.date, 1)
  expect(next()).toBe(64)
})

it('tells whether it is a boy or a girl at the first check-up from the 18th week, and by text where the reader was not there', () => {
  const along = (days: number) => relationships.set({ ...relationships.read(), checks: {}, visits: {}, pregnancies: { ann: { since: friday - days, paused: 0, by: reader, mark: 'm' } } })
  along(80); keepCheckUps(friday, 1); morning(true)
  expect(knownSex('ann')).toBeUndefined()
  now.date = friday; along(119); keepCheckUps(friday, 1); morning(true)
  expect([knownSex('ann'), untold(now.date, 1, null)]).toEqual([sexOf('ann'), []])
  now.date = friday; along(119); keepCheckUps(friday, 1); morning()
  expect([knownSex('ann'), untold(now.date, 1, null)]).toEqual([undefined, ['ann']])
  saidSex('ann', false, ['See you'])
  saidSex('ann', undefined, undefined)
  expect(knownSex('ann')).toBeUndefined()
  saidSex('ann', false, [`It's a ${sexOf('ann')}`])
  expect([knownSex('ann'), untold(now.date, 1, null)]).toEqual([sexOf('ann'), []])
  // Or in words the game cannot read, as the opening says.
  relationships.set({ ...relationships.read(), pregnancies: { ann: { ...relationships.read().pregnancies.ann, seen: 'hers' } } })
  saidSex('ann', true, ['Es wird ein Mädchen'])
  expect(knownSex('ann')).toBe(sexOf('ann'))
})

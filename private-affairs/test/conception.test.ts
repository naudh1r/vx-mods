import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { beforeEach, expect, it, vi } from 'vitest'
import { playthroughRecord } from '@game/test/fixtures'
import { carryModSlices } from '@game/packages/modkit/src/renderer/saveField'
import { setHookRules, slotSettled } from '@game/src/renderer/mods/hooks'
import { useGameStore } from '@game/src/renderer/stores/gameStore'
import { packageOffer, spendPackage } from '@game/src/renderer/stores/inventoryActions'
import { daysAlong, expose, reader, rollLeft } from '../src/conception'
import { delayOf, ownCycle } from '../src/cycle'
import { PeriodStatus } from '../src/LandingStatus'
import { id } from '../src/mod'
import { relationships } from '../src/preferences'
import '../src/renderer'

vi.mock('@vx/modkit/renderer', async () => {
  const { registerHooks } = await import('@game/src/renderer/mods/hooks')
  const { saveField, recordField } = await import('@game/packages/modkit/src/renderer/saveField')
  const { sceneField } = await import('@game/packages/modkit/src/renderer/sceneField')
  const gameFacts = () => ({ playthroughId: useGameStore.getState().playthroughId, readerPronouns: useGameStore.getState().playerPronouns })
  const characterInfo = (key: string) => useGameStore.getState().charInfo[key]
  const { formatNumericGameDate } = await import('@game/src/renderer/prompts/gameDate')
  return { formatNumericGameDate, registerHooks, saveField, recordField, sceneField, gameFacts, useGameFacts: gameFacts, characterInfo,
    clock: () => ({ date: useGameStore.getState().date, time: useGameStore.getState().time, season: useGameStore.getState().calendar.season }),
    character: () => undefined, rosterIds: () => [], botSays: () => true, bunnybotSays: () => true, useModOption: () => true }
})

const game = useGameStore.getState
const run = 'conception'
const settle = (slot: number) => {
  const now = { date: Math.floor(slot / 2), time: (slot % 2) as 0 | 1 }
  useGameStore.setState(now)
  slotSettled({ before: { ...game(), ...now }, ledger: null, closingCast: [] }, spendPackage)
}
const reload = () => game().loadSave({ ...JSON.parse(JSON.stringify(game().toGameSave())), playthroughId: run }, playthroughRecord({ playerPronouns: 'she' }), {})
const label = (date: number) => renderToStaticMarkup(createElement(PeriodStatus, { Status: ({ children }) => children, date }))
const use = (item: string, date: number, time: 0 | 1 = 0) => {
  useGameStore.setState({ date, time, inventory: [{ itemId: `mod:${id}:${item}`, count: 1 }] })
  return packageOffer(`mod:${id}:${item}`, () => true)?.use() ?? false
}
const pregnant = (since: number) => relationships.set({ ...relationships.read(), pregnancies: { [reader]: { since, paused: 0, by: 'x' } } })

beforeEach(() => {
  setHookRules({ isOn: key => key === id, order: () => 0 })
  game().reset()
  const save = { ...game().toGameSave(), playthroughId: run, ex: {} }
  game().loadSave(JSON.parse(JSON.stringify(save)), playthroughRecord({ playerPronouns: 'she' }), {})
  // Day 0 is cycle day 11, so nothing due on the early dates below brings a period.
  relationships.set({ ...relationships.read(), offset: 10 })
})

/** How many of 4000 separate encounters took, each on its own person so none blocks another. */
function taken(percent: number, cut?: number, out?: true) {
  relationships.set({ ...relationships.read(), pregnancies: {}, chances: Array.from({ length: 4000 }, (_, i) => ({ slot: 10, carrier: `n${i}`, by: reader, percent, cut, ...(out ? { out } : {}) })) })
  settle(16)
  return Object.keys(relationships.read().pregnancies).length / 40
}

it('takes at half the band but for the likeliest days, and at what a dose leaves of it', () => {
  // The NPC cycle offset is 0 here, so the wait holds no period for them, however late the last one ran.
  expect(taken(40)).toBeCloseTo(40, -1)
  expect(taken(60)).toBeCloseTo(60, -1)
  expect(taken(60, undefined, true)).toBeCloseTo(15, -1)
  // Pending encounters retain the percent recorded by older builds.
  expect(taken(30)).toBeGreaterThan(27)
  expect(taken(30)).toBeLessThan(33)
  expect(taken(30, 0.95)).toBeLessThan(3)
  expect(taken(30, undefined, true)).toBeGreaterThan(6)
  expect(taken(30, undefined, true)).toBeLessThan(9)
  expect(taken(15)).toBeGreaterThan(6)
  expect(taken(15)).toBeLessThan(9)
  expect(taken(2)).toBeLessThan(2)
})

it('waits three days, rolls once and answers the same after a reload', () => {
  const outcome = (by: string) => {
    relationships.set({ ...relationships.read(), chances: [], pregnancies: {} })
    expose(3, reader, by, 30)
    expose(3, reader, by, 30)
    expect(relationships.read().chances).toHaveLength(1)
    settle(8)
    expect(relationships.read().chances).toHaveLength(1)
    reload()
    expect(relationships.read().chances[0].percent).toBe(30)
    settle(9)
    expect(relationships.read().chances).toEqual([])
    const first = relationships.read().pregnancies
    settle(10)
    expect(relationships.read().pregnancies).toEqual(first)
    return !!first[reader]
  }
  const all = Array.from({ length: 40 }, (_, i) => outcome(`p${i}`))
  expect(new Set(all).size).toBe(2)
  expect(Array.from({ length: 40 }, (_, i) => outcome(`p${i}`))).toEqual(all)
})

it('takes no second chance once pregnant, and none that a period followed', () => {
  pregnant(0)
  expose(4, reader, 'x', 100)
  expect(relationships.read().chances).toEqual([])
  // The period due on day 20 comes inside the wait of every one of these.
  relationships.set({ ...relationships.read(), pregnancies: {} })
  const punctual = delayOf(run, 0, 20) === 0
  for (let i = 0; i < 20; i++) expose(36, reader, `p${i}`, 100)
  settle(42)
  expect(!!relationships.read().pregnancies[reader]).toBe(!punctual)
})

it('cuts only the reader’s waiting chances, less the later it is taken', () => {
  const cutAt = (slot: number) => {
    relationships.set({ ...relationships.read(), chances: [], dose: undefined })
    expose(2, reader, 'x', 30)
    expose(2, 'npc', reader, 30)
    expect(use('emergency', Math.floor(slot / 2), (slot % 2) as 0 | 1)).toBe(true)
    return relationships.read().chances.map(c => c.cut)
  }
  expect([3, 5, 8].map(cutAt)).toEqual([[0.95, undefined], [0.85, undefined], [0.6, undefined]])
  pregnant(0)
  use('emergency', 5)
  expect(relationships.read().pregnancies[reader]).toBeDefined()
})

it('never tests falsely positive, is blind early and sure from two weeks', () => {
  const test = (date: number) => {
    relationships.set({ ...relationships.read(), known: undefined })
    expect(use('test', date)).toBe(true)
    return relationships.read().test!.positive
  }
  expect([1, 15, 40].map(test)).toEqual([false, false, false])
  pregnant(2)
  expect([3, 11, 16, 30].map(test)).toEqual([false, false, true, true])
  expect(relationships.read()).toMatchObject({ known: true, notice: 'positive' })
  expect(use('test', 31)).toBe(false)
})

it('shows a pregnancy she has not found only as a late period', () => {
  expect(label(20 + delayOf(run, 0, 20))).toBe('On period')
  const state = relationships.read()
  const before = Array.from({ length: 21 }, (_, date) => ownCycle(date, run, state).day)
  pregnant(4)
  expect(Array.from({ length: 20 }, (_, date) => ownCycle(date, run, relationships.read()).day)).toEqual(before.slice(0, 20))
  expect(ownCycle(26, run, relationships.read())).toMatchObject({ day: 37, late: 6 })
  expect([20, 21, 60].map(label)).toEqual(['', 'Late period', 'Late period'])
  relationships.set({ ...relationships.read(), known: true })
  expect(label(60)).toBe('Pregnant')
})

it('is late on some ordinary months, and never by more than five days', () => {
  const days = Array.from({ length: 3000 }, (_, i) => delayOf(run, 0, i * 30))
  expect(Math.max(...days)).toBe(5)
  const late = days.filter(Boolean).length / 30
  expect(late).toBeGreaterThan(26)
  expect(late).toBeLessThan(34)
})

it('carries a pregnancy over the break without counting it, and a waiting chance to its roll', () => {
  pregnant(113)
  relationships.set({ ...relationships.read(), chances: [{ slot: 244, carrier: 'npc', by: reader, percent: 100 }], test: { date: 120, positive: false } })
  const ex = carryModSlices({}, { [id]: relationships.read() }, { term: 0, back: 210, characters: {} })
  const save = JSON.parse(JSON.stringify(game().toGameSave()))
  game().loadSave({ ...save, playthroughId: run, ex }, playthroughRecord({ playerPronouns: 'she' }), {})
  expect(relationships.read()).toMatchObject({ term: 1, test: { date: -90 }, pregnancies: { [reader]: { since: -97, paused: 87 } } })
  // Ten days along as the term ended, and still ten as the next begins.
  expect(ownCycle(0, run, relationships.read()).day).toBe(ownCycle(123, run, { offset: 10, term: 1, pregnancies: { [reader]: { since: 113, paused: 0, by: 'x' } } }).day)
  settle(0)
  expect(relationships.read().chances).toEqual([])
})

it('keeps a chance that crosses a semester on the same roll, and counts none of the break', () => {
  for (const [back, season] of [[210, 'fall'], [155, 'spring']] as const) {
    let took = 0
    for (let slot = 240; slot < 246; slot++) for (let i = 0; i < 20; i++) {
      const chance = { slot, carrier: reader, by: `x${i}`, percent: 90 }
      const start = { ...relationships.read(), term: 3, offset: 10, pregnancies: {}, chances: [chance] }
      relationships.set(start)
      settle(slot + 6)
      const stays = relationships.read().pregnancies[reader]
      const ex = carryModSlices({}, { [id]: start }, { term: 3, back, characters: {} })
      const save = JSON.parse(JSON.stringify(game().toGameSave()))
      game().loadSave({ ...save, playthroughId: run, ex }, playthroughRecord({ playerPronouns: 'she' }), {})
      useGameStore.setState({ calendar: { ...game().calendar, season } })
      // The last slot of a term is 245, so what is left of the wait runs on from the first of the next.
      settle(Math.max(0, slot + 6 - 246))
      const crossed = relationships.read().pregnancies[reader]
      expect(!!crossed).toBe(!!stays)
      if (!stays) continue
      took++
      expect(daysAlong(relationships.read(), reader, 0)).toBe(123 - stays.since)
    }
    expect(took).toBeGreaterThan(20)
  }
})

it('lets no pregnancy begin before a period that was already due', () => {
  for (let offset = 0; offset < 30; offset++) for (let date = 0; date < 60; date++) {
    relationships.set({ ...relationships.read(), term: 0, offset, pregnancies: {}, chances: [] })
    const bleeds = Array.from({ length: 3 }, (_, i) => ownCycle(date + 1 + i, run, relationships.read())).some(day => day.late === undefined && day.phase === 'Menstruation')
      && ownCycle(date, run, relationships.read()).phase !== 'Menstruation'
    if (!bleeds && ownCycle(date, run, relationships.read()).late === undefined) continue
    relationships.set({ ...relationships.read(), chances: Array.from({ length: 8 }, (_, i) => ({ slot: date * 2, carrier: reader, by: `x${i}`, percent: 100 })) })
    settle(date * 2 + 6)
    expect(relationships.read().pregnancies).toEqual({})
  }
})

it('mends a pregnancy an earlier version counted a break into, and forgets a known one that is gone', () => {
  relationships.set({ ...relationships.read(), pregnancies: { [reader]: { since: -90, paused: 0, by: 'x' } } })
  useGameStore.setState({ calendar: { ...game().calendar, season: 'fall' } })
  settle(0)
  expect(daysAlong(relationships.read(), reader, 0)).toBe(3)
  relationships.set({ ...relationships.read(), pregnancies: {}, known: true })
  reload()
  expect(relationships.read().known).toBeUndefined()
})

it('resolves different half-days in order and preserves the same-slot tie across reloads', () => {
  function first(slot: number, mark: string) {
    relationships.set({ ...relationships.read(), chances: [{ carrier: 'ann', by: reader, percent: 100, slot }],
      couples: { ann: { on: 5, with: 'bob', mark } } })
    reload()
    rollLeft('spring')
    return relationships.read().couples.ann.doubt?.mine === true
  }
  expect(first(10, '0:11')).toBe(true)
  expect(first(11, '0:10')).toBe(false)
  expect(first(10, '0:10')).toBe(first(10, 'legacy'))
  expect(first(11, '0:11')).toBe(first(11, 'legacy'))
})

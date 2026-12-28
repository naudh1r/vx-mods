import { beforeEach, expect, it, vi } from 'vitest'
import { character, playthroughRecord } from '@game/test/fixtures'
import { relaxRows, setHookRules, settleSceneStats, slotSettled } from '@game/src/renderer/mods/hooks'
import { useGameStore } from '@game/src/renderer/stores/gameStore'
import { spendPackage } from '@game/src/renderer/stores/inventoryActions'
import { clinicLines, results } from '../src/clinic'
import { hospitalLines } from '../src/hospital'
import { reader } from '../src/conception'
import { id } from '../src/mod'
import { relationships } from '../src/preferences'
import { queasy, queasyLines } from '../src/sickness'
import '../src/renderer'

const { said } = vi.hoisted(() => ({ said: [] as string[][] }))
vi.mock('@vx/modkit/renderer', async () => {
  const { registerHooks } = await import('@game/src/renderer/mods/hooks')
  const { saveField, recordField } = await import('@game/packages/modkit/src/renderer/saveField')
  const { sceneField } = await import('@game/packages/modkit/src/renderer/sceneField')
  const gameFacts = () => ({ playthroughId: useGameStore.getState().playthroughId, readerPronouns: useGameStore.getState().playerPronouns })
  const clock = () => ({ date: useGameStore.getState().date, time: useGameStore.getState().time })
  const { formatNumericGameDate } = await import('@game/src/renderer/prompts/gameDate')
  return { formatNumericGameDate, registerHooks, saveField, recordField, sceneField, gameFacts, clock, characterInfo: () => undefined, character: () => undefined, rosterIds: () => [],
    botSays: (_: string, lines: string[]) => { said.push([...lines]); return true }, bunnybotSays: () => true }
})

const game = useGameStore.getState
const run = 'clinic'
const set = (next: Partial<ReturnType<typeof relationships.read>>) => relationships.set({ ...relationships.read(), ...next })
const pregnant = (since: number, who = reader) => set({ pregnancies: { [who]: { since, paused: 0, by: 'x' } } })
const mornings = (who: string, from: number, to: number) => Array.from({ length: to - from }, (_, i) => from + i).filter(d => queasy(who, d, relationships.read()))
const start = (playerPronouns: 'he' | 'she') => {
  game().reset()
  game().loadSave(JSON.parse(JSON.stringify({ ...game().toGameSave(), playthroughId: run, ex: {} })), playthroughRecord({ playerPronouns }), {})
  // Day 0 is cycle day 11.
  set({ offset: 10 })
}
const morning = (date: number) => {
  useGameStore.setState({ date, time: 0 })
  return relaxRows({ date, time: 0 })
}
const end = (over = {}) => slotSettled({ before: { ...game(), ...over }, ledger: null, closingCast: [] }, spendPackage)

beforeEach(() => {
  setHookRules({ isOn: key => key === id, order: () => 0 })
  start('she')
  said.length = 0
})

it('is queasy one morning in thirty, and one in three from day 18 to week 8', () => {
  const share = (from: number, to: number) => {
    let hit = 0
    for (let i = 0; i < 400; i++) {
      set({ pregnancies: { [`n${i}`]: { since: 0, paused: 0, by: reader } } })
      hit += mornings(`n${i}`, from, to).length
    }
    return hit / 400 / (to - from)
  }
  expect(share(18, 56)).toBeGreaterThan(0.31)
  expect(share(18, 56)).toBeLessThan(0.36)
  for (const [from, to] of [[0, 18], [56, 90]]) {
    expect(share(from, to)).toBeGreaterThan(0.02)
    expect(share(from, to)).toBeLessThan(0.05)
  }
})

it('tells a morning scene how she feels and never why', () => {
  const npc = character({ charId: 'ann', firstName: 'Ann' })
  pregnant(0, 'ann')
  const [date] = mornings('ann', 18, 56).filter(d => !queasy(reader, d, relationships.read()))
  const lines = queasyLines([npc], date, 0)
  expect(lines).toHaveLength(1)
  expect(lines[0]).toContain('Ann')
  expect(lines[0]).not.toMatch(/pregnan|baby|period|expecting/i)
  expect(queasyLines([npc], date, 1)).toEqual([])
})

it('takes only the focus bonus off a queasy morning alone', () => {
  pregnant(0)
  const [date] = mornings(reader, 18, 56)
  const settle = (time: 0 | 1, solo: boolean, brain: number) => {
    useGameStore.setState({ date, time })
    return settleSceneStats({ deltas: { brain, body: 0, heart: 4 }, lines: [] }, { ledger: { brain: true, body: false, heart: false }, ctx: { solo } as never }).deltas
  }
  expect(settle(0, true, 2)).toEqual({ brain: 1, body: 0, heart: 4 })
  expect([settle(1, true, 2), settle(0, false, 1), settle(0, true, 1)].map(d => d.brain)).toEqual([2, 1, 1])
})

it('offers a visit only for a reason, and texts the result once the morning is over', () => {
  pregnant(0)
  const date = 26
  const [row] = morning(date)
  expect(row).toMatchObject({ label: 'Go to Student Health', picture: { day: expect.any(String) } })
  expect(relaxRows({ date, time: 1 })).toEqual([])
  row.onPick()
  expect(said).toEqual([])
  end()
  expect(said).toHaveLength(1)
  expect(relationships.read()).toMatchObject({ known: true, visit: undefined })
  end()
  expect(said).toHaveLength(1)
})

it('leaves nothing from a visit whose morning never ended', () => {
  pregnant(0)
  morning(26)[0].onPick()
  useGameStore.setState({ date: 27, time: 0 })
  end()
  expect(said).toEqual([])
  expect([relationships.read().known, relationships.read().visit]).toEqual([undefined, undefined])
})

it('says the same to anybody at risk too lately to tell, pregnant or not', () => {
  const quiet = Array.from({ length: 40 }, (_, i) => i + 1).find(d => mornings(reader, Math.max(0, d - 6), d + 1).length === 0 && d > 6)!
  set({ risk: quiet - 5 })
  const clear = results(quiet, relationships.read())
  pregnant(quiet - 5)
  const early = results(quiet, relationships.read())
  expect(early).toEqual(clear)
  expect(early.found).toBe(false)
  expect(early.lines.join(' ')).toContain('too early')
  expect(results(quiet + 5, relationships.read()).found).toBe(true)
})

it('finds a cold for any reader, and never a pregnancy in a man', () => {
  start('he')
  const cold = { strain: 0, since: 3, incubation: 2 }
  useGameStore.setState({ date: 2, time: 1 })
  end({ readerCold: cold })
  expect(relationships.read().cold).toEqual([6, 19])
  const [row] = morning(4)
  row.onPick()
  end({ readerCold: cold })
  expect(said.at(-1)!.join(' ')).toContain('cold')
  pregnant(0)
  expect(results(30, relationships.read()).found).toBe(false)
})

it('describes the clinic only where a scene brings it up or stands in it', () => {
  expect(clinicLines('They study in the library.', 'kendall_library')).toEqual([])
  expect(clinicLines('Ann says she should see a nurse.', null)).toHaveLength(1)
  expect(clinicLines('', 'student_health')).toHaveLength(1)
  expect(clinicLines('', 'student_health')[0]).not.toMatch(/velvet|pregnan/i)
})

it('gives no pregnancy away by naming the hospital', () => {
  expect(hospitalLines('They study in the library.', false)).toEqual([])
  expect(hospitalLines('I was at the hospital.', false)[0]).not.toMatch(/matern|pregnan|baby/i)
})

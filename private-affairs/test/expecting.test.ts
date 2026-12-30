import { beforeEach, expect, it, vi } from 'vitest'
import { character, charInfo, playthroughRecord } from '@game/test/fixtures'
import { afterReachOut, modReachOut, noPeriod, setHookRules, slotSettled, slotStatusLines } from '@game/src/renderer/mods/hooks'
import { useGameStore } from '@game/src/renderer/stores/gameStore'
import { spendPackage } from '@game/src/renderer/stores/inventoryActions'
import { charKeyOf } from '@shared/types'
import { carryModSlices } from '@game/packages/modkit/src/renderer/saveField'
import { field } from '../src/encounters'
import { applyExpecting, askExpecting, checkField, expecting, expectingLines, expectingSaid, readyToTell, shownCycle, toldField } from '../src/expecting'
import { id } from '../src/mod'
import { relationships } from '../src/preferences'
import '../src/renderer'

vi.mock('@vx/modkit/renderer', async () => {
  const { registerHooks } = await import('@game/src/renderer/mods/hooks')
  const { saveField, recordField } = await import('@game/packages/modkit/src/renderer/saveField')
  const { sceneField } = await import('@game/packages/modkit/src/renderer/sceneField')
  const { formatNumericGameDate } = await import('@game/src/renderer/prompts/gameDate')
  const game = () => useGameStore.getState()
  const gameFacts = () => ({ playthroughId: game().playthroughId, readerPronouns: game().playerPronouns })
  return { scene: () => null, registerHooks, saveField, recordField, sceneField, formatNumericGameDate, gameFacts, useGameFacts: gameFacts,
    clock: () => ({ date: game().date, time: game().time, season: 'spring' }),
    charCommitment: () => null, characterInfo: (key: string) => game().charInfo[key], character: (key: string) => game().characters[key],
    conversation: (key: string) => game().bunnyboard.conversations[key],
    rosterIds: () => game().chars, botSays: () => true, bunnybotSays: () => true, useModOption: () => true }
})

const game = useGameStore.getState
const ann = character({ charId: 'ann', firstName: 'Ann' })
const key = charKeyOf(ann.firstName, ann.lastName)
const lover = () => {
  const info = charInfo({ nameKnown: true })
  info.flags.hadSex = info.flags.isLover = true
  return info
}
const since = 14
const request = { user: '', schema: { schema: { properties: {}, required: [] } } } as never
const pregnant = (mark = '0:28') => relationships.set({ ...relationships.read(),
  pregnancies: { ann: { since, paused: 0, by: '@reader', day: 14, mark } } })
const firstDay = (test: (date: number) => boolean) => Array.from({ length: 100 }, (_, i) => since + i).find(test)!

beforeEach(() => {
  setHookRules({ isOn: name => name === id, order: () => 0 })
  game().reset()
  game().loadSave({ ...JSON.parse(JSON.stringify(game().toGameSave())), playthroughId: 'expecting', ex: {} },
    playthroughRecord({ playerPronouns: 'he' }), {})
  useGameStore.setState({ chars: ['ann'], characters: { ann }, charInfo: { ann: lover() } })
})

it('goes from a late period to a check-up, to telling the reader, for any roll', () => {
  let telling = 0
  for (let i = 0; i < 200; i++) {
    pregnant(`0:${i}`)
    const worried = firstDay(date => expecting('ann', date)!.stage === 'worried')
    const knows = firstDay(date => expecting('ann', date)!.stage === 'knows')
    const tells = firstDay(date => readyToTell(ann, lover(), date))
    // Conceived on cycle day 15, so her period is due sixteen days on.
    expect(worried - since).toBeGreaterThanOrEqual(19)
    expect(worried - since).toBeLessThanOrEqual(23)
    expect([1, 2]).toContain(knows - worried)
    if (tells) {
      telling++
      expect(tells - knows).toBeGreaterThanOrEqual(1)
      expect(tells - knows).toBeLessThanOrEqual(3)
    }
  }
  expect(telling / 200).toBeGreaterThan(0.88)
})

it('goes on through the break between two semesters', () => {
  relationships.set({ ...relationships.read(), pregnancies: { ann: { since: 90, paused: 0, by: '@reader', day: 14, mark: '0:180' } } })
  const at = expecting('ann', 120)
  const ex = carryModSlices({}, { [id]: relationships.read() }, { term: 0, back: 155, characters: {} })
  const save = JSON.parse(JSON.stringify(game().toGameSave()))
  game().loadSave({ ...save, playthroughId: 'expecting', ex }, playthroughRecord({ playerPronouns: 'he' }), {})
  useGameStore.setState({ characters: { ann }, charInfo: { ann: lover() } })
  expect(expecting('ann', 120 - 155)).toEqual(at)
  expect(expecting('ann', 0)!.along).toBe(155 - 90)
})

it('shows no more than a late period, and says nothing outright, until she has told him', () => {
  pregnant()
  expect(noPeriod('ann', since)).toBe(true)
  // Sleeping with him changes nothing about her days.
  for (let date = 0; date < 90; date++) expect(shownCycle(ann, charInfo(), date)).toEqual(shownCycle(ann, lover(), date))
  expect(shownCycle(ann, lover(), since + 15)).toMatchObject({ day: 30 })
  expect(shownCycle(ann, lover(), since + 18)).toMatchObject({ late: 2 })
  expect(expectingLines(ann, lover(), since + 5, 'Hey.', 'dm')).toEqual([])
  expect(expectingLines(ann, lover(), since + 5, 'Are you pregnant?', 'dm')[0]).toContain('not pregnant')
  const knows = firstDay(date => expecting('ann', date)!.stage === 'knows')
  expect(expectingLines(ann, lover(), knows, 'Hey.', 'group')).toEqual([])
  // Whatever she is asked, the reply says whether she told him.
  expect(askExpecting(request, ann, lover(), knows, 'What is wrong?', { slot: 0 }).schema.schema.required).toContain(toldField)
  expect(expectingSaid(ann, { [toldField]: true }, since + 5)).toEqual({})
  expect(expectingSaid(ann, { [toldField]: true }, knows)).toEqual({ told: true })
})

it('answers for the day asked about, a late one of anybody’s included', () => {
  const late = Array.from({ length: 1000 }, (_, day) => day).find(day => !!shownCycle(ann, lover(), day)?.late)!
  useGameStore.setState({ date: late - 5 })
  expect(noPeriod('ann', late)).toBe(true)
  expect(noPeriod('ann', late + 10)).toBe(false)
})

it('finds out the day after she agrees to get checked, late or not', () => {
  pregnant()
  expect(askExpecting(request, ann, lover(), since + 9, 'You should get checked.', { slot: 0 }).schema.schema.required).toContain(checkField)
  for (const day of [9, 17]) {
    pregnant()
    relationships.set({ ...relationships.read(), checkups: {} })
    applyExpecting('ann', expectingSaid(ann, { [checkField]: true }, since + day) as object, '1/1', since + day)
    expect(expecting('ann', since + day)!.stage).not.toBe('knows')
    expect(expecting('ann', since + day + 1)!.stage).toBe('knows')
  }
})

it('texts first only when she is ready, can text and has not just said it', () => {
  pregnant('0:1')
  const ready = firstDay(date => readyToTell(ann, lover(), date))
  const ask = (date: number, canText = true, ledger: object | null = null) =>
    modReachOut({ date, time: 0, ledger: ledger as never, canText: () => canText })[0]?.charId
  expect([ask(ready - 1), ask(ready), ask(ready, false), ask(ready, true, { [toldField]: true })]).toEqual([undefined, 'ann', undefined, undefined])
})

const scene = (row: object) => {
  useGameStore.setState({ date: 40, time: 1, inventory: [{ itemId: `mod:${id}:classic`, count: 1 }] })
  const row_ = { partner: key, kind: 'vaginal', broke: false, actLine: 'She pulls you inside her.', condomLine: '', ...row } as Record<string, unknown>
  const texts = [String(row_.condomLine), String(row_.actLine)].filter(Boolean)
  const ledger = { memories: [], acts: [{ kind: 'sex' as const, chars: [key], inPublic: false }], [field]: [row_] } as never
  return { before: { ...game(), sceneLog: texts.map(text => ({ speaker: '', text })), pendingLines: [] }, ledger, closingCast: [ann] }
}

it('records a text off a loaded save, and settles as the report read back into the scene said', () => {
  pregnant()
  const date = firstDay(day => readyToTell(ann, lover(), day))
  useGameStore.setState({ date, time: 0 })
  afterReachOut({ charId: 'ann', character: ann, reply: { [`${toldField}_ann`]: true } })
  expect(expecting('ann', date)!.stage).toBe('told')

  relationships.set({ ...relationships.read(), pregnancies: {}, told: {}, habit: 'condoms' })
  const quiet = scene({ condom: 'unclear', kind: 'unclear' })
  const report = slotStatusLines({ nextSlot: 82, ...quiet })
  expect(report[0].text).toContain('2 left')
  slotSettled({ ...quiet, before: { ...quiet.before, sceneLog: [...quiet.before.sceneLog, ...report] } }, spendPackage)
  expect(relationships.read().classic).toBe(2)
})

it('reports what settling then does, spending nothing itself', () => {
  relationships.set({ ...relationships.read(), pills: { ann: false } })
  const worn = scene({ condom: 'classic', condomLine: 'You roll on one of your classic condoms.' })
  const report = () => slotStatusLines({ nextSlot: 82, ...worn }).map(line => line.text)
  expect(report()).toEqual(report())
  expect(report()[0]).toContain('2 left')
  expect(game().inventory[0].count).toBe(1)
  slotSettled(worn, spendPackage)
  expect(relationships.read()).toMatchObject({ classic: 2, chances: [] })
})

it('counts a condom that broke as none, and still spends it', () => {
  relationships.set({ ...relationships.read(), pills: { ann: false } })
  const broke = scene({ condom: 'classic', broke: true, condomLine: 'You roll on one of your classic condoms.' })
  const shown = scene({ condom: 'classic', broke: true, condomLine: 'You roll on one of your classic condoms.' })
  // A break nobody sees is none, and the wrapper tearing is not one.
  shown.before.sceneLog.push(...['You tear the wrapper of the condom.', 'You rip a condom open with your teeth.', 'The torn foil lands on the floor.'].map(text => ({ speaker: '', text })))
  expect(slotStatusLines({ nextSlot: 82, ...shown })[0].text).not.toContain('broke')
  broke.before.sceneLog.push({ speaker: '', text: 'The condom breaks.' })
  expect(slotStatusLines({ nextSlot: 82, ...broke })[0].text).toContain('broke')
  slotSettled(broke, spendPackage)
  expect(relationships.read().outcomes.ann).toMatchObject({ condom: 'classic', broke: true })
  expect(relationships.read().classic).toBe(2)
  expect(relationships.read().chances).toHaveLength(1)
})

it('says of her pills only what she has told him', () => {
  relationships.set({ ...relationships.read(), pills: { ann: true } })
  const bare = scene({ condom: 'none', condomLine: 'You use no condom.' })
  const line = () => slotStatusLines({ nextSlot: 82, ...bare })[0]
  expect(line().status?.polarity).toBe('negative')
  relationships.set({ ...relationships.read(), sharedPills: { ann: true } })
  expect(line().status?.polarity).toBe('positive')
})

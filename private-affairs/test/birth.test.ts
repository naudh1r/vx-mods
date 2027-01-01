import { beforeEach, expect, it, vi } from 'vitest'
import { askBirth, atHospital, babyOf, birthLines, birthReport, birthRow, birthRules, birthTexts, hospitalStay, keepBirths, laborOf, nameBaby, photoRule, properName, saidBirth, settleBirths, unnamed } from '../src/birth'
import { askBills } from '../src/bills'
import { useGameStore } from '@game/src/renderer/stores/gameStore'
import { expose, reader } from '../src/conception'
import { relationships } from '../src/preferences'
import { stage } from '../src/stage'

const now = vi.hoisted(() => ({ date: 0, time: 0, cast: [] as string[], sick: false, remembers: [] as string[], quiet: [] as unknown[] }))
vi.mock('@vx/modkit/renderer', async () => ({
  ...await import('@game/packages/modkit/src/renderer/saveField'), ...await import('@game/packages/modkit/src/renderer/sceneField'),
  modIsOn: () => true, clock: () => ({ date: now.date, time: now.time, season: 'fall' }), gameFacts: () => ({ playthroughId: 'x', readerPronouns: 'he' }), formatShortGameDate: String,
  character: (charId: string) => ({ charId, firstName: charId, lastName: 'Vale', gender: 'female', baseAppearance: ['1girl', 'pink_hair', 'red_eyes'] }),
  characterInfo: () => ({ nameKnown: true, flags: { hadSex: true, gaveContactInfo: true, blocked: false } }), rosterIds: () => [], conversation: () => undefined,
  charCommitment: () => null, readerCommitment: () => null, readerSick: () => now.sick, addMemory: (_: string, _who: string, { type }: { type: string }) => now.remembers.push(type),
  leaveCampus: (_: string, _who: string, { quiet }: { quiet?: boolean }) => { now.quiet.push(quiet); return { ok: true, data: null } },
  scene: () => now.cast.length ? { cast: now.cast, lines: [], created: false, replay: false } : null
}))

const put = (mark: string, stand: 'heart' | 'seen' | 'over' = 'seen', since = -200) => relationships.set({ ...relationships.read(), babies: {}, pregnancies: { ann: { since, paused: 0, by: reader, day: 14, mark } }, told: { ann: '2/13' }, away: { ann: { last: -87, stand, moved: 'out' } } })
const labor = () => laborOf('ann', relationships.read())!
/** A pregnancy whose baby comes fast, or not. */
const roll = (fast: boolean, stand?: 'heart' | 'over') => { for (let i = 0; ; i++) { put(`m${i}`, stand); if (labor().fast === fast) return labor() } }
const at = (slot: number, cast: string[] = []) => { now.date = Math.floor(slot / 2); now.time = slot % 2; now.cast = cast }
const texts = (slot: number) => birthTexts(Math.floor(slot / 2), slot % 2)
/** Lives through a half-day, `cast` being who it is spent with, and answers how many write as the next one opens. */
function live(slot: number, cast: string[] = [], ledger: object | null = null) {
  at(slot, cast)
  const next = texts(slot + 1).length
  settleBirths({ before: { date: now.date, time: now.time, cast, classes: {}, playerSchedule: {}, calendar: { season: 'fall' } }, ledger } as never)
  at(slot + 1)
  return next
}
beforeEach(() => { useGameStore.setState({ playthroughId: 'x' }); stage.set({ item: null }); Object.assign(now, { sick: false, remembers: [], quiet: [] }) })

it('comes within five days of the due date, now and then fast, and never moves', () => {
  let fast = 0
  for (let i = 0; i < 200; i++) {
    put(`m${i}`)
    const one = labor()
    expect(Math.abs(Math.floor(one.start / 2) - 66)).toBeLessThanOrEqual(5)
    expect([one.end - one.start, labor()]).toEqual([one.fast ? 0 : 1, one])
    if (one.fast) fast++
  }
  expect(fast / 200).toBeGreaterThan(0.17)
  expect(fast / 200).toBeLessThan(0.33)
})

it('waits two landings for the reader where it goes slowly, and one where it does not', () => {
  for (const fast of [true, false]) {
    const { start, end } = roll(fast)
    expect(live(start - 2)).toBe(0)
    expect(live(start - 1)).toBe(1)
    expect([birthRow({ date: now.date, time: now.time }).length, hospitalStay('ann', start, relationships.read())?.from, atHospital('ann', now.date, relationships.read())]).toEqual([1, now.date, true])
    if (!fast) expect([live(start), birthRow({ date: now.date, time: now.time }).length]).toEqual([1, 1])
    expect(birthLines(['ann'], now.date, now.time)).toBeDefined()
    live(end, ['ann'], { privateAffairsBabyName: 'June' })
    expect(babyOf('ann')).toMatchObject({ came: 'there', name: 'June', knows: true })
    expect([relationships.read().pregnancies, relationships.read().away.ann.stand, now.remembers.at(-1), birthRow({ date: now.date, time: now.time })]).toEqual([{}, 'heart', 'loved', []])
  }
})

it('lets whoever missed it come after, and remembers whoever never does', () => {
  const { end } = roll(true)
  expect([live(end), texts(end + 1).length]).toEqual([1, 1])
  expect([babyOf('ann')?.came, now.remembers]).toEqual(['missed', ['disliked']])
  saidBirth('ann', { privateAffairsBabyName: 'Max' })
  expect([babyOf('ann'), texts(end + 1).length, birthRow({ date: now.date, time: now.time }).length]).toMatchObject([{ said: true }, 0, 1])
  // Only the reader names it.
  expect([babyOf('ann')?.name, unnamed(relationships.read())]).toEqual([undefined, ['ann']])
  const missed = relationships.read()
  live(end + 1, ['ann'])
  expect([babyOf('ann')?.came, now.remembers.at(-1)]).toEqual(['late', 'liked'])
  relationships.set(missed)
  live(end + 1); live(end + 2)
  expect([babyOf('ann')?.came, now.remembers.at(-1), birthRow({ date: now.date, time: now.time })]).toEqual(['never', 'hated', []])
  // A cold is nobody's fault.
  now.remembers = []
  now.sick = true
  const again = roll(true).end
  live(again); live(again + 1); live(again + 2)
  expect(now.remembers).toEqual([])
})

it('asks nobody who has been let go of, and has them hear of it once', () => {
  const { start, end } = roll(true, 'over')
  live(start - 1)
  expect(birthRow({ date: now.date, time: now.time })).toEqual([])
  live(end)
  expect([babyOf('ann')?.came, now.remembers, now.quiet, texts(end + 1).length]).toEqual(['away', [], [false], 1])
  saidBirth('ann', {})
  expect([now.quiet, texts(end + 1).length]).toEqual([[false, true], 0])
})

it('has the reader there for one that came over a break', () => {
  put('x', 'seen', -300)
  at(0)
  keepBirths(0, 0)
  expect([babyOf('ann')?.came, babyOf('ann')!.on < 0, texts(0).length]).toEqual(['break', true, 1])
})

it('asks after a name until there is one, and lets no other begin for six weeks', () => {
  const { end } = roll(true)
  live(end, ['ann'], { privateAffairsBabyName: 'the baby' })
  expect(babyOf('ann')?.name).toBeUndefined()
  const request = { user: '', schema: { schema: { properties: {}, required: [] } } } as never
  at(end + 9, ['ann'])
  expect(Object.keys((askBirth(request).schema.schema as { properties: object }).properties)).toHaveLength(1)
  expose(end + 9, 'ann', reader, 50)
  expect(relationships.read().chances).toEqual([])
  expect(birthReport({ before: { date: now.date, time: now.time, cast: [] }, ledger: null } as never)).toEqual([])
})

it('keeps the baby off the feed and out of everything but an everyday picture its mother sends', () => {
  const { start, end } = roll(false)
  const text = (caption: string, charId = 'ann', spot: 'text' | 'post' = 'text') => photoRule({ spot, charId, caption })
  const scene = (slot: number) => photoRule({ spot: 'scene', date: Math.floor(slot / 2), time: (slot % 2) as 0 | 1, cast: ['ann'] })
  at(start)
  expect([text('Her face'), text('Her face', 'bea'), scene(start), scene(start - 4)]).toEqual(['none', undefined, 'none', undefined])
  live(end, ['ann'])
  expect([scene(end), scene(end + 14)]).toEqual(['none', undefined])
  const look = babyOf('ann')!.look!
  expect(text('She holds the baby by the window')).toEqual({ with: 'family', look: `The baby has a wisp of ${look.hair} hair and ${look.eyes} eyes.` })
  expect(text('The baby alone: asleep in a crib')).toEqual({ with: 'child', look: `The baby has a wisp of ${look.hair} hair.` })
  relationships.set({ ...relationships.read(), pregnancies: { ann: { since: now.date, paused: 0, by: reader, day: 14, mark: 'next' } } })
  expect(text('She holds the baby by the window')).toMatchObject({ look: `The baby has a wisp of ${look.hair} hair and ${look.eyes} eyes.` })
  const kid = { ...babyOf('ann')!, name: 'Ann' }
  relationships.set({ ...relationships.read(), babies: { ann: [kid] } })
  for (const caption of ['My child', 'My little one', 'Holding ANN']) {
    expect(text(caption)).toMatchObject({ with: 'family' })
    expect(text(caption, 'ann', 'post')).toBe('none')
  }
  expect(text('Anniversary')).toBeUndefined()
  relationships.set({ ...relationships.read(), babies: { ann: [{ ...kid, on: now.date - 365 }] } })
  expect(text('Holding ann')).toBe('none')
  expect(text('In a baby blue dress')).toBeUndefined()
  expect([text('She holds the baby', 'bea'), text('She holds the baby', 'ann', 'post')]).toEqual(['none', 'none'])
})

it('sends the first picture of the baby right after the birth, once, and never while it is still coming', () => {
  for (const cast of [['ann'], []]) {
    const { start, end } = roll(true)
    at(start - 1)
    const [coming] = texts(start)
    expect(coming).toMatchObject({ labor: true })
    at(end, cast)
    const [first, ...others] = birthTexts(Math.floor((end + 1) / 2), (end + 1) % 2, { privateAffairsBabyName: 'June' })
    expect([first.photo, first.labor, others]).toEqual([true, undefined, []])
    if (cast.length) expect(first.about).toContain('June')
    expect(first.ward).toBe(true)
    // Her pregnancy is still on the save while this is asked.
    expect(birthRules(first)).not.toEqual(birthRules(coming))
    live(end, cast)
    saidBirth('ann', {})
    expect(texts(end + 5)).toEqual([])
  }
})

it('leaves the name to the reader, who has the last word on it, and one who was let go to herself', () => {
  live(roll(true).end, ['ann'], { privateAffairsBabyName: 'June' })
  expect([babyOf('ann')?.name, unnamed(relationships.read())]).toEqual(['June', ['ann']])
  nameBaby('ann', 'Mae')
  expect([babyOf('ann')?.name, unnamed(relationships.read())]).toEqual(['Mae', []])
  live(roll(true, 'over').end)
  saidBirth('ann', { privateAffairsBabyName: 'Rose' })
  expect([babyOf('ann')?.came, babyOf('ann')?.name, unnamed(relationships.read())]).toEqual(['away', 'Rose', []])
  expect([' mae  lee ', 'Jean-Luc', '', '42', 'x'.repeat(31)].map(properName)).toEqual(['Mae lee', 'Jean-Luc', undefined, undefined, undefined])
})

it('gives a name to the one baby it was said of', () => {
  put('a')
  const baby = { on: 40, came: 'there' as const, knows: true as const }
  relationships.set({ ...relationships.read(), pregnancies: {}, babies: { ann: [baby], bea: [baby] } })
  live(100, ['bea', 'ann'], { privateAffairsBabyName: 'June' })
  expect([babyOf('bea')?.name, babyOf('ann')?.name]).toEqual(['June', undefined])
})

it('bills whoever was at the birth or came after it, once, and nobody else', () => {
  const request = { user: '', schema: { name: 'x', schema: { type: 'object', properties: { spent: { type: 'integer', minimum: 0 } }, required: ['spent'] } } } as never
  const least = () => (askBills(request).schema.schema as { properties: { spent: { minimum: number } } }).properties.spent.minimum
  const { start, end } = roll(true)
  at(start - 1, ['ann'])
  expect(least()).toBe(0)
  at(start, ['bea'])
  expect(least()).toBe(0)
  at(start, ['ann'])
  expect(least()).toBe(1000)
  live(end)
  at(end + 1, ['ann'])
  expect(least()).toBe(1000)
  live(end + 1, ['ann'])
  at(end + 2, ['ann'])
  expect(least()).toBe(0)
  stage.set({ item: null, sick: true })
  expect(least()).toBe(40)
})

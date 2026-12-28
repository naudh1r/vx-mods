import { beforeEach, expect, it, vi } from 'vitest'
import { asksAlong, askedAlong, checkUpIn, checkUpLines } from '../src/checkups'
import { useGameStore } from '@game/src/renderer/stores/gameStore'
import { READER_SPEAKER } from '@shared/types'
import { reader } from '../src/conception'
import { relationships } from '../src/preferences'

const now = vi.hoisted(() => ({ date: 60, time: 1, plan: undefined as string[] | undefined, turns: 1, flags: { hadSex: true, blocked: false }, schedule: {} as Record<number, string> }))
vi.mock('@vx/modkit/renderer', async () => ({
  ...await import('@game/packages/modkit/src/renderer/saveField'), ...await import('@game/packages/modkit/src/renderer/sceneField'),
  conversation: () => undefined, rosterIds: () => ['ann'],
  clock: () => ({ date: now.date, time: now.time, season: 'fall' }),
  gameFacts: () => ({ playthroughId: 'x', readerPronouns: 'he' }),
  character: (charId: string) => ({ charId, firstName: 'Ann', lastName: 'Vale', gender: 'female' }),
  characterInfo: () => ({ nameKnown: true, flags: now.flags, schedule: now.schedule, moodCycleOffset: 0 }),
  readerCommitment: () => now.plan ? { kind: 'plan', with: now.plan } : null,
  scene: () => ({ lines: Array.from({ length: now.turns }, () => ({ speaker: READER_SPEAKER, text: '' })) })
}))

// 63 is a Monday.
const evening = 62
const put = (what: 'register' | 'hide') => relationships.set({ ...relationships.read(), visits: {}, away: {}, cases: {}, pregnancies: { ann: { since: 20, paused: 0, by: reader } }, told: { ann: '2/13' }, decisions: { ann: { what, along: 30, known: true } } })
beforeEach(() => { useGameStore.setState({ playthroughId: 'x' }); Object.assign(now, { plan: undefined, schedule: {}, turns: 1 }); put('register') })

it('asks along to a check-up every four weeks, on a weekday morning both have free', () => {
  expect([asksAlong(evening, 1), asksAlong(evening, 0), asksAlong(60, 1), asksAlong(61, 1)]).toEqual(['ann', undefined, undefined, undefined])
  now.schedule = { 0: 'MATH1' }
  expect([asksAlong(evening, 1), asksAlong(evening + 1, 1)]).toEqual([undefined, 'ann'])
  now.schedule = {}
  now.plan = ['bea']
  expect(asksAlong(evening, 1)).toBeUndefined()
  now.plan = undefined
  expect(askedAlong('ann', evening, 1)).toBe(true)
  expect([asksAlong(evening + 1, 1), asksAlong(evening + 27, 1), asksAlong(evening + 28, 1)]).toEqual([undefined, undefined, 'ann'])
  put('hide')
  expect(asksAlong(evening, 1)).toBeUndefined()
})

it('plays a check-up only where the reader came for it', () => {
  askedAlong('ann', evening, 1)
  expect(checkUpIn(['ann'], evening + 1, 0)).toBeUndefined()
  now.plan = ['ann']
  expect([checkUpIn(['ann'], evening + 1, 0), checkUpIn(['ann'], evening + 1, 1), checkUpIn(['bea'], evening + 1, 0)]).toEqual(['ann', undefined, undefined])
  expect([1, 2, 3, 4].map(turns => { now.turns = turns; return checkUpLines(['ann'], evening + 1, 0).length })).toEqual([1, 1, 1, 0])
})

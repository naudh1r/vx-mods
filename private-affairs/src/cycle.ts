import { genderOf, seededRand, type Character, type CharInfo } from '@vx/modkit/shared'
import type { State } from './preferences'
import { id } from './mod'

export const cycleLength = 30

export function playerOffset(playthroughId: string): number {
  return Math.floor(seededRand(id + ':cycle:v1:' + playthroughId)() * cycleLength)
}

// Match moodIndexOf in the game, including the zero fallback for legacy NPC records.
export function indexOf(date: number, offset: number): number {
  return ((date + offset) % cycleLength + cycleLength) % cycleLength
}

// Fictional game balance per qualifying unprotected encounter. No rolls in this phase.
const bands = [
  [24, 'PMS', 'Very low', 1],
  [17, 'Post-ovulation', 'Very low', 2],
  [16, 'Post-ovulation', 'Moderate', 10],
  [15, 'Ovulation', 'Very high', 60],
  [13, 'Follicular', 'High', 40],
  [10, 'Follicular', 'Moderate', 15],
  [5, 'Follicular', 'Low', 5],
  [1, 'Menstruation', 'Very low', 2],
] as const

export function cycleAt(date: number, offset: number) {
  const day = indexOf(date, offset) + 1
  const [, phase, likelihood, percent] = bands.find(([start]) => day >= start)!
  return { day, phase, likelihood, percent, ovulation: indexOf(15, -day), period: cycleLength + 1 - day }
}

// Most periods come on the day. One missing for longer than these is worth a test, and proves nothing.
const punctual = [0.7, 0.8, 0.88, 0.94, 0.98]

/** How many days late the period due on `start` comes. */
export function delayOf(run: string, term: number, start: number): number {
  const roll = seededRand(`${id}:period:v1:${run}:${term}:${start}`)()
  return punctual.filter(limit => roll >= limit).length
}

/** The same for an NPC, each on dates of her own. */
export const npcDelayOf = (run: string, charId: string, term: number, start: number) => delayOf(`${run}:${charId}`, term, start)

export type OwnCycle = Omit<ReturnType<typeof cycleAt>, 'percent'> & { late?: number }

/** A cycle on its `day`, the period that opened it having come `delay` days late. */
export function cycleSeen(day: number, delay: number): OwnCycle {
  const base = cycleAt(Math.min(Math.max(day, 1), cycleLength) - 1, 0)
  if (day > cycleLength) return { ...base, day, late: day - cycleLength - 1 }
  if (day <= delay) return { ...base, day: cycleLength + day, late: day - 1 }
  return day <= delay + 4 ? { ...base, phase: 'Menstruation', likelihood: 'Very low' } : base
}

/** The reader's cycle as she can see it, which a pregnancy she has not found shows only as a late period. */
export function ownCycle(date: number, run: string, state: Pick<State, 'offset' | 'term' | 'pregnancies'>): OwnCycle {
  const offset = state.offset ?? playerOffset(run)
  const pregnancy = state.pregnancies['@reader']
  // With no period since, the days run on from the last one, and none are counted over a break.
  const anchor = pregnancy ? pregnancy.since : date
  const start = anchor - indexOf(anchor, offset)
  const day = date - start - (pregnancy?.paused ?? 0) + 1
  return cycleSeen(day, delayOf(run, state.term, start))
}

export function npcCycle(npc: Character, info: CharInfo | undefined, date: number) {
  if (!info || genderOf(npc) !== 'female') return undefined
  return cycleAt(date, info.moodCycleOffset ?? 0)
}

export const cycleTopic = /\b(?:periods?|menstrua\w*|ovulat\w*|cycles?|pms|fertil\w*|trackers?|safe (?:days?|today)|dangerous days?|time of the month)\b/i
export const cycleField = 'privateAffairsCycleShared'

export function cycleContext(npc: Character, cycle: OwnCycle): string {
  return `Private context for ${npc.firstName}: ${cycle.late === undefined ? `day ${cycle.day} of a 30-day cycle, ${cycle.phase}`
    : cycle.late ? `her period is ${cycle.late} ${cycle.late === 1 ? 'day' : 'days'} late` : 'her period is due today'}. Do not volunteer timing. If the reader asks, she either tells them truthfully or clearly declines, whichever fits her and how close they are.`
}

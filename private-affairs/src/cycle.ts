import { genderOf, seededRand, type Character, type CharInfo } from '@vx/modkit/shared'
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
  [15, 'Ovulation', 'Very high', 30],
  [13, 'Follicular', 'High', 25],
  [10, 'Follicular', 'Moderate', 15],
  [5, 'Follicular', 'Low', 5],
  [1, 'Menstruation', 'Very low', 2],
] as const

export function cycleAt(date: number, offset: number) {
  const day = indexOf(date, offset) + 1
  const [, phase, likelihood, percent] = bands.find(([start]) => day >= start)!
  return { day, phase, likelihood, percent, ovulation: indexOf(15, -day), period: cycleLength + 1 - day }
}

export function npcCycle(npc: Character, info: CharInfo | undefined, date: number) {
  if (!info || genderOf(npc) !== 'female') return undefined
  return cycleAt(date, info.moodCycleOffset ?? 0)
}

export const cycleTopic = /\b(?:periods?|menstrua\w*|ovulat\w*|cycle|pms|fertile window)\b/i
export const cycleField = 'privateAffairsCycleQuote'

export function cycleContext(npc: Character, cycle: ReturnType<typeof cycleAt>): string {
  return `Private context for ${npc.firstName}: day ${cycle.day} of a 30-day cycle, ${cycle.phase}. Do not volunteer timing or assume consent to share it.`
}

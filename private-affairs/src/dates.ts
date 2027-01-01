import { formatNumericGameDate } from '@vx/modkit/renderer'
import type { Season } from '@vx/modkit/shared'
import { longDate } from './letters'

type Now = { date: number; season: Season } | null | undefined

const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
/** The days a semester's calendar runs to, the end of finals included. */
const semester = 126

/** The day of this semester a kept month and day stand for, or undefined for one before it. */
export function dayOf(kept: string, now: Now): number | undefined {
  if (now) for (let date = Math.min(now.date, semester); date >= 0; date--) if (formatNumericGameDate(date, now.season) === kept) return date
  return undefined
}

/** A kept month and day as it is read: with its weekday this semester, and without one before it. */
export function writtenOut(kept: string, now: Now): string {
  const date = dayOf(kept, now)
  if (now && date !== undefined) return longDate(date, now.season)
  const [month, day] = kept.split('/').map(Number)
  return months[month - 1] && day ? `${months[month - 1]} ${day}` : kept
}

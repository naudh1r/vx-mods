import { character, characterInfo, formatShortGameDate, readerCommitment, type useClock } from '@vx/modkit/renderer'
import { babyOf, term } from './birth'
import { checkUpBooked } from './checkups'
import { expecting } from './expecting'
import { dinnerBooked } from './family'
import { hearingBooked } from './hearing'
import type { State } from './preferences'
import { lastSaturday } from './saturdays'

type Now = NonNullable<ReturnType<typeof useClock>>

// Both profiles keep the last disclosed state until a new disclosure replaces it.
export function sharedFamily(key: string, date: number, state: State) {
  const ending = state.endings[key]
  const before = ending?.knew && !ending.known ? ending.before : undefined
  const current = !ending && Object.hasOwn(state.told, key) ? expecting(key, date, state) : undefined
  const decision = state.decisions[key]
  const pregnancy = before
    ? { along: Math.max(0, date - before.since - before.paused), told: before.told, what: before.what }
    : current && { along: current.along, told: state.told[key], what: decision?.known ? decision.what : decision?.was }
  const child = babyOf(key, state)
  const baby = child?.knows && !child.adopted && (child.said || child.came === 'there' || child.came === 'late') ? child : undefined
  return { pregnancy, baby }
}

export function Progress({ along, now }: { along: number; now: Pick<Now, 'date' | 'season'> }) {
  const week = Math.floor(along / 7) + 1
  return <>
    <div className="pa-term" role="img" aria-label={`Week ${week} of ${term / 7}`}>
      <span style={{ width: `${Math.min(100, along / term * 100)}%` }} /><i style={{ left: `${13 * 7 / term * 100}%` }} /><i style={{ left: `${26 * 7 / term * 100}%` }} />
    </div>
    <div className="pa-scale">
      <b>{week <= 13 ? 'First' : week <= 26 ? 'Second' : 'Third'} trimester</b>
      <b>Due around {formatShortGameDate(now.date - along + term, now.season)}</b>
    </div>
  </>
}

type Booking = { date: number; time: number; title: string; people: readonly string[] }

// Use the same reservations as the calendar. A free Saturday alone is not a visit.
export function upcoming(now: Now, state: State) {
  const rows: Booking[] = []
  const hasCases = Object.keys(state.cases).length > 0
  const hasChecks = Object.keys(state.checks).length > 0
  const hasFamilies = Object.keys(state.families).length > 0
  for (let date = now.date; date < now.date + 14 && date <= 126; date++) {
    const saturday = date % 7 === 5 && date <= lastSaturday
    for (const time of [0, 1] as const) {
      if (date === now.date && time < now.time) continue
      const hearing = time === 0 && hasCases ? hearingBooked(date, time) : undefined
      const booking = hearing ?? (time === 0 && hasChecks ? checkUpBooked(date, time) : undefined)
        ?? (time === 1 && hasFamilies ? dinnerBooked(date, time) : undefined)
      if (booking) {
        const people = booking.with ?? []
        rows.push({ date, time, title: booking.title, people: hearing ? people.filter(key =>
          state.cases[key]?.letters.some(letter => letter.reader && letter.read)) : people })
      } else if (saturday) {
        const plan = readerCommitment(date, time)
        if (plan?.kind !== 'plan') continue
        const people = plan.with.filter(key => state.away[key] && date > state.away[key].last)
        if (people.length) rows.push({ date, time, people, title: 'Visit · ' + people.map(key =>
          characterInfo(key)?.nameKnown ? character(key)?.firstName : 'Name unknown').join(', ') })
      }
    }
  }
  return rows
}

export function BookingList({ rows, now }: { rows: Booking[]; now: Now }) {
  if (!rows.length) return null
  return <section className="pa-agenda">
    <h4 className="vu-contact-sub">Upcoming · Next 14 days</h4>
    {rows.map(row => <div key={row.date * 2 + row.time}>
      <b>{row.date === now.date ? 'Today' : formatShortGameDate(row.date, now.season)}</b>
      <div>{row.title}</div><small>{row.time ? 'Evening' : 'Morning'}</small>
    </div>)}
  </section>
}

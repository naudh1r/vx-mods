import { botSays, clock, gameFacts, type ModBackground, type ModHooks, type SlotSettled } from '@vx/modkit/renderer'
import { readerGenderOf } from '@vx/modkit/shared'
import day from './clinic/day.webp'
import dayRain from './clinic/day-rain.webp'
import night from './clinic/night.webp'
import nightRain from './clinic/night-rain.webp'
import { daysAlong, reader, slotOf } from './conception'
import { ownCycle } from './cycle'
import { id } from './mod'
import { relationships, type State } from './preferences'
import { queasy } from './sickness'

const pictures = { day, dayRain, night, nightRain }

export const clinic: ModBackground = { name: 'student_health', kind: 'interior', pictures }

const mentioned = /\b(?:student health|health cent(?:er|re)|clinic|infirmary|nurse|check-?ups?)\b/i

/** What a scene is told of the place once it comes up, or while it stands there. */
export function clinicLines(query: string, bg: string | null): string[] {
  if (bg !== clinic.name && !mentioned.test(query)) return []
  return [`Student Health is VU's small on-campus health center: a calm waiting room with green chairs, a front desk and an exam room behind it. Students go for colds, check-ups, contraception advice and tests. Visits are confidential, and staff never share them with professors or other students. Its background is "${clinic.name}".`]
}

// A blood test, so it finds one days before a home test is sure to.
const findable = 10
// The longest a cold shows once it stops incubating; the case itself is the game's.
const coldSlots = 14

const line = 'You wait on one of the green chairs until a nurse calls your name. A few questions and a small blood sample later, they promise to text you by tonight.'

/** What brings the reader in this morning: a queasy one this week, a late period or a cold. */
function reasons(date: number, state: State) {
  const { playthroughId, readerPronouns } = gameFacts()
  const own = readerGenderOf(readerPronouns) === 'female'
  const now = slotOf(date, 0)
  return {
    own,
    queasy: Array.from({ length: 7 }, (_, i) => date - i).some(one => one >= 0 && queasy(reader, one, state)),
    late: own && !state.known && !!playthroughId && !!ownCycle(date, playthroughId, state).late,
    cold: !!state.cold && now >= state.cold[0] && now <= state.cold[1]
  }
}

export const relaxRows: ModHooks['relaxRows'] = ({ date, time }) => {
  if (time !== 0 || !gameFacts().playthroughId) return []
  const why = reasons(date, relationships.read())
  if (!why.queasy && !why.late && !why.cold) return []
  return [{
    label: 'Go to Student Health',
    line,
    picture: pictures,
    onPick() {
      const now = clock()
      if (now) relationships.set({ ...relationships.read(), visit: slotOf(now.date, now.time) })
    }
  }]
}

/** The result of this morning's visit, and what it leaves her knowing. */
export function results(date: number, state: State): { lines: string[]; found: boolean } {
  const why = reasons(date, state)
  const along = why.own ? daysAlong(state, reader, date) : undefined
  if (along !== undefined && (state.known || along >= findable)) {
    const weeks = Math.floor(along / 7) + 1
    return { found: true, lines: state.known
      ? [`Thanks for coming in. Everything looks the way it should in week ${weeks}. Feeling sick in the morning is common and usually passes.`]
      : [`Thanks for coming in. Your test came back positive. You are pregnant, in week ${weeks}.`,
        'This stays between you and us. Take whatever time you need, and write to us here when you want to talk it through.'] }
  }
  // Said to anybody whose last risk is this recent, pregnant or not: neither can be told apart yet.
  const early = along !== undefined || (why.own && state.risk !== undefined && date - state.risk < findable)
  const lines = [
    ...(why.cold ? ['It’s a cold. Rest, drink plenty of water and give it a few days.'] : []),
    ...(early ? ['Your pregnancy test is negative, but it may be too early to tell. Come back in a week if your period hasn’t come.'] : []),
    ...(why.late && !early ? ['Your pregnancy test is negative. Periods can run a few days late for all sorts of reasons.'] : [])
  ]
  return { found: false, lines: ['Thanks for coming in.', ...(lines.length ? lines
    : ['Nothing to worry about. It was most likely something you ate, so take it easy today.'])] }
}

/** Texts the result once the morning is over. A visit whose slot never ended leaves nothing. */
export function settleVisit({ before }: SlotSettled) {
  const caught = before.readerCold
  const cold: State['cold'] = caught ? [caught.since + caught.incubation + 1, caught.since + caught.incubation + coldSlots] : undefined
  let state = relationships.read()
  if (String(cold) !== String(state.cold)) relationships.set(state = { ...state, cold })
  if (state.visit === undefined) return
  const { lines, found } = results(before.date, state)
  const now = state.visit === slotOf(before.date, before.time)
  relationships.set({ ...state, visit: undefined, ...(now && found ? { known: true } : {}) })
  if (now) botSays(id, lines)
}

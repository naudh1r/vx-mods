import { botSays, clock, formatNumericGameDate, gameFacts, type ModBackground, type ModHooks, type RelaxRow, type SlotSettled } from '@vx/modkit/renderer'
import { readerGenderOf } from '@vx/modkit/shared'
import day from './clinic/day.webp'
import dayRain from './clinic/day-rain.webp'
import exam from './clinic/exam.webp'
import night from './clinic/night.webp'
import nightRain from './clinic/night-rain.webp'
import { daysAlong, reader, slotOf } from './conception'
import { ownCycle } from './cycle'
import { checkupDue, finish, mayEnd } from './decide'
import { id } from './mod'
import { giveSample, sampleDue } from './proof'
import { foundOut, relationships, type State } from './preferences'
import { queasy } from './sickness'

const pictures = { day, dayRain, night, nightRain }

export const clinic: ModBackground = { name: 'student_health', kind: 'interior', pictures }
export const clinicExam: ModBackground = { name: 'student_health_exam_room', kind: 'interior', pictures: { day: exam } }

const mentioned = /\b(?:student health|health cent(?:er|re)|clinic|infirmary|nurse|check-?ups?)\b/i

/** What a scene is told of the place once it comes up, or while it stands there. */
export function clinicLines(query: string, bg: string | null): string[] {
  if (bg !== clinic.name && bg !== clinicExam.name && !mentioned.test(query)) return []
  return [`Student Health is VU's small on-campus health center: a calm waiting room with green chairs, a front desk and an exam room behind it. Students go for colds, check-ups, contraception advice and tests. Visits are confidential, and staff never share them with professors or other students. Its background is "${clinic.name}", and its exam room's "${clinicExam.name}".`]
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

const quietLine = 'A nurse calls your name before you have sat down for long. She stays with you the whole time, and by noon it is over.'
const checkupLine = 'You wait on one of the green chairs until a nurse calls your name. She checks your blood pressure, asks how you have been sleeping and writes it all down.'

const sampleLine = 'Dr. Marchetti runs a swab along the inside of your cheek and seals it in a tube with your name on it. She gives you a very long look. “About a week,” she says.'

export const relaxRows: ModHooks['relaxRows'] = ({ date, time }) => {
  if (time !== 0 || !gameFacts().playthroughId) return []
  const state = relationships.read()
  const why = reasons(date, state)
  const along = daysAlong(state, reader, date)
  const row = (visitFor: State['visitFor'], label: string, line: string, due?: string): RelaxRow => ({
    label,
    ...(due ? { due } : {}),
    line,
    picture: pictures,
    onPick() {
      const now = clock()
      if (now) relationships.set({ ...relationships.read(), visit: slotOf(now.date, now.time), visitFor })
    }
  })
  const tested = sampleDue(date, state)
  return [
    ...(tested === undefined ? [] : [{ label: 'Give your sample at Student Health', due: 'DNA TEST', line: sampleLine, picture: clinicExam.pictures,
      onPick() { const now = clock(); if (now) giveSample(tested, now.date) } }]),
    ...(state.appointment && along !== undefined && mayEnd(along) ? [row('end', 'Go to your appointment', quietLine, 'APPOINTMENT')] : []),
    ...(checkupDue(state, date) ? [row('checkup', 'Go to your check-up', checkupLine, 'CHECK-UP')]
      : why.queasy || why.late || why.cold ? [row(undefined, 'Go to Student Health', line)] : [])
  ]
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
  const now = state.visit === slotOf(before.date, before.time)
  if (now && state.visitFor === 'end' && state.known) {
    relationships.set({ ...state, visit: undefined, visitFor: undefined })
    finish(reader, formatNumericGameDate(before.date, before.calendar.season), before.date)
    botSays(id, ['Thank you for coming in today. Everything went as it should.',
      'Take it easy for a few days, and write to us if anything feels wrong. We’re here whenever you want to talk.'])
    return
  }
  const { lines, found } = results(before.date, state)
  // Any visit while registered is a check-up.
  const own = state.decisions[reader]
  const along = daysAlong(state, reader, before.date)
  const seen = now && own?.what === 'register' && along !== undefined
    ? { decisions: { ...state.decisions, [reader]: { ...own, seen: along, nagged: undefined } } } : {}
  relationships.set({ ...state, visit: undefined, visitFor: undefined, ...seen, ...(now && found && !state.known ? foundOut(state) : {}) })
  if (now) botSays(id, lines)
}

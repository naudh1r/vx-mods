import { character, characterInfo, formatShortGameDate, gameFacts, openPanel, type SlotSettled } from '@vx/modkit/renderer'
import { affectionFor, dispositionOf, seededRand, type Season } from '@vx/modkit/shared'
import { daysAlong, reader } from './conception'
import { hasNews, mayEnd } from './decide'
import { id } from './mod'
import { relationships, type Case, type Letter, type State } from './preferences'
import { calledFor, resultOn, stepTest, testGist, testParagraphs } from './proof'
import { isOut } from './rumors'

/** What the Dean's office does about a pregnancy campus talks of and nobody has registered. */

export const letterPanel = 'private-affairs-letter'
export const mailPanel = 'private-affairs-mail'

/** Days a letter gives to register, and days from the notice to the hearing. */
const grace = 7
const ahead = 3
/** Letters are out two mornings after what calls for them, so the opening of that day can tell of one. */
const post = 2
/** The last day of classes: a hearing that would fall later is never called. */
export const lastDay = 108
/** Days along from which registering is late. */
const lateFrom = 56
/** How many have to name the father before the office does. */
const namedBy = 3
/** The hours the office is shut, by the day of the semester, weekends aside. */
const shut: Record<Season, readonly (readonly [number, number])[]> = {
  spring: [[0, 0], [28, 28], [49, 53], [74, 74], [88, 88]],
  fall: [[0, 0], [21, 21], [98, 102]]
}

const has = (record: object, key: string) => Object.hasOwn(record, key)

/** The first day from `date` on which the office is open. */
export function officeDay(date: number, season: Season): number {
  let day = date
  while (day % 7 > 4 || shut[season].some(([from, to]) => day >= from && day <= to)) day++
  return day
}

/** The midterms, in which nobody is called away from an exam. Finals fall after the last hearing. */
const midterms: Record<Season, readonly [number, number]> = { spring: [42, 46], fall: [49, 53] }

/** The first day from `date` on which the Dean holds a hearing. */
export function hearingDay(date: number, season: Season): number {
  const [from, to] = midterms[season]
  const day = officeDay(date, season)
  return day >= from && day <= to ? officeDay(to + 1, season) : day
}

const weekdays = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']
export const longDate = (date: number, season: Season) => `${weekdays[date % 7]}, ${formatShortGameDate(date, season)}`

/** The latest letter that has arrived over `carrier`'s pregnancy. */
export function latest(carrier: string, date: number, state: State = relationships.read()): Letter | undefined {
  return has(state.cases, carrier) ? state.cases[carrier].letters.filter(({ on }) => on <= date).at(-1) : undefined
}

/** Whether a letter has opened registering again past week 8. */
export function mayRegisterLate(carrier: string, date: number, state: State = relationships.read()): boolean {
  return !state.cases[carrier]?.closed && !!latest(carrier, date, state) && date <= state.cases[carrier].until
}

/** Whether campus says who the father is, and she has told the reader herself. */
function named(carrier: string, state: State): boolean {
  return has(state.told, carrier) && Object.values(state.rumors[carrier]?.who ?? {}).filter(({ father }) => father).length >= namedBy
}

/** Each evening: a letter for what campus talks of, a second where the first was left, and nothing more once it is settled. */
export function settleCases({ before }: Pick<SlotSettled, 'before'>) {
  if (before.time !== 1) return
  const { date } = before
  const { season } = before.calendar
  const state = relationships.read()
  if (!Object.keys(state.cases).length && !Object.keys(state.pregnancies).some(carrier => isOut(carrier, state))) return
  const cases = { ...state.cases }
  const record = { ...state.record }
  for (const carrier of new Set([...Object.keys(cases), ...Object.keys(state.pregnancies)])) {
    const own = carrier === reader
    const old = has(cases, carrier) ? cases[carrier] : undefined
    const along = daysAlong(state, carrier, date)
    // No two hearings share a morning, so nobody answers for another's case.
    const taken = Object.entries(cases).flatMap(([other, one]) => other !== carrier ? calledFor(one) ?? [] : [])
    if (old?.test && !old.closed && has(state.pregnancies, carrier)) {
      cases[carrier] = stepTest(old, date, season, taken)
      continue
    }
    const registered = has(state.decisions, carrier) && state.decisions[carrier].what === 'register'
    if (registered || !has(state.pregnancies, carrier)) {
      if (old && !old.closed && registered && latest(carrier, date, state) && (along ?? 0) >= lateFrom) record[carrier] = true
      // One the morning's opening already tells of still comes, and what she has not told of keeps its letters.
      if (old?.letters.some(({ reader: sent, on }) => sent && (on === date + 1 || (on <= date && !own && hasNews(carrier, state))))) cases[carrier] = { ...old, closed: true }
      else delete cases[carrier]
      continue
    }
    if (old?.verdict) continue
    const held = old?.closed ? undefined : old
    if (!held) delete cases[carrier]
    const to = own || named(carrier, state) ? { reader: true as const } : {}
    if (!held) {
      if (!isOut(carrier, state) || (own && !state.known)) continue
      const on = officeDay(date + post, season)
      const until = officeDay(on + grace, season)
      if (hearingDay(officeDay(until + post, season) + ahead, season) > lastDay) continue
      cases[carrier] = { until, letters: [{ kind: 'warning', on, ...to }], ...((along ?? 0) + until - date >= lateFrom ? { late: true } : {}) }
    } else if (held.hearing === undefined && date >= held.until) {
      const on = officeDay(date + post, season)
      let hearing = hearingDay(on + ahead, season)
      while (taken.includes(hearing)) hearing = hearingDay(hearing + 1, season)
      if (hearing > lastDay) {
        delete cases[carrier]
        continue
      }
      cases[carrier] = { ...held, hearing, letters: [...held.letters, { kind: 'notice', on, ...to }] }
    }
  }
  relationships.set({ ...state, cases, record })
  for (const carrier of Object.keys(cases)) answerAlone(carrier, date)
}

/** What a letter moves her to on her own, once, a few days after it came. */
function answerAlone(carrier: string, date: number) {
  const state = relationships.read()
  const own = state.cases[carrier]
  const npc = carrier === reader ? undefined : character(carrier)
  const info = characterInfo(carrier)
  const along = daysAlong(state, carrier, date)
  if (!npc || !info || along === undefined || own.closed || own.verdict || own.answered || date < own.letters[0].on + 3 || date > own.until) return
  const feels = dispositionOf(affectionFor(info, date, npc))
  const chance = info.flags.isLover || feels === 'devoted' || feels === 'trusted' ? 0.7 : feels === 'friendly' ? 0.5 : 0.35
  const roll = seededRand(`${id}:letter:v1:${gameFacts().playthroughId}:${state.term}:${carrier}:${own.letters[0].on}`)()
  const what = roll < chance ? 'register' : roll > 0.9 && mayEnd(along + 1) ? 'end' : undefined
  const before = has(state.decisions, carrier) ? state.decisions[carrier] : undefined
  const was = before?.known ? before.what : before?.was
  relationships.set({ ...state, cases: { ...state.cases, [carrier]: { ...own, answered: true } },
    ...(what && before?.what !== 'end' ? { decisions: { ...state.decisions, [carrier]: { what, along, known: false, ...(was ? { was } : {}) } } } : {}) })
}

/** What the office has written, as somebody who has read it would put it. */
export function gist(carrier: string, letter: Letter, date: number, season: Season): string | undefined {
  const { until, hearing, late, closed, verdict } = relationships.read().cases[carrier]
  if (verdict) return `the hearing was ${hearing! < 0 ? 'last semester' : `on ${longDate(hearing!, season)}`}, and the Dean decided that she has to leave the university. ${has(relationships.read().away, carrier) ? `Her last day ${relationships.read().away[carrier].last < date ? 'was' : 'is'} ${relationships.read().away[carrier].last < 0 ? 'last semester' : longDate(relationships.read().away[carrier].last, season)}` : 'Her last day is not set yet'}`
  if (closed) return undefined
  if (relationships.read().cases[carrier].test) return testGist(relationships.read().cases[carrier], date, season)
  if (hearing !== undefined && date > hearing) return undefined
  if (letter.kind === 'warning' && date > until) return 'the time it gave to register the pregnancy has passed, and nothing more has been heard'
  return letter.kind === 'warning'
    ? `the pregnancy is not registered with Student Health, and unless it is by ${longDate(until, season)}, ${late ? 'which is accepted late and goes on her record' : 'which is still in time'}, there will be a hearing`
    : `it was not registered in time, and there is a hearing in the Dean's office on ${longDate(hearing!, season)} at 10 in the morning, which may end in expulsion`
}

/** Every letter the reader has been sent and still has a use for, the newest last. */
export function lettersOf(date: number, state: State = relationships.read()): { carrier: string; at: number; letter: Letter; own: Case }[] {
  return Object.entries(state.cases).flatMap(([carrier, own]) => own.verdict ? [] :
    own.letters.flatMap((letter, at) => letter.reader && letter.on <= date ? [{ carrier, at, letter, own }] : []))
    .sort((a, b) => a.letter.on - b.letter.on)
}

export const letterId = (carrier: string, at: number) => `${carrier}:${at}`
export const letterBy = (arg: string | undefined, date: number, state: State) => lettersOf(date, state).find(({ carrier, at }) => letterId(carrier, at) === arg)

function markRead(carrier: string, at: number) {
  const state = relationships.read()
  const own = state.cases[carrier]
  if (own.letters[at].read) return
  relationships.set({ ...state, cases: { ...state.cases, [carrier]: { ...own, letters: own.letters.map((one, i) => i === at ? { ...one, read: true } : one) } } })
}

/** Whether a letter is still about something, or as far as the reader can tell. */
export const stands = ({ carrier, own }: { carrier: string; own: Case }, state: State = relationships.read()): boolean =>
  !own.closed || (carrier !== reader && hasNews(carrier, state))

/** Opens a letter over whatever stands, which is reading it. */
export function openLetter(carrier: string, at: number) {
  if (openPanel(letterPanel, letterId(carrier, at))) markRead(carrier, at)
}

type Mail = { carrier: string; at: number; letter: Letter; own: Case }
/** The newest letter over each pregnancy, the latest first: what the envelope on the landing holds. */
export function mail(date: number, state: State = relationships.read()): Mail[] {
  return Object.values(Object.fromEntries(lettersOf(date, state).map(one => [one.carrier, one]))).sort((a, b) => b.letter.on - a.letter.on)
}

/** Whom a letter is about, which the letter itself leaves out as it may be shown around. */
export const aboutWhom = (carrier: string) => carrier === reader ? 'About you' : `About ${character(carrier)?.firstName ?? 'somebody'}`

/** What a letter comes down to, in a line. */
export function inShort({ carrier, letter, own }: Mail, season: Season): string {
  if (!letter.read) return 'You haven’t opened it yet.'
  if (!stands({ carrier, own })) return 'This has been settled.'
  return letter.kind === 'warning' ? `Register by ${longDate(own.until, season)}.`
    : letter.kind === 'test' ? own.test!.refused ? 'You gave no sample.' : own.test!.given === undefined ? `Give your sample by ${longDate(own.test!.by, season)}.` : `The result comes on ${longDate(resultOn(own.test!.given, season), season)}.`
    : letter.kind === 'result' ? `Second hearing on ${longDate(own.test!.hearing!, season)} at 10:00 a.m.` : `Hearing on ${longDate(own.hearing!, season)} at 10:00 a.m.`
}

/** What a letter says, a paragraph each. It never says whose pregnancy it is. */
export function paragraphs(carrier: string, letter: Letter, own: Case, season: Season): string[] {
  if (letter.kind === 'test' || letter.kind === 'result') return testParagraphs(letter, own, season)
  const mine = carrier === reader
  const until = longDate(own.until, season)
  if (letter.kind === 'warning') {
    return [
      `This office has learned of a pregnancy that has not been registered with Student Health. ${mine ? 'We have reason to believe it is yours.' : 'You have been named as the father.'}`,
      `The university asks every pregnant student to register by the eighth week. ${own.late ? `We will accept a late registration until ${until}. It will be noted on ${mine ? 'your' : 'her'} record.` : `We ask that this one is registered by ${until}.`}`,
      mine ? 'Student Health can register you in a few minutes. What you tell them there stays with them.'
        : 'The student has been written to as well. The decision is hers to make, but we ask you to talk to her.',
      `If the pregnancy has not been registered by then, ${mine ? 'you' : 'you both'} will be asked to attend a hearing.`
    ]
  }
  return [
    mine ? `We wrote to you about a pregnancy that had not been registered with Student Health. We asked you to register by ${until}. Our records show that you have not.`
      : 'This office has learned of a pregnancy that has not been registered with Student Health. You have been named as the father. Our records show that the time to register has passed.',
    `You are required to attend a hearing on ${longDate(own.hearing!, season)} at 10:00 a.m. in my office. You may explain yourself there, and you may bring one person to speak for you.`,
    'If you do not attend, a decision will be made without you. That decision may include expulsion.'
  ]
}

/** The newest letter the reader has opened, which is the one there is to show. */
export function shownLetter(date: number, state: State = relationships.read()) {
  return lettersOf(date, state).findLast(({ letter }) => letter.read)
}

/** Keeps whom a letter was shown to. */
export function fileShown(shown: readonly { who: string; which: string }[]) {
  const state = relationships.read()
  const cases = Object.fromEntries(Object.entries(state.cases).map(([carrier, own]) => [carrier, { ...own, letters: own.letters.map((letter, at) => {
    const more = shown.filter(({ who, which }) => which === letterId(carrier, at) && !letter.seen?.includes(who)).map(({ who }) => who)
    return more.length ? { ...letter, seen: [...new Set([...letter.seen ?? [], ...more])] } : letter
  }) }]))
  relationships.set({ ...state, cases })
}

/** What a scene is told as the reader shows the letter to somebody. */
export function letterLine(date: number, season: Season): string {
  const shown = shownLetter(date)
  if (!shown) return ''
  return `For this reply only, the reader shows a letter from the Office of the Dean of Students unless their latest action contradicts this. It is addressed to the reader and reads: "${paragraphs(shown.carrier, shown.letter, shown.own, season).join(' ')}" Whoever is shown it now knows what it says, and it names nobody else.`
}

/** What the opening of the day a letter comes tells of it, still closed. */
export function letterBlock(date: number, time: number): string {
  return time === 0 && lettersOf(date).some(({ letter }) => letter.on === date) ? 'LETTER\nA letter from the Office of the Dean of Students has come for the reader, slid under the door this morning. The reader has only just picked it up and not opened it yet. Make it the last line of the narration. Never say or guess what is in it.\n\n' : ''
}

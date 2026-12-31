import { addMemory, character, characterInfo, clock, conversation, readerCommitment, readerSick, scene, startStagedScene, type ReaderAppointment, type RelaxRow, type SlotReport, type SlotSettled } from '@vx/modkit/renderer'
import { READER_SPEAKER, type SceneLine, type StructuredRequest } from '@vx/modkit/shared'
import { clinic, clinicExam } from './clinic'
import { daysAlong } from './conception'
import { busyWith, expecting } from './expecting'
import { hearingDay, longDate } from './letters'
import { sexAtCheckUp } from './sex'
import { id } from './mod'
import { pace, turnsIn, unhurried } from './pace'
import { relationships, type Checks, type State } from './preferences'
import { calledFor, sampleDue } from './proof'
import { waiting } from './saturdays'
import { stage } from './stage'

/**
 * Check-ups at Student Health of whoever carries the reader's child and is still at the university:
 * the mornings they are on, which the reader has to keep as they do a shift, and what missing one costs.
 */

/** Days from one check-up to the next, give or take three for a better morning. */
export const checkEvery = 14
const give = 3
/** Days between registering and the first. */
const ahead = 3
/** Missed ones it takes for her to be done with the reader. */
export const strikesOut = 3
/** Days a lover who is still there after that takes to have the reader along again. */
const relents = 7
// From when the finals fill everybody's mornings.
const lastMorning = 112
/** The days she may have gone away on, the Saturday they leave to the Sunday they are back. */
const springBreak = [47, 55] as const

const has = (record: object, key: string) => Object.hasOwn(record, key)
const nameOf = (charId: string) => character(charId)?.firstName ?? 'Somebody'
const nth = ['', 'first', 'second', 'third']
export const doctor = 'Dr. Marchetti, a careful, soft-spoken woman in her forties who goes by the book, never speaks of another patient and lets a long look say the rest'

const own = (charId: string, state: State): Checks => has(state.checks, charId) ? state.checks[charId] : {}
function put(charId: string, checks: Checks, more: Partial<State> = {}) {
  const state = relationships.read()
  relationships.set({ ...state, ...more, checks: { ...state.checks, [charId]: checks } })
}

/** Whether she has registered, and both she and the reader know where the other stands. */
function registered(charId: string, date: number, state: State): boolean {
  const decision = has(state.decisions, charId) ? state.decisions[charId] : undefined
  const info = characterInfo(charId)
  return decision?.what === 'register' && decision.known && !has(state.away, charId) && expecting(charId, date, state)?.stage === 'told'
    && !!info?.nameKnown && !info.flags.blocked
}

/** The day of her next check-up, counted from `date`, where one is set. */
export function nextCheckUp(charId: string, date: number, state: State = relationships.read()): number | undefined {
  const { next } = own(charId, state)
  const along = next === undefined || !registered(charId, date, state) ? undefined : daysAlong(state, charId, date)
  return along === undefined ? undefined : date - along + next!
}

/** Whose check-up is on `on`, as things stand on `date`. */
const whoseOn = (on: number, date: number, state: State): string | undefined =>
  Object.keys(state.checks).find(charId => nextCheckUp(charId, date, state) === on)

/** Whether the reader is wanted elsewhere on a morning, by the Dean, for a sample or by whoever lives out of town. */
const taken = (on: number, state: State) =>
  sampleDue(on, state) !== undefined || Object.values(state.cases).some(one => calledFor(one) === on) || waiting(on, state).length > 0

/** What a check-up on the morning of `on` costs the two, the lower the better, or undefined where there can be none. */
function cost(charId: string, on: number, state: State): number | undefined {
  const now = clock()
  const saturday = on % 7 === 5
  if (!now || on >= lastMorning || (now.season === 'spring' && on >= springBreak[0] && on < springBreak[1]) || taken(on, state) || (!saturday && hearingDay(on, now.season) !== on)) return undefined
  const info = characterInfo(charId)
  const slot = on % 7 * 2
  const hers = !!(info?.schedule as Record<number, unknown> | undefined)?.[slot] || !!info?.job?.shifts.some(shift => shift === slot)
  const reader = readerCommitment(on, 0)
  // A class can be missed. A shift and a plan with somebody else are not hers to ask for.
  if (reader && reader.kind !== 'class') return undefined
  if (saturday) return hers || reader ? undefined : 1
  return reader ? hers ? 4 : 2 : hers ? 3 : 0
}

/** The morning her next check-up goes on: of the week around when it is due, the one that costs least, and of those the nearest. */
function pick(charId: string, date: number, state: State): number | undefined {
  const along = daysAlong(state, charId, date)!
  const last = has(state.visits, charId) ? date - along + state.visits[charId] : undefined
  const due = last === undefined ? date + ahead : last + checkEvery
  const from = last === undefined ? due : Math.max(date + 2, due - give)
  const others = Object.keys(state.checks).filter(one => one !== charId).map(one => nextCheckUp(one, date, state))
  return Array.from({ length: 7 }, (_, i) => from + i)
    .flatMap(on => { const costs = others.includes(on) ? undefined : cost(charId, on, state); return costs === undefined ? [] : [{ on, costs }] })
    .sort((a, b) => a.costs - b.costs || Math.abs(a.on - due) - Math.abs(b.on - due))[0]?.on
}

/** Sets a morning for everybody who has none, and another where the reader has come to be wanted elsewhere on it. */
export function keepCheckUps(date: number, time: number) {
  for (const charId of Object.keys(relationships.read().decisions)) {
    const state = relationships.read()
    if (!registered(charId, date, state)) continue
    // The two have settled that the reader is no part of it.
    if (state.partings[charId]) {
      if (has(state.checks, charId)) relationships.set({ ...state, checks: Object.fromEntries(Object.entries(state.checks).filter(([one]) => one !== charId)) })
      continue
    }
    const along = daysAlong(state, charId, date)!
    const checks = own(charId, state)
    if (checks.over !== undefined) {
      if (!characterInfo(charId)?.flags.isLover || along < checks.over + relents) continue
      const { over: _over, ...rest } = checks
      put(charId, { ...rest, strikes: strikesOut - 1 })
      continue
    }
    // A save from before they were set ahead holds the one she has asked the reader along to.
    const asked = checks.next === undefined && has(state.visits, charId) && (state.visits[charId] > along || (time === 0 && state.visits[charId] === along)) ? state.visits[charId] : undefined
    const next = checks.next ?? asked
    const on = next === undefined ? undefined : date - along + next
    if (next !== undefined && (next > along || (next === along && time === 0)) && !taken(on!, state)) {
      if (asked !== undefined) put(charId, { ...checks, next: asked })
      continue
    }
    const set = pick(charId, date, asked === undefined ? state : { ...state, visits: Object.fromEntries(Object.entries(state.visits).filter(([one]) => one !== charId)) })
    if (set === undefined && checks.next === undefined) continue
    const { next: _next, ...rest } = checks
    put(charId, set === undefined ? rest : { ...rest, next: along + set - date })
  }
}

/** What the reader's own calendar holds of them. */
export function checkUpBooked(on: number, time: number): ReaderAppointment | undefined {
  const now = clock()
  const charId = now && time === 0 && on >= now.date ? whoseOn(on, now.date, relationships.read()) : undefined
  return charId === undefined ? undefined
    : { title: `Check-up with ${nameOf(charId)}`, text: `${nameOf(charId)} has a check-up for the baby at Student Health and wants you there.`, with: [charId] }
}

/** The way there, on the landing of its morning. */
export function checkUpRow({ date, time }: { date: number; time: number }): RelaxRow[] {
  const charId = time === 0 ? whoseOn(date, date, relationships.read()) : undefined
  if (charId === undefined) return []
  const name = nameOf(charId)
  return [{
    label: `Go to ${name}’s check-up`, due: 'CHECK-UP', opens: true,
    onPick: () => {
      startStagedScene(id, [charId], `I go to Student Health with ${name} for her check-up.`, () => { stage.set({ item: null, checkup: charId }) },
        () => { const now = clock(); return now?.time === 0 && nextCheckUp(charId, now.date) === now.date })
        .catch(error => console.warn('[private-affairs] going to the check-up failed:', error))
    }
  }]
}

const topic = /\b(?:check[ -]?ups?|student health|clinic|doctor|appointments?|ultrasounds?|scans?)\b/i

/** Whose check-up the scene being played is: the reader went there for it, or has come to speak of it with her that morning. */
export function checkUpIn(cast: readonly string[], date: number, time: number, query = ''): string | undefined {
  const charId = time === 0 ? whoseOn(date, date, relationships.read()) : undefined
  if (charId === undefined || !cast.includes(charId)) return undefined
  if (stage.read().checkup === charId) return charId
  const said = (scene()?.lines ?? []).filter(line => line.speaker === READER_SPEAKER).map(line => line.text)
  return [...said, query].some(text => topic.test(text)) ? charId : undefined
}

const missedSoFar = (strikes: number) => strikes ? ` The reader has missed ${strikes === 1 ? 'one' : 'two'} of her check-ups, and she has not forgotten it.` : ''

/** What a scene on the morning of a check-up is told. */
export function checkUpLines(cast: readonly string[], date: number, time: number, query = ''): string[] {
  const state = relationships.read()
  const charId = time === 0 ? whoseOn(date, date, state) : undefined
  if (charId === undefined) return []
  const name = nameOf(charId)
  if (!cast.includes(charId)) return [`${name} is at Student Health this morning and nowhere else, so she does not turn up in this scene.`]
  const strikes = own(charId, state).strikes ?? 0
  if (checkUpIn(cast, date, time, query) === undefined) {
    return [`${name} has a check-up for the baby at Student Health this morning, and expects the reader to come along. The time is not hers to move.${missedSoFar(strikes)}`]
  }
  const others = cast.filter(one => one !== charId).map(nameOf).join(' and ')
  const arriving = stage.read().checkup === charId && !turnsIn()
  return [`${stage.read().checkup === charId ? `This scene is ${name}'s check-up for the pregnancy at Student Health. ${pace(`the reader and ${name} meet on the way or at the door and go in together`)}` : `${name} has her check-up for the pregnancy at Student Health this morning. ${unhurried}`} She is in week ${expecting(charId, date, state)!.week}, and the reader is the father. The waiting room is on the ${clinic.name} background.${others ? ` ${others} may not know what the visit is for, and nobody says it in front of anybody who does not.` : ''}${missedSoFar(strikes)}${arriving ? '' : ` The exam room, where the doctor sees her with the reader beside her, is on ${clinicExam.name}. The doctor is ${doctor}. Doctors have no character key, so narration tells what they do and quotes what they say. All is well, and the next check-up is in about two weeks. Nobody, the doctor included, names a due date, shows a birth or decides anything about the pregnancy. ${sexAtCheckUp(charId, date, state)}`}`]
}

const seenField = 'privateAffairsCheckedUp'
/** Asks the end of a scene that came to her check-up by some other way than the landing whether they went. */
export function askCheckUp(request: StructuredRequest): StructuredRequest {
  const now = clock()
  const view = scene()
  const charId = now && view && !view.created && !view.replay ? checkUpIn(view.cast, now.date, now.time) : undefined
  const { properties, required } = request.schema.schema
  if (charId === undefined || stage.read().checkup === charId || !properties || typeof properties !== 'object' || !Array.isArray(required)) return request
  return {
    ...request,
    user: `${request.user}\nFor ${seenField}, return true only if, in SCENE SO FAR, the reader was at Student Health with ${nameOf(charId)} for her check-up this morning. Talking of it or planning to go does not count. Otherwise return false.`,
    schema: { ...request.schema, schema: { ...request.schema.schema, properties: { ...properties, [seenField]: { type: 'boolean' } }, required: [...required, seenField] } }
  }
}

type Morning = { charId: string; how: 'came' | 'sick' | 'missed'; strikes: number }
/** What a morning that is over, or about to be, comes to for whoever had a check-up on it. */
export function morning(date: number, time: number, ledger: object | null | undefined, state: State): Morning | undefined {
  const charId = time === 0 ? whoseOn(date, date, state) : undefined
  if (charId === undefined) return undefined
  const { strikes = 0 } = own(charId, state)
  if (stage.read().checkup === charId || (ledger as Record<string, unknown> | null | undefined)?.[seenField] === true) return { charId, how: 'came', strikes: Math.max(0, strikes - 1) }
  // A cold excuses the reader as it does from a shift.
  return readerSick(date, 0) ? { charId, how: 'sick', strikes } : { charId, how: 'missed', strikes: strikes + 1 }
}

const status = (text: string, polarity?: 'positive' | 'negative'): SceneLine => ({ speaker: '', text, status: { marks: [], ...(polarity ? { polarity } : {}) } })
/** What the report of that morning says of it. */
export function checkUpReport({ before, ledger }: SlotReport): SceneLine[] {
  if (before.replaying || before.createdScene) return []
  const state = relationships.read()
  const now = morning(before.date, before.time, ledger, state)
  if (!now) return []
  const name = nameOf(now.charId)
  if (now.how === 'came') return own(now.charId, state).strikes ? [status(`You came to ${name}’s check-up this time.`, 'positive')] : []
  return [now.how === 'sick' ? status(`You were too sick to go to ${name}’s check-up. She won’t hold it against you.`)
    : status(`You missed ${name}’s check-up.`, 'negative')]
}

/** Files how the morning went, and sets the next one. */
export function settleCheckUps({ before, ledger }: Pick<SlotSettled, 'before' | 'ledger'>) {
  const { date, time } = before
  const state = relationships.read()
  const now = morning(date, time, ledger, state)
  if (now) {
    const { charId, how, strikes } = now
    const along = daysAlong(state, charId, date)!
    put(charId, {
      ...(strikes && strikes < strikesOut ? { strikes } : {}),
      ...(how === 'missed' ? { missed: along, ...(strikes >= strikesOut ? { over: along } : {}) } : {})
    }, { visits: { ...state.visits, [charId]: along } })
    if (how === 'missed') {
      addMemory(id, charId, { date, type: strikes > 1 ? 'hated' : 'disliked', desc: strikes >= strikesOut ? 'the reader missed yet another check-up for the baby, after she had said it would be the last time'
        : `the reader did not come to her check-up for the baby${strikes > 1 ? ' again' : ''}, and she sat there alone` })
    }
  }
  keepCheckUps(date, time === 0 ? 1 : time)
}

/** Whether she has written to the reader since the morning of `date`. */
const wroteSince = (charId: string, date: number) => !!conversation(charId)?.messages.some(message =>
  message.sender === 'contact' && message.date * 2 + message.time > date * 2)

/** Whoever still has to tell the reader what she thinks of a missed one on `date`, with how many that makes; the text for the evening is written while its morning is being settled. */
export function hurt(charId: string, date: number, time: number, ledger?: object | null, state: State = relationships.read()): number | undefined {
  const now = clock()
  if (now && now.date === date && now.time === 0 && time === 1) {
    const over = morning(date, 0, ledger, state)
    if (over?.charId === charId && over.how === 'missed') return over.strikes
  }
  const { missed, strikes = 0, over } = own(charId, state)
  const along = missed === undefined ? undefined : daysAlong(state, charId, date)
  if (along === undefined || along > missed! + 3 || wroteSince(charId, date - along + missed!)) return undefined
  return over === undefined ? strikes : strikesOut
}

const upset = (charId: string, count: number) => count >= strikesOut
  ? characterInfo(charId)?.flags.isLover ? 'She had told them that one more would be the last. She ends the relationship with the reader now, in so many words, and goes to her check-ups without them from here on'
    : 'She had told them that one more would be the last. She tells the reader that she goes to her check-ups without them from here on'
  : count === 2 ? 'She is angrier than the last time, and lets them know that one more would be the last' : 'She is hurt and angry, and says so in her own way'

/** Whoever texts the reader about a check-up as a slot opens: over one they missed, and the evening before the next. */
export function checkUpTexts(date: number, time: number, ledger: object | null | undefined): { charId: string; about: string }[] {
  const state = relationships.read()
  const over = Object.keys(state.checks).flatMap(charId => {
    const count = hurt(charId, date, time, ledger, state)
    return count ? [{ charId, about: `the check-up for the baby that the reader did not come to, the ${nth[count]} one they have missed. ${upset(charId, count)}` }] : []
  })
  const next = time === 1 ? whoseOn(date + 1, date, state) : undefined
  if (next === undefined || over.some(({ charId }) => charId === next)) return over
  const skips = busyWith(next, date + 1, 0)
  return [...over, { charId: next, about: `reminding the reader of her check-up for the baby at Student Health tomorrow morning, which the two have known of for a while${skips ? `. She is skipping ${skips} for it` : ''}` }]
}

/** What a chat with her is told of the last one, and of the next where it is near or comes up. */
export function checkUpNote(charId: string, date: number, time: number, text = ''): string[] {
  const state = relationships.read()
  const name = nameOf(charId)
  const { missed, over, strikes = 0 } = own(charId, state)
  const since = missed === undefined ? undefined : daysAlong(state, charId, date)! - missed
  const next = nextCheckUp(charId, date, state)
  const near = next !== undefined && (next === date ? time === 0 : next === date + 1)
  return [
    ...(since !== undefined && since >= 0 && since <= 3 ? [`${name} had a check-up for the baby at Student Health ${since ? 'the other day' : 'this morning'}, and the reader did not come. It is the ${nth[over === undefined ? strikes : strikesOut] || 'first'} one they have missed. ${over === undefined ? 'She has not got over it, and what the reader says now matters.' : 'She had said it would be the last, and she goes without them from here on.'}`] : []),
    ...(next !== undefined && next >= date && (near || topic.test(text)) ? [`${name}'s next check-up for the baby is ${next === date ? 'this morning' : next === date + 1 ? 'tomorrow morning' : `on ${longDate(next, clock()?.season ?? 'spring')}, in the morning`} at Student Health, with ${doctor.split(',')[0]}. The reader has it on their calendar and is expected there. The time is not hers to move, and it is an appointment, not a plan the two still have to make.`] : [])
  ]
}

/** Adds that to the request for her reply. */
export function noteCheckUp(request: StructuredRequest, charId: string, date: number, time: number, text: string): StructuredRequest {
  const note = checkUpNote(charId, date, time, text)
  return note.length ? { ...request, user: [request.user, ...note].join('\n') } : request
}

/** What the opening is told where she is texting about something else already, so that she says this as well. */
export function checkUpBlock(date: number, time: number, ledger: object | null | undefined, texting: readonly string[]): string {
  return texting.flatMap(charId => {
    const count = hurt(charId, date, time, ledger)
    return count ? [`MISSED CHECK-UP\nThe reader did not come to ${nameOf(charId)}'s check-up for the baby at Student Health, the ${nth[count]} one they have missed. ${upset(charId, count)}. She is texting this slot anyway, so that is what her text opens on, and whatever else it was for has to sound like it comes from somebody who feels that way.\n\n`] : []
  }).join('')
}

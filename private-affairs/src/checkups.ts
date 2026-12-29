import { character, characterInfo, clock, readerCommitment, scene } from '@vx/modkit/renderer'
import { charKeyOf, READER_SPEAKER, type StructuredRequest } from '@vx/modkit/shared'
import { clinic, clinicExam } from './clinic'
import { daysAlong } from './conception'
import { expecting } from './expecting'
import { relationships, type State } from './preferences'
import { calledFor, sampleDue } from './proof'

/** Check-ups at Student Health of whoever carries the reader's child and is still at the university. */

export const checkEvery = 28
// From when the finals fill everybody's mornings.
export const lastMorning = 112
const springBreak = [47, 55] as const

const nameOf = (charId: string) => character(charId)?.firstName ?? 'Somebody'
export const doctor = 'Dr. Marchetti, a careful, soft-spoken woman in her forties who goes by the book, never speaks of another patient and lets a long look say the rest'

/** Whether she has registered, and both she and the reader know where the other stands. */
function registered(charId: string, date: number, state: State): boolean {
  const own = Object.hasOwn(state.decisions, charId) ? state.decisions[charId] : undefined
  return own?.what === 'register' && own.known && !Object.hasOwn(state.away, charId) && expecting(charId, date, state)?.stage === 'told'
}

/** Whether her check-up is on `date`, once she has asked the reader along. */
export function checkUpOn(charId: string, date: number, state: State = relationships.read()): boolean {
  return Object.hasOwn(state.visits, charId) && state.visits[charId] === daysAlong(state, charId, date) && registered(charId, date, state)
}

/** Whether she has a class or a shift on a morning. */
function busy(charId: string, date: number): boolean {
  const info = characterInfo(charId)
  const slot = date % 7 * 2
  return !!(info?.schedule as Record<number, unknown> | undefined)?.[slot] || !!info?.job?.shifts.some(shift => shift === slot)
}

/** How many mornings she looks ahead for a better one. */
const week = 7

/** What a check-up on the morning of `date` costs: nothing, the reader's class, whatever she has then, or both. Undefined where there can be none. */
function cost(charId: string, date: number, state: State): number | undefined {
  if (date % 7 > 4 || date >= lastMorning) return undefined
  if (clock()?.season === 'spring' && date >= springBreak[0] && date < springBreak[1]) return undefined
  if (sampleDue(date, state) || Object.values(state.cases).some(own => calledFor(own) === date)) return undefined
  // A class can be missed. A shift and a plan with somebody else are not hers to ask for.
  const reader = readerCommitment(date, 0)
  return reader && reader.kind !== 'class' ? undefined : (reader ? 1 : 0) + (busy(charId, date) ? 2 : 0)
}

/** Who asks the reader along to a check-up tomorrow morning, where no other of the week costs the two less: one at a time, whoever has waited longest. */
export function asksAlong(date: number, time: number, state: State = relationships.read()): string | undefined {
  if (time !== 1) return undefined
  const next = date + 1
  const since = (charId: string) => (daysAlong(state, charId, next) ?? 0) - (Object.hasOwn(state.visits, charId) ? state.visits[charId] : state.decisions[charId].along - checkEvery + 2)
  return Object.keys(state.decisions).filter(charId => {
    const info = characterInfo(charId)
    if (!registered(charId, date, state) || !info?.nameKnown || info.flags.blocked || since(charId) < checkEvery) return false
    const costs = Array.from({ length: week }, (_, i) => cost(charId, next + i, state))
    return costs[0] !== undefined && costs.every(one => one === undefined || one >= costs[0]!)
  }).sort((a, b) => since(b) - since(a))[0]
}

/** What she texts the reader about it. */
export function about(charId: string, date: number): string {
  const between = [readerCommitment(date + 1, 0) ? 'the reader has a class then' : '', busy(charId, date + 1) ? 'she would have to be elsewhere herself and is skipping it' : ''].filter(Boolean).join(' and ')
  return `asking the reader to come along to a check-up for the baby at Student Health tomorrow morning, as she would rather not sit there alone${between ? `. She knows that ${between}, but it is the only morning, so she asks all the same and leaves it to the reader` : ''}`
}

/** Files that she has asked, once her text has landed; whether it was that text. */
export function askedAlong(charId: string, date: number, time: number): boolean {
  const state = relationships.read()
  if (asksAlong(date, time, state) !== charId) return false
  relationships.set({ ...state, visits: { ...state.visits, [charId]: daysAlong(state, charId, date + 1)! } })
  return true
}

/** What a text with her is told between her asking and the visit. */
export function checkUpNote(charId: string, date: number, time: number): string[] {
  const today = time === 0 && checkUpOn(charId, date)
  if (!today && !(time === 1 && checkUpOn(charId, date + 1))) return []
  const name = nameOf(charId)
  return [`${name} has a check-up for the baby at Student Health ${today ? 'this morning' : 'tomorrow morning'}, with ${doctor.split(',')[0]}, and has asked the reader along. The time is not hers to move. ${today ? '' : 'Once the reader says yes, she says it back in plain words, like "tomorrow morning then". '}If they cannot make it, she goes alone and takes that as she really would.`]
}

/** What the bookkeeping of an evening's texts is told of a check-up the next morning. */
export function checkUpPlans(charKeys: readonly string[]): string[] {
  const now = clock()
  if (now?.time !== 1) return []
  return Object.keys(relationships.read().visits).filter(charId => {
    const npc = character(charId)
    return !!npc && charKeys.includes(charKeyOf(npc.firstName, npc.lastName)) && checkUpOn(charId, now.date + 1)
  }).map(charId => `PLANS counts the reader saying yes to ${nameOf(charId)}'s check-up tomorrow, in the day slot. Title it "Check-up with ${nameOf(charId)}", and have its description say it is at Student Health.`)
}

/** Whose check-up the scene being played is, where the reader came for it. */
export function checkUpIn(cast: readonly string[], date: number, time: number, query = ''): string | undefined {
  const charId = time === 0 ? cast.find(one => checkUpOn(one, date)) : undefined
  const has = charId && readerCommitment(date, 0)
  if (!has) return undefined
  if (has.kind === 'plan') return has.with.includes(charId) ? charId : undefined
  // A class is named before any plan beside it, so what the reader set out to do tells the two apart: the scene's first line, or the one about to open it.
  const [first] = (scene()?.lines ?? []).filter(line => line.speaker === READER_SPEAKER)
  return has.kind === 'class' && !scene()?.classCode && /\b(?:check-?ups?|student health)\b/i.test(first?.text ?? query) ? charId : undefined
}

/** How many turns the reader has had in this scene since the one that began it. */
const turnsIn = () => Math.max(0, (scene()?.lines ?? []).filter(line => line.speaker === READER_SPEAKER).length - 1)

/** What the reply about to be written plays of a check-up: the waiting room, the exam room, and out again. */
export function checkUpLines(cast: readonly string[], date: number, time: number, query = ''): string[] {
  const charId = checkUpIn(cast, date, time, query)
  const turn = turnsIn()
  if (!charId || turn > 2) return []
  const name = nameOf(charId)
  const others = cast.filter(one => one !== charId).map(nameOf).join(' and ')
  const stop = 'Stop there and leave the answer to the reader. Do not end the scene.'
  const staff = `The doctor is ${doctor}. Doctors have no character key, so narration tells what they do and quotes what they say.`
  const well = 'All is well. Nobody, the doctor included, names a due date or whether it is a girl or a boy, shows a birth or decides anything about the pregnancy.'
  return [turn === 0
    ? `This reply plays in the waiting room of Student Health, on the ${clinic.name} background. ${name} has a check-up for the pregnancy this morning and has asked the reader along. The two wait together, and she takes the waiting as she really would. Nobody is called in yet. ${stop}`
    : turn === 1
      ? `The doctor comes to the door and calls ${name} in, and the reader goes with her into the exam room, on the ${clinicExam.name} background from that line on. ${others ? `${others} stays behind in the waiting room, and nobody says in front of anybody who does not know what the visit is for. ` : ''}${staff} Put the reader in the middle of the visit: have the doctor ask ${name} how she has been, answer what the two want to know, and turn to the reader too, with a question or something to do for her. ${well} ${stop}`
      : `The visit comes to its end, and ${name} and the reader step back out to the waiting room, on the ${clinic.name} background. ${staff} The doctor has one parting remark for the reader about the next check-up, in four weeks. Then the two have what is left of the morning, wherever they take it.`]
}

/** Keeps a check-up from ending before she has been seen. */
export function seenFirst<T extends StructuredRequest>(request: T, cast: readonly string[], date: number, time: number, query = ''): T {
  const { properties, required } = request.schema.schema as { properties?: Record<string, unknown>; required?: string[] }
  if (!checkUpIn(cast, date, time, query) || turnsIn() >= 2 || !properties || !('end_scene' in properties)) return request
  const { end_scene: _end, ...rest } = properties
  return { ...request, schema: { ...request.schema, schema: { ...request.schema.schema, properties: rest, required: required?.filter(key => key !== 'end_scene') } } }
}

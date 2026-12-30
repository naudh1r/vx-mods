import { character, characterInfo, clock, freeForInvitation, gameFacts, readerCommitment, rosterIds, scene, startStagedScene, treatReaderCold, type RelaxRow } from '@vx/modkit/renderer'
import { charKeyOf, seededRand, type CharInfo, type StructuredRequest } from '@vx/modkit/shared'
import { doctor, nextCheckUp } from './checkups'
import { waitingCouple } from './couples'
import { clinic, clinicExam, reasons } from './clinic'
import { daysAlong, reader, slotOf } from './conception'
import { id } from './mod'
import { relationships, type State } from './preferences'
import { pace, turnsIn } from './pace'
import { queasy } from './sickness'
import { stage } from './stage'

/** The reader seeing the doctor at Student Health when unwell, among whoever else is that morning. */

/** How many sit in the waiting room with the reader, and how many of them the reader has yet to meet, who come first. */
const seats = 2
const strangers = 1
const springBreak = [47, 54] as const
/** What seeing the doctor costs, medicine included. */
export const visitCosts = 40

const nameOf = (charId: string) => character(charId)?.firstName ?? 'Somebody'
const listed = (names: readonly string[]) => names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`

type Cold = NonNullable<CharInfo['cold']>
/** How many half-days each stage of a cold that is felt lasts, and the cough it leaves; a mild one has no worst. */
const felt = { mild: [2, 4], full: [2, 4, 4] } as const
const cough = 4
const coldFrom = (cold: Cold) => cold.since + 1 + cold.incubation
/** The half-day after the last of `stages`. A dose ends the stage it is taken in. */
const coldAfter = (cold: Cold, stages: readonly number[]) => stages.reduce((at, length) => {
  const dose = cold.doseSlots?.find(one => one >= at && one < at + length)
  return dose === undefined ? at + length : dose + 1
}, coldFrom(cold))
const stagesOf = (cold: Cold) => felt[cold.mild ? 'mild' : 'full']
/** Whether a cold is felt in a half-day, more than as a cough. */
export const feelsIll = (cold: CharInfo['cold'], slot: number): boolean => !!cold && slot >= coldFrom(cold) && slot < coldAfter(cold, stagesOf(cold))
/** The first and the last half-day a cold shows in, its cough included. One the doctor has treated is over with that half-day. */
export const coldShows = (cold: Cold): [number, number] => [coldFrom(cold), Math.min(cold.treatedIn ?? Infinity, coldAfter(cold, [...stagesOf(cold), cough]) - 1)]

/** Who else sits there on a morning. The save alone decides, so a reload finds the same. */
export function alsoWaiting(date: number, state: State = relationships.read()): string[] {
  const { playthroughId } = gameFacts()
  const busy = readerCommitment(date, 0)
  const away = clock()?.season === 'spring' && date >= springBreak[0] && date <= springBreak[1]
  const free = rosterIds().filter(charId => characterInfo(charId) && !(busy?.kind === 'plan' && busy.with.includes(charId))
    && nextCheckUp(charId, date, state) !== date && state.cases[charId]?.hearing !== date && state.decisions[charId]?.what !== 'end' && (!away || freeForInvitation(charId)))
  const pair = waitingCouple(date, state)
  if (pair?.every(charId => free.includes(charId))) return pair
  const roll = new Map(free.map(charId => [charId, seededRand(`${id}:waiting:v1:${playthroughId}:${state.term}:${date}:${charId}`)()]))
  const ill = (charId: string) => feelsIll(characterInfo(charId)?.cold, slotOf(date, 0))
  const drawn = free.sort((a, b) => roll.get(a)! - roll.get(b)!)
  const unwell = drawn.filter(charId => ill(charId) || queasy(charId, date, state))
  const met = (charId: string) => characterInfo(charId)!.nameKnown
  const others = unwell.filter(charId => !met(charId)).slice(0, strangers)
  return [...unwell.filter(met).slice(0, seats - others.length), ...others]
}

export const sickRow = (): RelaxRow => ({
  label: 'Go to Student Health', opens: true,
  onPick() {
    const now = clock()
    if (!now) return
    startStagedScene(id, alsoWaiting(now.date), 'I go to Student Health to see a doctor, as I have not been feeling right.', () => {
      stage.set({ item: null, sick: true })
      // Set as the scene begins, as the evening's opening is written before the scene is settled.
      treatReaderCold(id)
    },
      () => clock()?.date === now.date && clock()?.time === 0, { strangers: true })
      .catch(error => console.warn('[private-affairs] going to Student Health failed:', error))
  }
})

/** Whether the scene on screen is that visit. */
export const atDoctor = () => stage.read().sick === true

/** What the doctor finds, as the save has it. Whatever a blood test would show has to wait for it. */
function finding(date: number, state: State): string {
  const why = reasons(date, state)
  const along = why.own && state.known ? daysAlong(state, reader, date) : undefined
  const found = [
    ...(why.cold ? ['a common cold, and gives them a strong dose of medicine for it on the spot: it takes a few hours, so they still feel ill in this scene and will be over it by this evening'] : []),
    ...(along !== undefined ? [`the pregnancy the reader already knows of, where everything looks the way it should in week ${Math.floor(along / 7) + 1}`] : why.queasy && !why.own ? ['an upset stomach, most likely something they ate, and nothing to worry about'] : [])
  ]
  return [
    ...(found.length ? [`She finds ${found.join(', and ')}.`] : ['She finds nothing that shows, and says so.']),
    ...(why.own ? ['She also takes a small blood sample for a test, whose result Student Health texts by tonight. She does not say or guess what it may show.'] : []),
    `She finds nothing else and invents no other illness.${why.cold ? '' : ' She cures nothing on the spot.'}`
  ].join(' ')
}

/** What that scene is told: what brings the reader in, who else is there and what the doctor finds. The rest is the scene's own. */
export function sickLines(cast: readonly string[], date: number): string[] {
  if (!atDoctor()) return []
  const state = relationships.read()
  const why = reasons(date, state)
  const reason = listed([...(why.cold ? ['a cold'] : []), ...(why.queasy ? ['feeling queasy'] : []), ...(why.late ? ['a late period'] : [])]) || 'not feeling right'
  const known = cast.filter(charId => characterInfo(charId)?.nameKnown)
  const met = listed([...known.map(nameOf), ...(known.length < cast.length ? ['someone they don\'t know'] : [])])
  const keys = (what: 'hide' | 'show') => cast.map(charId => { const npc = character(charId)!; return `"${what}:${charKeyOf(npc.firstName, npc.lastName)}"` }).join(' and ')
  const pair = waitingCouple(date, state)?.every(charId => cast.includes(charId))
  const company = pair ? [`${listed(cast.map(nameOf))} are there together, for a check-up of hers.`] : cast.map(charId => {
    const name = nameOf(charId)
    if (feelsIll(characterInfo(charId)?.cold, slotOf(date, 0))) return `${name} is there with a cold of her own.`
    return Object.hasOwn(state.told, charId) && Object.hasOwn(state.pregnancies, charId)
      ? `${name} is there because she has felt queasy since waking up. It is the pregnancy, which she keeps from anybody but the reader.`
      : `${name} is there because she has felt queasy since waking up. She makes nothing of it, and if asked says that it is nothing.`
  })
  return [
    `This scene is at Student Health this morning, and the reader has come because of ${reason}. The waiting room is on the ${clinic.name} background. A few other students cough and wait there, and none of them has a name or says anything that matters.`,
    `${pace('the reader comes in')}${cast.length && !turnsIn() ? ` In the waiting room they happen to run into ${met}.` : ''}`,
    ...(cast.length ? [company.join(' ')] : []),
    ...(turnsIn() ? [
      `Whenever it fits, the reader is called in and sees the doctor alone, once, in the exam room on the ${clinicExam.name} background. The doctor is ${doctor}. She has no character key, so narration tells what she does and quotes what she says. She asks the reader how they have been and since when, has a look at them, and then says what it is. ${finding(date, state)}${cast.length ? ` ${listed(cast.map(nameOf))} ${cast.length > 1 ? 'stay' : 'stays'} outside, neither seen nor heard: put ${keys('hide')} on the line that enters the exam room, and ${keys('show')} on the one that comes back to the waiting room.` : ''}`,
      `On the way out the reader pays $${visitCosts} at the front desk, medicine included, in a line of narration and no more. The scene does not end before all that.`
    ] : [])
  ]
}

/** Keeps it from ending before the reader has seen the doctor. */
export function staysIll<T extends StructuredRequest>(request: T): T {
  const { properties, required } = request.schema.schema as { properties?: Record<string, unknown>; required?: string[] }
  if (!atDoctor() || !properties || !('end_scene' in properties)) return request
  const turn = turnsIn()
  // Let go after a while even so, as a reply may never name her.
  if (turn > 4 || (turn > 1 && scene()?.lines.some(({ text }) => text.includes(doctor.split(/[ ,]/)[1])))) return request
  const { end_scene: _end, ...rest } = properties
  return { ...request, schema: { ...request.schema, schema: { ...request.schema.schema, properties: rest, required: required?.filter(key => key !== 'end_scene') } } }
}

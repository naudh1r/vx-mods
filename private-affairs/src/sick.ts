import { character, characterInfo, clock, freeForInvitation, gameFacts, readerCommitment, rosterIds, startStagedScene, treatReaderCold, type RelaxRow } from '@vx/modkit/renderer'
import { charKeyOf, seededRand, type CharInfo, type StructuredRequest } from '@vx/modkit/shared'
import { doctor, nextCheckUp } from './checkups'
import { clinic, clinicExam, reasons } from './clinic'
import { daysAlong, reader, slotOf } from './conception'
import { id } from './mod'
import { relationships, type State } from './preferences'
import { turnsIn } from './saturdays'
import { queasy } from './sickness'
import { stage } from './stage'

/** The reader seeing the doctor at Student Health when unwell, among whoever else is that morning. */

/** How many sit in the waiting room with the reader, and how many of them the reader has yet to meet. */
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
    && nextCheckUp(charId, date, state) !== date && state.cases[charId]?.hearing !== date && (!away || freeForInvitation(charId)))
  const roll = new Map(free.map(charId => [charId, seededRand(`${id}:waiting:v1:${playthroughId}:${state.term}:${date}:${charId}`)()]))
  const ill = (charId: string) => feelsIll(characterInfo(charId)?.cold, slotOf(date, 0))
  const drawn = free.sort((a, b) => roll.get(a)! - roll.get(b)!)
  const known = drawn.filter(charId => characterInfo(charId)!.nameKnown && (ill(charId) || queasy(charId, date, state))).slice(0, seats)
  // Nobody the reader has never met is there with something that cannot be told.
  const others = drawn.filter(charId => !characterInfo(charId)!.nameKnown && ill(charId)).slice(0, Math.min(strangers, seats - known.length))
  return [...known, ...others]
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

/** What that scene is told. */
export function sickLines(cast: readonly string[], date: number): string[] {
  if (!atDoctor()) return []
  const state = relationships.read()
  const why = reasons(date, state)
  const reason = listed([...(why.cold ? ['a cold'] : []), ...(why.queasy ? ['feeling queasy'] : []), ...(why.late ? ['a late period'] : [])]) || 'not feeling right'
  const where = `This scene is at Student Health this morning. The reader has come because of ${reason}. The waiting room is on the ${clinic.name} background and the exam room on ${clinicExam.name}. A few other students cough and wait there, and none of them has a name or says anything that matters.`
  const visit = `The doctor is ${doctor}. She has no character key, so narration tells what she does and quotes what she says. She asks the reader how they have been and since when, and has a look at them. ${finding(date, state)}`
  const fee = `On the way out the reader pays $${visitCosts} at the front desk, medicine included, in a line of narration and no more.`
  if (!cast.length) return [where, `The reader waits for a moment and is then called in. ${visit} ${fee} The scene is over once they have talked and the reader has left.`]
  const names = listed(cast.map(nameOf))
  const many = cast.length > 1
  const keys = (what: 'hide' | 'show') => cast.map(charId => { const npc = character(charId)!; return `"${what}:${charKeyOf(npc.firstName, npc.lastName)}"` }).join(' and ')
  const company = cast.map(charId => feelsIll(characterInfo(charId)?.cold, slotOf(date, 0)) ? `${nameOf(charId)} is there with a cold of her own${characterInfo(charId)?.nameKnown ? '' : ', and she and the reader have never met: they do not know each other\'s names'}.`
    : `${nameOf(charId)} is there because she has felt queasy since waking up. She makes nothing of it, and if asked says that it is nothing.`).join(' ')
  const stop = 'Stop there and leave the answer to the reader. Do not end the scene.'
  const turn = turnsIn()
  return [where, turn === 0 ? `${company} The reader sits down near ${many ? 'them' : 'her'}, all of them unwell and with time to kill. Nobody is called in yet. ${stop}`
    : turn === 1 ? `${company} They are still waiting and go on talking. At the very end of this reply the doctor comes to the door and calls the reader in. ${stop}`
    : turn === 2 ? `The reader follows the doctor into the exam room, alone, on its background from that line on. ${names} ${many ? 'stay' : 'stays'} outside, neither seen nor heard: put ${keys('hide')} on that line. ${visit} In this reply she only asks and examines, and has not said yet what it is. ${stop}`
    : turn === 3 ? `Still in the exam room, the doctor tells the reader what it is. ${visit} Then the reader steps back out into the waiting room, on its background: put ${keys('show')} on that line. ${fee} ${names} ${many ? 'want' : 'wants'} to know how it went.`
    : `The reader is done with the doctor and back in the waiting room with ${names}. ${many ? 'They have' : 'She has'} yet to be called in. The scene ends once they have said goodbye.`]
}

/** Keeps it from ending before the reader has seen the doctor. */
export function staysIll<T extends StructuredRequest>(request: T, cast: readonly string[]): T {
  const { properties, required } = request.schema.schema as { properties?: Record<string, unknown>; required?: string[] }
  if (!atDoctor() || !cast.length || turnsIn() >= 3 || !properties || !('end_scene' in properties)) return request
  const { end_scene: _end, ...rest } = properties
  return { ...request, schema: { ...request.schema, schema: { ...request.schema.schema, properties: rest, required: required?.filter(key => key !== 'end_scene') } } }
}

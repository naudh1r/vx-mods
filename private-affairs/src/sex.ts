import { character, clock, gameFacts, scene, type SlotReport, type SlotSettled } from '@vx/modkit/renderer'
import { seededRand, type SceneLine } from '@vx/modkit/shared'
import { morning, strikesOut } from './checkups'
import { daysAlong, reader, slotOf } from './conception'
import { id } from './mod'
import { relationships, type State } from './preferences'
import { checkedUp } from './saturdays'

/** Whether it is a boy or a girl: settled as a pregnancy begins, told at a check-up from the 18th week on, or at the birth. */

export type Sex = 'boy' | 'girl'
/** Days along from which a doctor can tell. */
const tells = 17 * 7

const has = (record: object, key: string) => Object.hasOwn(record, key)
const nameOf = (charId: string) => character(charId)?.firstName ?? 'She'

/** It belongs to the pregnancy, so no reload changes it. */
export function sexOf(charId: string, state: State = relationships.read()): Sex {
  const { mark, since } = state.pregnancies[charId]
  return seededRand(`${id}:sex:v1:${gameFacts().playthroughId}:${charId}:${mark ?? since}`)() < 0.5 ? 'boy' : 'girl'
}
const seen = (charId: string, state: State) => has(state.pregnancies, charId) ? state.pregnancies[charId].seen : undefined
/** What the reader knows it to be. */
export const knownSex = (charId: string, state: State = relationships.read()): Sex | undefined => seen(charId, state) === 'both' ? sexOf(charId, state) : undefined
const canTell = (charId: string, date: number, state: State) => charId !== reader && has(state.pregnancies, charId) && (daysAlong(state, charId, date) ?? 0) >= tells

/** What a check-up is told of it. */
export function sexAtCheckUp(charId: string, date: number, state: State = relationships.read()): string {
  const name = nameOf(charId)
  if (knownSex(charId, state)) return `${name} and the reader already know that it is a ${sexOf(charId, state)}.`
  if (!canTell(charId, date, state)) return 'It is too early to tell whether it is a boy or a girl, and nobody says which.'
  return `The doctor can see by now whether it is a boy or a girl, and says so in this visit: it is a ${sexOf(charId, state)}. ${seen(charId, state) === 'hers' ? `${name} has known since the last check-up, which the reader was not at, and has not told them yet` : 'Both hear it for the first time'}. Give the moment room, and let ${name} take it as she really would.`
}

/** What any other scene or text with somebody whose pregnancy the reader knows of is told. */
export function sexLine(charId: string, state: State = relationships.read()): string {
  if (!has(state.pregnancies, charId)) return ''
  return knownSex(charId, state) ? ` It is going to be a ${sexOf(charId, state)}, and both of them know it.`
    : seen(charId, state) === 'hers' ? ` She learned at a check-up that it is a ${sexOf(charId, state)}, and is about to tell the reader.`
    : ' Neither of them knows yet whether it is a boy or a girl.'
}

type Learned = { charId: string; by: 'both' | 'hers' }
/** Who learns of it in a half-day that is over or about to be, `cast` being who the reader spent it with. */
function learned(date: number, time: number, cast: readonly string[], ledger: object | null | undefined, state: State): Learned[] {
  const open = (charId: string) => canTell(charId, date, state) && seen(charId, state) !== 'both'
  const visit = morning(date, time, ledger, state)
  const there = checkedUp(cast, date)
  return [
    ...(visit && open(visit.charId) ? [{ charId: visit.charId, by: visit.how === 'came' ? 'both' as const : 'hers' as const }].filter(({ by }) => by === 'both' || visit.strikes < strikesOut) : []),
    ...there.filter(open).map((charId): Learned => ({ charId, by: 'both' })),
    // She went by herself in the end.
    ...(time === 1 ? Object.keys(state.away).filter(charId => state.away[charId].check === date && !there.includes(charId) && open(charId)).map((charId): Learned => ({ charId, by: 'hers' })) : [])
  ]
}

function put(charId: string, by: 'both' | 'hers') {
  const state = relationships.read()
  relationships.set({ ...state, pregnancies: { ...state.pregnancies, [charId]: { ...state.pregnancies[charId], seen: by } } })
}

/** Files who has learned of it in a half-day. It goes before anything that moves her check-ups on. */
export function settleSexes({ before, ledger }: Pick<SlotSettled, 'before' | 'ledger'>) {
  for (const { charId, by } of learned(before.date, before.time, before.cast, ledger, relationships.read())) put(charId, by)
}

/** What the report of that half-day says of it. */
export function sexReport({ before, ledger }: SlotReport): SceneLine[] {
  if (before.replaying || before.createdScene) return []
  const state = relationships.read()
  return learned(before.date, before.time, before.cast, ledger, state).filter(({ by }) => by === 'both').map(({ charId }) =>
    ({ speaker: '', text: `It’s a ${sexOf(charId, state)}! You and ${nameOf(charId)} know what you’re having now.`, status: { marks: [], polarity: 'positive' } }))
}

/** Who learned it without the reader and has yet to say so, as a slot opens. */
export function untold(date: number, time: number, ledger: object | null | undefined): string[] {
  const state = relationships.read()
  const now = clock()
  // The half-day before it is still being settled while this is asked.
  const cast = () => { const view = scene(); return view && !view.created && !view.replay ? view.cast : [] }
  const over = now && slotOf(now.date, now.time) === slotOf(date, time) - 1 ? learned(now.date, now.time, cast(), ledger, state) : []
  return Object.keys(state.pregnancies).filter(charId => {
    if (!has(state.told, charId)) return false
    const by = over.find(one => one.charId === charId)?.by ?? seen(charId, state)
    return by === 'hers'
  })
}
/** What she texts of it, as it reads on its own and behind something else she has to say. */
export const sexText = (charId: string) => `what the doctor told her at the check-up the reader was not at: it is a ${sexOf(charId)}. She tells them so in these texts`
export const sexAdded = (charId: string) => `She also tells them what the doctor said there: it is a ${sexOf(charId)}`

const words = { boy: /\b(?:boy|son)\b/i, girl: /\b(?:girl|daughter)\b/i }
/** Files that her texts have said it. `answer` is what the opening made of them, where it was asked. */
export function saidSex(charId: string, answer: unknown, texts: unknown) {
  const state = relationships.read()
  if (seen(charId, state) !== 'hers') return
  if (answer === true || (Array.isArray(texts) && texts.some(text => typeof text === 'string' && words[sexOf(charId, state)].test(text)))) put(charId, 'both')
}

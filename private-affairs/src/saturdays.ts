import { addMemory, character, characterInfo, clock, conversation, leaveCampus, startStagedScene, type ModHooks, type SlotSettled } from '@vx/modkit/renderer'
import { type Character, type StructuredRequest } from '@vx/modkit/shared'
import { id } from './mod'
import { relationships, type Away, type State } from './preferences'
import { atTrip, stage } from './stage'

/** Saturdays with somebody who had to leave: the tram out, the day, the evening at theirs, and what staying away comes to. */

export const saturdayPanel = 'private-affairs-saturday'

const saturday = 5
/** Saturdays missed in a row, and days without a text from the reader, after which they give up. */
export const givesUp = 3
const silence = 21

const nameOf = (charId: string) => character(charId)?.firstName ?? 'Somebody'

/** Who would have the reader come out on `date`, whoever has waited longest first. */
export function waiting(date: number, state: State = relationships.read()): string[] {
  if (date % 7 !== saturday) return []
  return Object.keys(state.away).filter(charId => {
    const { stand, last } = state.away[charId]
    const info = characterInfo(charId)
    return (stand === 'heart' || stand === 'seen') && date > last && !!info?.nameKnown && !info.flags.blocked
  }).sort((a, b) => (state.away[b].misses ?? 0) - (state.away[a].misses ?? 0))
}

/** Who may be gone to now, while the Saturday is still the reader's to give. */
export function outNow(state: State = relationships.read()): string[] {
  const now = clock()
  return now?.time === 0 && state.trip?.date !== now.date ? waiting(now.date, state) : []
}

/** Whose place the reader is at this evening, with the last tram still to come. */
export function evenedAt(state: State = relationships.read()): string | undefined {
  const now = clock()
  const { trip } = state
  return trip && now?.time === 1 && now.date === trip.date && !trip.home ? trip.who : undefined
}

/** Whether the reader is out of town in a slot. */
export const outOfTown = (date: number, time: number, state: State = relationships.read()): boolean =>
  state.trip?.date === date && (time === 0 || !state.trip.home)

function around(charId: string, date: number | null): boolean {
  const done = leaveCampus(id, charId, { here: date === null ? null : { from: date, to: date,
    why: `She lives away from Veridan now, and the reader has taken the tram out to spend the day with her there. Neither of them is in Veridan today.` } })
  if (!done.ok) console.warn('[private-affairs] the trip failed:', done.error.message)
  return done.ok
}

/** Takes the first tram out. */
export async function goOut(charId: string) {
  const now = clock()
  if (!now || !outNow().includes(charId) || !around(charId, now.date)) throw Error('Nobody to go to.')
  try {
    await startStagedScene(id, [charId], `I take the first tram out to spend Saturday with ${nameOf(charId)}, in the town where she lives now.`,
      () => {
        // Again on a retry, as giving up on the first try had the reader back.
        around(charId, now.date)
        relationships.set({ ...relationships.read(), trip: { who: charId, date: now.date } })
        stage.set({ item: null, trip: { who: charId, part: 'day' } })
      })
  } catch (error) {
    around(charId, null)
    throw error
  }
}

/** A scene that never opened, or was given up on, leaves the reader on the morning's landing: they never went. */
export function dropTrip() {
  const { trip } = relationships.read()
  const now = clock()
  if (!trip || !now || now.time !== 0 || now.date !== trip.date || atTrip()) return
  around(trip.who, null)
  relationships.set({ ...relationships.read(), trip: undefined })
}

/** Stays the evening and the night. */
export async function stayIn(charId: string) {
  await startStagedScene(id, [charId], `I stay in with ${nameOf(charId)} at her place for the evening, and take the tram back in the morning.`,
    () => { stage.set({ item: null, trip: { who: charId, part: 'night' } }) }, () => evenedAt() === charId)
}

/** Takes the last tram back, and has the evening on campus. */
export function goHome() {
  const { trip } = relationships.read()
  if (!trip) return
  around(trip.who, null)
  relationships.set({ ...relationships.read(), trip: { ...trip, home: true } })
}

/** What a scene of a Saturday out is told. */
export function tripLines(): string[] {
  const trip = atTrip()
  if (!trip) return []
  const name = nameOf(trip.who)
  const where = `This scene is not in Veridan. It is where ${name} lives now: keep to what is known of that, and otherwise let it be a modest, ordinary place that fits her background. None of Veridan's streets, shops or buildings are there, so name none of them and take only backgrounds that could be anywhere. Nobody from campus is there, comes by or is run into, whatever the reader's action says.`
  return trip.part === 'day'
    ? [where, `The two have the whole Saturday for themselves, out and about: ${name} shows the reader what her days are like now, the good of it and the dull, and they do something she has looked forward to. Let the day go by at an easy pace, and let it end as it gets dark and they turn back to her place. The evening is a scene of its own.`]
    : [where, `It is Saturday evening, at ${name}'s place, in her room: show it on the background of her own room if there is one. They have been out together all day and stay in now, only the two of them. The reader stays the night and takes the tram back in the morning, so nobody sends them home. What happens is up to them, and it may be nothing but a quiet evening.`]
}

/** Lets the evening's bookkeeping know where the reader sleeps. */
export function askTrip(request: StructuredRequest): StructuredRequest {
  const trip = atTrip()
  return trip?.part === 'night' ? { ...request, user: `${request.user}\nThe reader spends this whole night in ${nameOf(trip.who)}'s room at her place, whether or not the scene got as far as saying so.` } : request
}

/** What an opening written of a Saturday out, or of the morning after, is told. */
export function tripBlock(date: number, time: number): string {
  const { trip } = relationships.read()
  if (!trip || trip.home) return ''
  const name = nameOf(trip.who)
  if (date === trip.date && time === 1) return `OUT OF TOWN\nThe reader is not on campus or in Veridan. They have spent the day out with ${name}, in the town where she lives now. The narration has the two of them back at her place as the evening falls, in her room, with nobody else around. Posts and texts from anybody else come from Veridan, where nobody expects the reader today, and nobody asks them out for tonight.\n\n`
  return date === trip.date + 1 && time === 0 ? `ON THE WAY BACK\nThe reader wakes up in ${name}'s room, in the town where she lives now. The narration opens there, has them say goodbye for the week, and brings the reader back to campus on the first tram: only its last line is back in Veridan.\n\n` : ''
}

export const openingLook: ModHooks['openingLook'] = ({ date, time, reply }) => {
  const { trip } = relationships.read()
  if (!trip || trip.home) return null
  const room = { kind: 'herRoom' as const, charId: trip.who }
  if (date === trip.date && time === 1) return { room, cast: [trip.who] }
  const lines = Array.isArray(reply.lines) ? reply.lines.length : 0
  return date === trip.date + 1 && time === 0 ? { room, cast: [trip.who], until: Math.max(1, lines - 1) } : null
}

/** What a text is told on a day the reader is out of town. */
export function tripNote(npc: Character, date: number, time: number): string[] {
  const { trip } = relationships.read()
  if (!trip || !outOfTown(date, time)) return []
  return [npc.charId === trip.who ? `The reader has come out to see ${npc.firstName} today, and the two are together but for this moment.`
    : `The reader is out of town today and back on campus tomorrow morning, so the two cannot meet before then. ${npc.firstName} only knows where the reader is, and with whom, if they are told.`]
}

export const hangoutCheck: ModHooks['hangoutCheck'] = ({ date, time }) => !outOfTown(date, time)
export const readerBooked: ModHooks['readerBooked'] = ({ date, time }) => outOfTown(date, time)

/** Whether the reader has written to somebody lately. */
const wrote = (charId: string, date: number): boolean =>
  !!conversation(charId)?.messages.some(message => message.sender === 'player' && message.date > date - silence)

function put(charId: string, more: Partial<Away>) {
  const state = relationships.read()
  relationships.set({ ...state, away: { ...state.away, [charId]: { ...state.away[charId], ...more } } })
}

/** Counts a Saturday kept or missed, and has the reader back once it is over. */
export function settleSaturday({ before }: Pick<SlotSettled, 'before'>) {
  const { date, time } = before
  if (time === 0) dropTrip()
  const { trip } = relationships.read()
  // Sunday's opening still starts from there, so the trip outlives its evening.
  if (trip && trip.date < date) relationships.set({ ...relationships.read(), trip: undefined })
  if (time === 0) {
    for (const charId of waiting(date)) {
      if (trip?.who === charId && trip.date === date && atTrip()) {
        put(charId, { stand: 'heart', misses: 0 })
        continue
      }
      const { stand, misses = 0 } = relationships.read().away[charId]
      if (stand !== 'heart') continue
      const next = misses + 1
      if (next >= givesUp && !wrote(charId, date)) {
        // Her last word follows by text, and only then is she gone.
        put(charId, { stand: 'over', misses: next, left: date, word: date + 4 })
        addMemory(id, charId, { date, type: 'hated', desc: 'the reader stopped coming and stopped writing, after promising to be there' })
        continue
      }
      put(charId, { misses: next })
      if (next === 1) addMemory(id, charId, { date, type: 'disliked', desc: 'she waited for the reader on a Saturday and nobody came' })
    }
    return
  }
  if (trip?.date === date && !trip.home) around(trip.who, null)
}

/** Whoever has left has no days in Veridan anymore, though an older save may still have one booked. */
export function mendAway() {
  const now = clock()
  const state = relationships.read()
  if (!now) return
  for (const [charId, { last }] of Object.entries(state.away)) {
    const here = characterInfo(charId)?.left?.here
    if (now.date > last && here && !(state.trip?.who === charId && state.trip.date === now.date && !state.trip.home)) around(charId, null)
  }
}

/** What a missed Saturday has them text about, once, in the two days after it. */
export function missedNews(charId: string, date: number, state: State): string | undefined {
  const { stand, misses = 0 } = state.away[charId]
  const since = date - (date % 7 === 6 ? 1 : 2)
  if (stand !== 'heart' || !misses || (date % 7 !== 6 && date % 7 !== 0) || (state.texted[charId] ?? -1) > since * 2) return undefined
  return misses === 1 ? 'asking whether the reader was busy on Saturday, as she had been waiting for them'
    : misses === 2 ? 'telling the reader that she waited again on Saturday, and that she is not going to ask anymore' : undefined
}

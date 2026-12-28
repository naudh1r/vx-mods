import { addMemory, character, characterInfo, clock, conversation, gameFacts, leaveCampus, readerCommitment, scene, startStagedScene, type ModHooks, type SlotSettled } from '@vx/modkit/renderer'
import { charKeyOf, READER_SPEAKER, seededRand, type Character, type StructuredRequest } from '@vx/modkit/shared'
import { clinic } from './clinic'
import { expecting } from './expecting'
import { id } from './mod'
import { reader } from './conception'
import { relationships, type Away, type State, type Trip } from './preferences'

/** Saturdays with somebody who had to leave: asking for one, the day out, the evening at theirs, and what staying away comes to. */

/** The semester's last Saturday. */
const lastSaturday = 117
/** Saturdays missed in a row, and days without a text from the reader, after which they give up. */
export const givesUp = 3
const silence = 21
/** Days between two check-ups, and how early one is brought forward to share another's. */
const checkEvery = 28
const checkShared = 14

const nameOf = (charId: string) => character(charId)?.firstName ?? 'Somebody'
const listed = (names: readonly string[]) => names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`
const isSaturday = (date: number) => date % 7 === 5
/** The Saturday ahead, today included. */
const saturdayFrom = (date: number) => date + (12 - date % 7) % 7

/** Who would have the reader come out on `date`, whoever has waited longest first. */
export function waiting(date: number, state: State = relationships.read()): string[] {
  if (!isSaturday(date) || date > lastSaturday) return []
  return Object.keys(state.away).filter(charId => {
    const { stand, last, misses = 0 } = state.away[charId]
    const info = characterInfo(charId)
    return (stand === 'heart' || (stand === 'seen' && misses < givesUp)) && date > last && !!info?.nameKnown && !info.flags.blocked
  }).sort((a, b) => (state.away[b].misses ?? 0) - (state.away[a].misses ?? 0))
}

const pregnant = (charId: string, date: number, state: State) => expecting(charId, date, state)?.stage === 'told'
/** Whose check-up falls on a Saturday: every fourth week, and together where two are nearly due. */
function checkUps(date: number, state: State): string[] {
  const wait = (charId: string) => state.away[charId].check === date ? checkEvery : date - (state.away[charId].check ?? -checkEvery + state.away[charId].last)
  const all = waiting(date, state).filter(charId => pregnant(charId, date, state))
  return all.some(charId => wait(charId) >= checkEvery) ? all.filter(charId => wait(charId) >= checkShared) : []
}

/** Whether the reader already has a plan with her on a Saturday. */
function planned(charId: string, date: number, ledger?: object | null): boolean {
  const npc = character(charId)
  const plans = (ledger as { plans?: { slot?: unknown; chars?: unknown }[] } | null | undefined)?.plans ?? []
  return ([0, 1] as const).some(time => {
    const busy = readerCommitment(date, time)
    return (busy?.kind === 'plan' && busy.with.includes(charId))
      || (!!npc && plans.some(plan => plan?.slot === date * 2 + time && Array.isArray(plan.chars) && plan.chars.includes(charKeyOf(npc.firstName, npc.lastName))))
  })
}

/** Whether a slot comes before the Friday evening on which the next Saturday is asked for. */
const tooSoon = (date: number, time: number): boolean => saturdayFrom(date) * 2 - 1 > date * 2 + time

/** Who texts on a Friday evening to ask for the day after it. */
export function asksOut(date: number, time: number, ledger?: object | null): string[] {
  return date % 7 === 4 && time === 1 ? waiting(date + 1).filter(charId => !planned(charId, date + 1, ledger)) : []
}

/** What she asks, as it reads after her name. */
export function asksFor(charId: string, date: number): string {
  const state = relationships.read()
  const { misses = 0 } = state.away[charId]
  const what = checkUps(date + 1, state).includes(charId)
    ? 'begging the reader to keep tomorrow, Saturday, free: she has a check-up for the baby at the doctor\'s out where she lives now, and does not want to sit there alone'
    : 'asking the reader to keep tomorrow, Saturday, free and take the tram out to see her where she lives now, with something small of her own in mind for the two of them'
  return `${what}; whether it is the morning or the evening is up to the reader${misses > 1 ? ', and she is getting tired of asking' : misses ? ', after nothing came of last Saturday' : ''}`
}

/** Files that she has asked, once her text has landed; whether it was that text. */
export function askedOut(charId: string, date: number, time: number): boolean {
  if (!asksOut(date, time).includes(charId)) return false
  put(charId, { asked: date + 1, ...(checkUps(date + 1, relationships.read()).includes(charId) ? { check: date + 1 } : {}) })
  return true
}

/** Keeps the next Saturday open for whoever has left and would have the reader come out, and no other day. */
export function keepSaturday(date: number) {
  const next = saturdayFrom(date)
  const open = waiting(next)
  for (const [charId, { last, stand }] of Object.entries(relationships.read().away)) {
    const info = characterInfo(charId)
    const here = info?.left?.here
    if (!stand && date <= last) continue
    if (open.includes(charId) ? here?.from === next && here.elsewhere : !here) continue
    const done = leaveCampus(id, charId, { here: open.includes(charId) ? { from: next, to: next, elsewhere: true,
      why: `She lives out of town now and is ${info?.pursuing ?? 'finding her feet'}. She never comes to Veridan, but the reader can take the tram out to her today.` } : null })
    if (!done.ok) console.warn('[private-affairs] keeping Saturday failed:', done.error.message)
  }
}

/** The trip as it stands with `cast` in a scene of this slot. */
function tripWith(cast: readonly string[], date: number, time: number, state: State): Trip | undefined {
  const who = waiting(date, state).filter(charId => cast.includes(charId))
  if (!who.length) return state.trip
  const trip = state.trip?.date === date ? state.trip : undefined
  // Staying in for the evening goes on with the day.
  return time === 1 && trip?.from === 0 && !trip.home && who.every(charId => trip.who.includes(charId)) ? { ...trip, at: who[0] } : { who, date, from: time === 1 ? 1 : 0 }
}
/** Whether a scene is being played with whoever the reader is out to see. */
const outNow = (state: State): boolean => {
  const now = clock()
  const who = now ? waiting(now.date, state) : []
  const view = who.length ? scene() : null
  return !!view && !view.created && !view.replay && who.some(charId => view.cast?.includes(charId))
}
/** The Saturday away as it stands, the scene being played included. */
function tripNow(state: State = relationships.read()): Trip | undefined {
  const now = clock()
  return now && outNow(state) ? tripWith(scene()!.cast, now.date, now.time, state) : state.trip
}

/** Files the trip once its scene has begun, so it outlives the scene. */
export function setOut() {
  const state = relationships.read()
  const trip = tripNow(state)
  if (trip && JSON.stringify(trip) !== JSON.stringify(state.trip)) relationships.set({ ...state, trip })
}

/** Whose place the reader is staying on at this evening, after a day out. */
export function stayingAt(state: State = relationships.read()): string | undefined {
  const now = clock()
  const { trip } = state
  return trip && now?.time === 1 && now.date === trip.date && trip.from === 0 && !trip.home ? trip.at : undefined
}

const eveningField = 'privateAffairsEvening'
const home = 'home'
const keyOf = (charId: string) => { const npc = character(charId); return npc ? charKeyOf(npc.firstName, npc.lastName) : '' }
/** Whose place the reader has said they stay on at, off the ending of a day out. */
const staysWith = (who: readonly string[], ledger: object | null | undefined): string | undefined =>
  who.find(charId => keyOf(charId) !== '' && (ledger as Record<string, unknown> | null | undefined)?.[eveningField] === keyOf(charId))

/** Whether the reader is out of town in a slot. */
const outOfTown = (date: number, time: number): boolean => {
  const trip = tripNow()
  return trip?.date === date && time >= trip.from && (time === 0 || !trip.home)
}

/** A scene that never opened, or was given up on, leaves the reader on the landing: they never went. */
export function dropTrip() {
  const state = relationships.read()
  const now = clock()
  if (state.trip && now?.date === state.trip.date && now.time === state.trip.from && !outNow(state)) relationships.set({ ...state, trip: undefined })
}

/** Stays the evening and the night. */
export async function stayIn(charId: string) {
  await startStagedScene(id, [charId], `I stay in with ${nameOf(charId)} at her place for the evening, and take the tram back in the morning.`,
    () => undefined, () => stayingAt() === charId)
}

/** Has the reader back for an evening on campus. */
export function goHome() {
  const { trip } = relationships.read()
  if (trip) relationships.set({ ...relationships.read(), trip: { ...trip, home: true } })
}

/** Who of a scene's cast sits through a check-up in it. */
export function checkedUp(cast: readonly string[], date: number, time: number): string[] {
  const state = relationships.read()
  const inTonight = time === 1 && state.trip?.date === date && state.trip.from === 0 && !state.trip.home
  return inTonight ? [] : waiting(date, state).filter(charId => cast.includes(charId) && state.away[charId].check === date && pregnant(charId, date, state))
}

const doctors = ['Dr. Halloran, a brisk, kind woman in her fifties', 'Dr. Okonjo, a soft-spoken man with a dry sense of humor', 'Dr. Lindqvist, a cheerful young woman who puts everything in plain words', 'Dr. Bellamy, an unhurried older man who has seen it all']
/** Whoever sees somebody through their check-ups, the same one every time. */
const doctorOf = (charId: string) => doctors[Math.floor(seededRand(`${id}:doctor:v1:${gameFacts().playthroughId}:${charId}`)() * doctors.length)]

/** How many turns the reader has had in this scene since the one that began it. */
const turnsIn = () => Math.max(0, (scene()?.lines ?? []).filter(line => line.speaker === READER_SPEAKER).length - 1)
const visit = (name: string) => `Put the reader in the middle of the visit: have the doctor ask ${name} how she has been, answer what the two want to know, and turn to the reader too, with a question or something to do for her.`
const well = 'All is well. Nobody, the doctor included, names a due date or whether it is a girl or a boy, shows a birth or decides anything about the pregnancy.'
/**
 * What the reply about to be written plays of a check-up two of them share: the waiting room, then the
 * reader in with one after the other while the rest wait outside, and everybody together in between. Undefined once it is over. Whoever is
 * hidden comes back a turn later, as the game has somebody hidden for two leave the scene for good.
 */
function sharedVisit(checks: readonly string[]): string | undefined {
  const turn = turnsIn()
  const names = checks.map(nameOf)
  const all = listed(names)
  const doctor = `The doctor is ${doctorOf(checks[0])}. Doctors have no character key, so narration tells what they do and quotes what they say.`
  const stop = 'Stop there and leave the answer to the reader. Do not end the scene.'
  if (turn === 0) return `This reply plays in the small waiting room of an ordinary doctor's practice out there, on the ${clinic.name} background, which stands in for it here. ${all} each have a check-up for the pregnancy today, and this is where they learn of each other: both are pregnant, both by the reader, and both are sitting right here. They speak of it openly, and each takes it as she really would. Nobody is called in yet. ${stop}`
  if (turn > 2 * checks.length) return undefined
  const key = (at: number) => keyOf(checks[at])
  const swaps = checks.length === 2
  // In with one, then back out among the others, and so on.
  const at = Math.floor((turn - 1) / 2)
  const name = names[at]
  if (turn % 2 === 0) {
    const out = `${name}'s visit comes to its end, and she and the reader step back out to the waiting room, still on the ${clinic.name} background.${swaps ? ` ${names[1 - at]} is waiting there: put "show:${key(1 - at)}" on that line.` : ''}`
    return at < checks.length - 1 ? `${out} They are all together again: ${names[at + 1]} wants to know how it went, and ${name} tells her in her own way. Nobody is called in yet. ${stop}`
      : `${out} ${doctor} On their way out the doctor has one parting remark for the reader about the next check-up, in four weeks, with all of them again. Everybody is done at the practice, and they leave it together. Nobody goes home yet: ${clock()?.time === 0 ? 'the rest of the day is still theirs, and they start on it' : 'the evening is still ahead'}. ${stop}`
  }
  const outside = listed(names.filter((_, other) => other !== at))
  return `The doctor comes to the door and calls ${name} in. Only ${name} and the reader go into the exam room, still on the ${clinic.name} background. ${outside} ${names.length > 2 ? 'wait' : 'waits'} outside, neither seen nor heard until the visit is over${swaps ? `: put "hide:${key(1 - at)}" on that line, although she comes back` : ''}. ${doctor} ${at ? 'The doctor sees the same reader walk in again and puts two and two together: tease the reader about it once, warmly and in the way this doctor would, never at the expense of the patients, then get on with the visit. ' : ''}${visit(name)} ${well} ${stop}`
}

/** Whether a scene is a Saturday away. */
export const isTrip = (cast: readonly string[], date: number): boolean => waiting(date).some(charId => cast.includes(charId))

/** Keeps a day out from ending before it has properly begun: not at the practice, nor in its first few replies. */
export function goesOn<T extends StructuredRequest>(request: T, cast: readonly string[], date: number, time: number): T {
  const { properties, required } = request.schema.schema as { properties?: Record<string, unknown>; required?: string[] }
  if (time !== 0 || !isTrip(cast, date) || !properties || !('end_scene' in properties)) return request
  if (turnsIn() > Math.max(2, 2 * checkedUp(cast, date, time).length)) return request
  const { end_scene: _end, ...rest } = properties
  return { ...request, schema: { ...request.schema, schema: { ...request.schema.schema, properties: rest, required: required?.filter(key => key !== 'end_scene') } } }
}

/** What a scene of a Saturday out is told. */
export function tripLines(cast: readonly string[], date: number, time: number): string[] {
  const state = relationships.read()
  const who = waiting(date, state).filter(charId => cast.includes(charId))
  if (!who.length) return []
  const name = nameOf(who[0])
  const names = listed(who.map(nameOf))
  const many = who.length > 1
  const checks = checkedUp(cast, date, time).map(nameOf)
  const where = `This scene is not in Veridan. The reader has taken the tram out to where ${many ? `${names} live now, near enough to each other for one day` : `${name} lives now`}: keep to what is known of that, and otherwise let it be a modest, ordinary place that fits ${many ? 'their backgrounds' : 'her background'}. None of Veridan's streets, shops or buildings are there, Student Health included, so name none of them and take only backgrounds that could be anywhere. Nobody else from campus is there, comes by or is run into, whatever the reader's action says.`
  const shared = checks.length > 1 ? sharedVisit(checkedUp(cast, date, time)) : undefined
  if (shared) return [where, shared]
  const checked = checks.length === 1 ? [`It begins in the small waiting room of an ordinary doctor's practice out there: ${checks[0]} has a check-up for the pregnancy, and wanted the reader there. Show it on the ${clinic.name} background, which stands in for the practice here. The doctor is ${doctorOf(checkedUp(cast, date, time)[0])}. Doctors have no character key, so narration tells what they do and quotes what they say. ${visit(checks[0])} ${well} Once SCENE SO FAR has them out of the practice, that part is over.`] : []
  if (time === 0) return [where, ...checked, `${many ? 'They have' : 'The two have'} the whole Saturday: ${checks.length ? 'once that is done, ' : ''}${names} ${many ? 'show' : 'shows'} the reader what ${many ? 'their' : 'her'} days are like now, the good of it and the dull${checks.length ? '' : ', and they do something she has looked forward to'}. Let the day go by at an easy pace, over several replies.`,
    `As it gets dark, ${many ? 'one of them brings' : `${name} brings`} up that the last tram to Veridan leaves at nine, and asks whether the reader is taking it or staying the evening${many ? `, and at whose place, ${listed(who.map(nameOf)).replace(' and ', "'s or ")}'s` : ' at her place'}. ${many ? 'They ask' : 'She asks'} it once, in ${many ? 'their' : 'her'} own way, and that reply stops there: the answer is the reader's alone, so nobody assumes it and nothing plays past it. Do not end the scene before the reader has answered. Once they have, it ends soon: with a goodbye at the tram stop if they go back, or with the walk to the place they are staying at. The evening itself is a scene of its own, so do not play it.`]
  const day = state.trip?.date === date && state.trip.from === 0 && !state.trip.home
  return [where, ...checked, `It is Saturday evening. ${day ? 'They have been out together all day and stay in now, only the two of them, at' : `The reader has come out for the evening, and ${checks.length ? 'from the practice they go on to' : 'spends it at'}`} ${name}'s place, in her room: show it on the background of her own room if there is one. The reader stays the night and takes the tram back in the morning, so nobody sends them home. What happens is up to them, and it may be nothing but a quiet evening.`]
}

/** Asks the ending of a day out where the reader spends the evening, and tells an evening's where they sleep. */
export function askTrip(request: StructuredRequest): StructuredRequest {
  const now = clock()
  const trip = tripNow()
  const { properties, required } = request.schema.schema
  if (trip && now?.time === 0 && trip.date === now.date && outNow(relationships.read()) && properties && typeof properties === 'object' && Array.isArray(required)) {
    return {
      ...request,
      user: `${request.user}\nFor ${eveningField}, where the reader has said they spend this evening: ${trip.who.map(charId => `"${keyOf(charId)}" for staying on at ${nameOf(charId)}'s place`).join(', ')}, or "${home}" for taking the tram back to Veridan. Only what the reader said or did decides it, never what anybody hoped for. Where that was never settled, "${home}".`,
      schema: { ...request.schema, schema: { ...request.schema.schema, properties: { ...properties, [eveningField]: { type: 'string', enum: [...trip.who.map(keyOf), home] } }, required: [...required, eveningField] } }
    }
  }
  return trip && now?.time === 1 && trip.date === now.date && outNow(relationships.read())
    ? { ...request, user: `${request.user}\nThe reader spends this whole night at ${nameOf(trip.at ?? trip.who[0])}'s place, whether or not the scene got as far as saying so.` } : request
}

/** What the bookkeeping of a slot's texts is told of whoever lives out of town. */
export function planLines(charKeys: readonly string[]): string[] {
  const now = clock()
  if (!now) return []
  const next = saturdayFrom(now.date)
  const state = relationships.read()
  const who = waiting(next, state).filter(charId => { const npc = character(charId); return npc && charKeys.includes(charKeyOf(npc.firstName, npc.lastName)) })
  if (!who.length || (next === now.date && now.time === 1)) return []
  if (tooSoon(now.date, now.time)) return [`PLANS never counts a visit to ${listed(who.map(nameOf))} yet: that is only settled by text on Friday evening.`]
  const checks = checkUps(next, state)
  return [
    `PLANS counts the reader taking the tram out to see ${listed(who.map(nameOf))} on the coming Saturday, ${who.length > 1 ? 'who live' : 'who lives'} out of town: once the reader has said yes and to which half of it, it is a plan like any other. "Morning", "daytime" and "afternoon" are the day slot, "evening" and "night" the night slot. A yes with no time to it, once she has asked about both, is the day slot. No other day counts.`,
    ...who.map(charId => `Title ${nameOf(charId)}'s "${checks.includes(charId) ? 'Check-up' : 'Saturday'} with ${nameOf(charId)}".`),
    ...(who.length > 1 ? [`Where each of them has said yes to coming together at one time, it is one plan with every one of them in "chars", titled "${checks.length > 1 ? 'Check-ups' : 'Saturday'} with ${listed(who.map(nameOf))}". If any of them has not, each has only the plan she agreed to herself.`] : [])
  ]
}

/** What an opening written of a Saturday out, or of the morning after, is told. */
export function tripBlock(date: number, time: number, ledger?: object | null): string {
  const trip = tripNow()
  if (!trip || trip.home) return ''
  const names = listed(trip.who.map(nameOf))
  const stays = date === trip.date && time === 1 ? staysWith(trip.who, ledger) ?? trip.at : undefined
  const host = nameOf(stays ?? trip.at ?? trip.who[0])
  if (date === trip.date && time === 1 && !stays) return `BACK FROM OUT OF TOWN\nThe reader has spent the day out of town with ${names} and taken the last tram back. The narration has them on campus again as the evening falls, on their own.\n\n`
  if (date === trip.date && time === 1) return `OUT OF TOWN\nThe reader is not on campus or in Veridan. They have spent the day out with ${names}, out where ${trip.who.length > 1 ? 'they live' : 'she lives'} now. The narration has them back at ${host}'s place as the evening falls, in her room, with nobody else around. Posts and texts from anybody else come from Veridan, where nobody expects the reader tonight.\n\n`
  return date === trip.date + 1 && time === 0 ? `ON THE WAY BACK\nThe reader wakes up in ${host}'s room, in the town where she lives now. The narration opens there, has them say goodbye for the week, and brings the reader back to campus on the first tram: only its last line is back in Veridan.\n\n` : ''
}

const noPlans = 'They are not asking to meet up or making plans.'
/** Lifts the rule that nobody texting first makes plans off whoever asks for Saturday. */
export function letAsk<T extends StructuredRequest>(request: T, date: number, time: number): T {
  const names = asksOut(date, time).map(nameOf)
  return names.length ? { ...request, user: request.user.replace(noPlans, `Only ${listed(names)} may ask to meet up, as said beside ${names.length > 1 ? 'their names' : 'her name'}; nobody else asks to or makes plans.`) } : request
}

export const openingLook: ModHooks['openingLook'] = ({ date, time, reply }) => {
  const trip = tripNow()
  if (!trip || trip.home) return null
  const host = trip.at ?? trip.who[0]
  const room = { kind: 'herRoom' as const, charId: host }
  if (date === trip.date && time === 1) return trip.from === 0 && trip.at ? { room, cast: [host] } : null
  const lines = Array.isArray(reply.lines) ? reply.lines.length : 0
  return date === trip.date + 1 && time === 0 ? { room, cast: [host], until: Math.max(1, lines - 1) } : null
}

/** What a text is told of a day the reader is out of town, and somebody who has left of when they can meet. */
export function tripNote(npc: Character, date: number, time: number): string[] {
  const { charId, firstName: name } = npc
  const trip = tripNow()
  if (trip && outOfTown(date, time)) return [trip.who.includes(charId) ? `The reader has come out to see ${name} today, and the two are together but for this moment.`
    : `The reader is out of town today and not on campus, so the two cannot meet for now. ${name} only knows where the reader is, and with whom, if they are told.`]
  const next = saturdayFrom(date)
  if (!waiting(next).includes(charId) || (next === date && time === 1)) return []
  const { check } = relationships.read().away[charId]
  if (tooSoon(date, time)) {
    const then = next === date + 1 ? 'this evening' : 'on Friday evening'
    return [`${name} texts ${then} to settle Saturday, the one day the reader can come out to see her. Until then she does not bring it up, and settles no time if the reader does.`]
  }
  const when = next === date ? 'today, Saturday' : next === date + 1 ? 'tomorrow, Saturday' : 'on the coming Saturday'
  return [`The reader can come out to see ${name} ${when}, by day or in the evening, whichever they choose; she never comes to Veridan. ${check === next ? 'She has a check-up for the baby then, at either time. ' : ''}Once it is settled she says the time back in plain words, like "tomorrow morning then". If they cannot make it, she lets them off.`]
}

const shares = /\b(?:check(?:ed|[ -]?ups?)?|bab(?:y|ies)|pregnan\w*|clinic|doctor|appointments?|together|both)\b/i
/** Tells one of two with a check-up on the same Saturday that they can share it, once the reader brings the other one up. */
export function askShared(request: StructuredRequest, npc: Character, date: number, time: number, text: string): StructuredRequest {
  const next = saturdayFrom(date)
  if (tooSoon(date, time) || (next === date && time === 1)) return request
  const checks = checkUps(next, relationships.read())
  if (!checks.includes(npc.charId)) return request
  const said = [text, ...(conversation(npc.charId)?.messages ?? []).filter(message => message.sender === 'player' && message.date === date && message.time === time).map(message => message.text)].join('\n')
  const others = checks.filter(charId => charId !== npc.charId && new RegExp(`(?<!\\p{L})${nameOf(charId).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?:['’]?s)?(?!\\p{L})`, 'iu').test(said)).map(nameOf)
  if (!others.length || !shares.test(said)) return request
  return { ...request, user: `${request.user}\n${listed(others)} had to leave campus too and ${others.length > 1 ? 'have check-ups' : 'has a check-up'} the same day. One practice can see them all together, if everybody is willing. ${npc.firstName} says yes or no to that as she really would.` }
}

export const hangoutCheck: ModHooks['hangoutCheck'] = ({ date, time }) => !outOfTown(date, time)
export const readerBooked: ModHooks['readerBooked'] = ({ date, time }) => outOfTown(date, time)

/** Whether the reader has written to somebody since `date`. */
const wrote = (charId: string, date: number): boolean =>
  !!conversation(charId)?.messages.some(message => message.sender === 'player' && message.date > date)

function put(charId: string, more: Partial<Away>) {
  const state = relationships.read()
  relationships.set({ ...state, away: { ...state.away, [charId]: { ...state.away[charId], ...more } } })
}

/** Counts a Saturday kept or missed, and has the reader back once it is over. */
export function settleSaturday({ before, ledger }: Pick<SlotSettled, 'before' | 'ledger'>) {
  const { date, time, cast } = before
  const state = relationships.read()
  const there = waiting(date, state).filter(charId => cast.includes(charId))
  // Sunday's opening still starts from there, so the trip outlives its evening.
  const out = there.length ? tripWith(cast, date, time, state) : undefined
  const host = out && time === 0 ? staysWith(out.who, ledger) : undefined
  const trip = out ? { ...out, ...(time !== 0 ? {} : host ? { at: host } : { home: true as const }) }
    : state.trip && (state.trip.date < date || (state.trip.date === date && state.trip.from === time)) ? undefined : state.trip
  const checks = checkedUp(cast, date, time)
  if (trip !== state.trip) relationships.set({ ...state, trip })
  for (const charId of there) put(charId, { stand: 'heart', misses: 0, met: date })
  if (checks.length > 1) learnOfEach(checks, date)
  if (time !== 1) return
  for (const charId of waiting(date)) {
    const { stand, misses = 0, met, asked } = relationships.read().away[charId]
    if (met === date) continue
    const stood = before.events.some(event => event.date === date && event.charIds.includes(charId))
    // Nobody waits for a Saturday they never got to ask about.
    if (!stood && asked !== date) continue
    const next = misses + 1
    if (stand === 'heart' && next >= givesUp && !wrote(charId, date - silence)) {
      // Her last word follows by text, and only then is she gone.
      put(charId, { stand: 'over', misses: next, left: date, word: date + 4 })
      addMemory(id, charId, { date, type: 'hated', desc: 'the reader stopped coming and stopped writing, after promising to be there' })
      continue
    }
    // The game itself files that she was stood up.
    put(charId, { misses: next, ...(stood ? { stood: date } : {}) })
    if (!stood && next === 1 && !wrote(charId, date - 2)) addMemory(id, charId, { date, type: 'disliked', desc: 'she asked the reader to come out on Saturday and never got an answer' })
  }
}

/** Two who have shared a waiting room know of each other. */
function learnOfEach(checks: readonly string[], date: number) {
  const state = relationships.read()
  const rumors = { ...state.rumors }
  for (const carrier of checks) {
    const held = Object.hasOwn(rumors, carrier) && !rumors[carrier].over ? rumors[carrier] : undefined
    const who = { ...held?.who }
    for (const one of checks) if (one !== carrier) who[one] = { ...(Object.hasOwn(who, one) ? who[one] : { on: date, said: 0, from: reader }), father: true, seen: true }
    rumors[carrier] = { ...held, who }
  }
  relationships.set({ ...state, rumors })
}

/** What being stood up has them text about, once, in the two days after it. */
export function missedNews(charId: string, date: number, state: State): string | undefined {
  const { stand, stood } = state.away[charId]
  if (stand !== 'heart' || stood === undefined || date <= stood || date > stood + 2 || (state.texted[charId] ?? -1) > stood * 2 + 1) return undefined
  return 'asking the reader why nobody came on Saturday, when the two had agreed on it'
}

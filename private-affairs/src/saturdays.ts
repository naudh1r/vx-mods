import { keepSceneOpen } from './prompt'
import { addMemory, character, characterInfo, clock, conversation, gameFacts, leaveCampus, readerCommitment, scene, type ModHooks, type SlotSettled } from '@vx/modkit/renderer'
import { charKeyOf, seededRand, type Character, type StructuredRequest } from '@vx/modkit/shared'
import { atHospital, hospitalStay } from './birth'
import { dinnerOn, taken } from './family'
import { birthdayAsk, breakVow, kidTrip } from './kin'
import { checkUpNote } from './checkups'
import { expecting } from './expecting'
import { examRoom, hospital, hospitalLines, waitingRoom } from './hospital'
import { id } from './mod'
import { reader } from './conception'
import { sexAtCheckUp } from './sex'
import { early, pace, turnsIn } from './pace'
import { relationships, type Away, type State } from './preferences'
import { stage } from './stage'

/** Saturdays with somebody who had to leave: asking for one, the visit, and what staying away comes to. */

/** The semester's last Saturday. */
export const lastSaturday = 117
/** Saturdays missed in a row, and days without a text from the reader, after which they give up. */
export const givesUp = 3
const silence = 21
/** Days between two check-ups, and how early one is brought forward to share another's. */
export const checkEvery = 28
const checkShared = 14

const nameOf = (charId: string) => character(charId)?.firstName ?? 'Somebody'
const keyOf = (charId: string) => { const npc = character(charId); return npc ? charKeyOf(npc.firstName, npc.lastName) : '' }
const listed = (names: readonly string[]) => names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`
const isSaturday = (date: number) => date % 7 === 5
/** The Saturday ahead, today included. */
const saturdayFrom = (date: number) => date + (12 - date % 7) % 7
/** The Saturday she can be seen on next, which is never one she has been seen on already. */
const nextFor = (charId: string, date: number, state: State = relationships.read()) => {
  const next = saturdayFrom(date)
  return state.away[charId]?.met === next ? next + 7 : next
}

/** Whether she has told the reader that she may go on without them, and still waits to hear. */
const thinking = (charId: string, date: number, state: State) => { const { until, done } = state.partings[charId] ?? {}; return until !== undefined && !done && date <= until }
/** Who would have the reader come out on `date`, whoever has waited longest first. */
export function waiting(date: number, state: State = relationships.read()): string[] {
  if (!isSaturday(date) || date > lastSaturday) return []
  return Object.keys(state.away).filter(charId => {
    const { stand, last, misses = 0 } = state.away[charId]
    const info = characterInfo(charId)
    // Nobody gets past the door of a family that has fetched her home.
    if (taken(charId, state)) return false
    return (stand === 'heart' || dinnerOn(date, 1, state) === charId || (stand === 'seen' && (misses < givesUp || thinking(charId, date, state)))) && date > last && !!info?.nameKnown && !info.flags.blocked && !atHospital(charId, date, state)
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
const tooSoon = (charId: string, date: number, time: number): boolean => !relationships.read().partings[charId] && nextFor(charId, date) * 2 - 1 > date * 2 + time

/** Who texts on a Friday evening to ask for the day after it. Somebody waiting for an answer on whether to go on at all does not. */
export function asksOut(date: number, time: number, ledger?: object | null): string[] {
  return date % 7 === 4 && time === 1 ? waiting(date + 1).filter(charId => !planned(charId, date + 1, ledger) && !relationships.read().partings[charId] && dinnerOn(date + 1, 1) !== charId) : []
}

/** What she asks, as it reads after her name. */
export function asksFor(charId: string, date: number): string {
  const state = relationships.read()
  const { misses = 0 } = state.away[charId]
  const what = checkUps(date + 1, state).includes(charId)
    ? 'begging the reader to keep tomorrow, Saturday, free: she has a check-up for the baby at ' + hospital + ', up the tram line near where she lives now, and does not want to sit there alone'
    : 'asking the reader to keep tomorrow, Saturday, free and take the tram out to see her where she lives now, with something small of her own in mind for the two of them'
  return `${what}${birthdayAsk(charId, date + 1)}; whether it is the morning or the evening is up to the reader${misses > 1 ? ', and she is getting tired of asking' : misses ? ', after nothing came of last Saturday' : ''}`
}

/** Files that she has asked, once her text has landed; whether it was that text. */
export function askedOut(charId: string, date: number, time: number): boolean {
  if (!asksOut(date, time).includes(charId)) return false
  put(charId, { asked: date + 1, ...(checkUps(date + 1, relationships.read()).includes(charId) ? { check: date + 1 } : {}) })
  return true
}

/** Keeps the next Saturday open for whoever has left and would have the reader come out, the hospital while she has the baby there, and no other day. */
export function keepSaturday(date: number, slot: number) {
  const state = relationships.read()
  for (const [charId, { last, stand }] of Object.entries(state.away)) {
    const info = characterInfo(charId)
    const here = info?.left?.here
    if (!stand && date <= last) continue
    const stay = hospitalStay(charId, slot, state)
    if (stay) {
      const kept = leaveCampus(id, charId, { here: stay })
      if (!kept.ok) console.warn('[private-affairs] keeping the hospital open failed:', kept.error.message)
      continue
    }
    const next = nextFor(charId, date, state)
    const open = waiting(next, state).includes(charId)
    if (open ? here?.from === next && here.elsewhere : !here) continue
    const done = leaveCampus(id, charId, { here: open ? { from: next, to: next, elsewhere: true,
      why: `She lives out of town now and is ${info?.pursuing ?? 'finding her feet'}. She never comes to Veridan, but the reader can take the tram out to her today.` } : null })
    if (!done.ok) console.warn('[private-affairs] keeping Saturday failed:', done.error.message)
  }
}

/** Whom the reader is out to see in the scene being played. */
const visiting = (): string[] => {
  const now = clock()
  const who = now ? waiting(now.date) : []
  const view = who.length ? scene() : null
  return view && !view.created && !view.replay ? who.filter(charId => view.cast?.includes(charId)) : []
}

/** Who of a scene's cast sits through a check-up in it. */
export function checkedUp(cast: readonly string[], date: number): string[] {
  const state = relationships.read()
  return waiting(date, state).filter(charId => cast.includes(charId) && state.away[charId].check === date && pregnant(charId, date, state))
}

const doctors = ['Dr. Halloran, a brisk, kind woman in her fifties', 'Dr. Okonjo, a soft-spoken man with a dry sense of humor', 'Dr. Lindqvist, a cheerful young woman who puts everything in plain words', 'Dr. Bellamy, an unhurried older man who has seen it all']
/** Who sees everybody through their check-ups, the same one all along: it goes by the first who left. */
const doctorNow = () => doctors[Math.floor(seededRand(`${id}:doctor:v1:${gameFacts().playthroughId}:${Object.keys(relationships.read().away)[0]}`)() * doctors.length)]

const visit = (name: string) => `Put the reader in the middle of the visit: have the doctor ask ${name} how she has been, answer what the two want to know, and turn to the reader too, with a question or something to do for her.`
const wellFor = (charId: string, date: number) => `All is well. Nobody, the doctor included, names a due date, shows a birth or decides anything about the pregnancy. ${sexAtCheckUp(charId, date)}`
/** Whether they come by a plan they share, which takes a yes from each. */
const agreed = (checks: readonly string[]) => {
  const now = clock()
  const plan = now && readerCommitment(now.date, now.time)
  return !!plan && plan.kind === 'plan' && checks.every(charId => plan.with.includes(charId))
}
/**
 * What the reply about to be written plays of a check-up two of them share: the waiting room, then the
 * reader in with one after the other while the rest wait outside, and everybody together in between. Undefined once it is over. Whoever is
 * hidden comes back a turn later, as the game has somebody hidden for two leave the scene for good.
 */
function sharedVisit(checks: readonly string[]): string | undefined {
  const turn = turnsIn()
  const names = checks.map(nameOf)
  const all = listed(names)
  const doctor = `The doctor is ${doctorNow()}. Doctors have no character key, so narration tells what they do and quotes what they say.`
  const stop = 'Stop there and leave the answer to the reader. Do not end the scene.'
  if (turn === 0) return `This first reply only brings them there: the reader gets off the tram, ${all} ${names.length > 2 ? 'are all' : 'are both'} there to meet them, and they walk over to ${hospital}, which serves the small towns out there, give their names at the front desk of the maternity ward and sit down in the waiting room, on the ${waitingRoom.name} background. ${all} each have a check-up for the pregnancy today, and the reader is the father of ${names.length > 2 ? 'all of them' : 'both'}. ${agreed(checks) ? 'They said yes to coming together, so none of this is news to them, but it is the first time they sit in one room over it' : 'Whoever the reader has not told of the others learns it right here'}. They speak of it openly, and each takes it as she really would. Nobody is called in yet. ${stop}`
  if (turn > 2 * checks.length) return undefined
  const key = (at: number) => keyOf(checks[at])
  const swaps = checks.length === 2
  // In with one, then back out among the others, and so on.
  const at = Math.floor((turn - 1) / 2)
  const name = names[at]
  if (turn % 2 === 0) {
    const out = `${name}'s visit comes to its end, and she and the reader step back out to the waiting room, on the ${waitingRoom.name} background.${swaps ? ` ${names[1 - at]} is waiting there: put "show:${key(1 - at)}" on that line.` : ''}`
    return at < checks.length - 1 ? `${out} They are all together again: ${names[at + 1]} wants to know how it went, and ${name} tells her in her own way. Nobody is called in yet. ${stop}`
      : `${out} ${doctor} On their way out the doctor has one parting remark for the reader about the next check-up, in four weeks, with all of them again. Everybody is done, and they leave the hospital together.${clock()?.time === 1 ? ` The evening is still ahead: any of them may ask the others and the reader over to her place, if she really would. ${stop}` : ''}`
  }
  const outside = listed(names.filter((_, other) => other !== at))
  return `The doctor comes to the door and calls ${name} in. Only ${name} and the reader go into the exam room, on the ${examRoom.name} background from that line on. ${outside} ${names.length > 2 ? 'wait' : 'waits'} outside, neither seen nor heard until the visit is over${swaps ? `: put "hide:${key(1 - at)}" on that line, although she comes back` : ''}. ${doctor} ${at ? 'The doctor sees the same reader walk in again and puts two and two together: tease the reader about it once, warmly and in the way this doctor would, never at the expense of the patients, then get on with the visit. ' : ''}${visit(name)} ${wellFor(checks[at], clock()?.date ?? 0)} ${stop}`
}

/** Whether a visit is only beginning, at a check-up. */
export const justThere = (cast: readonly string[], date: number) => turnsIn() === 0 && checkedUp(cast, date).length > 0

/** Whether a scene is a Saturday away. */
export const isTrip = (cast: readonly string[], date: number): boolean => waiting(date).some(charId => cast.includes(charId))

/** Keeps a check-up from ending as it begins, and a shared one before everybody has been seen. */
export function goesOn<T extends StructuredRequest>(request: T, cast: readonly string[], date: number): T {
  const { properties, required } = request.schema.schema as { properties?: Record<string, unknown>; required?: string[] }
  const checks = checkedUp(cast, date).length
  const under = checks > 1 ? turnsIn() < 2 * checks + (clock()?.time === 1 ? 1 : 0) : (checks === 1 || !!stage.read().checkup || !!stage.read().dna) && early()
  if (!under || !properties || !('end_scene' in properties)) return request
  const { end_scene: _end, ...rest } = properties
  return { ...request, user: keepSceneOpen(request.user), schema: { ...request.schema, schema: { ...request.schema.schema, properties: rest, required: required?.filter(key => key !== 'end_scene') } } }
}

/** What a scene of a Saturday out is told. */
export function tripLines(cast: readonly string[], date: number, time: number): string[] {
  const state = relationships.read()
  const who = waiting(date, state).filter(charId => cast.includes(charId))
  if (!who.length) return []
  const name = nameOf(who[0])
  const names = listed(who.map(nameOf))
  const many = who.length > 1
  const checks = checkedUp(cast, date).map(nameOf)
  const where = `This scene is not in Veridan. The reader has taken the tram out to where ${many ? `${names} live now, near enough to each other for one day` : `${name} lives now`}: keep to what is known of that, and otherwise let it be a modest, ordinary place that fits ${many ? 'their backgrounds' : 'her background'}. None of Veridan's streets, shops or buildings are there, Student Health included, so name none of them and take only backgrounds that could be anywhere. Nobody else from campus is there, comes by or is run into, whatever the reader's action says.`
  const shared = checks.length > 1 ? sharedVisit(checkedUp(cast, date)) : undefined
  // How an evening ends is the evening's own business, a night over included.
  const ends = time ? 'When they see each other next is not settled here.'
    : `The visit fills this half of the day and no more. It ends with a goodbye at the tram stop: the reader goes back to Veridan alone, and ${many ? `${names} each go home to a place of their own` : `${name} goes home to her own place`}. Nobody comes along or arranges to meet again later today, and when they see each other next is not settled here.`
  if (shared) return [where, shared, ends]
  const checked = checks.length === 1 ? [`${checks[0]} has a check-up for the pregnancy at the maternity ward of ${hospital}, which serves the small towns out there, and wanted the reader there. ${pace(`the reader gets off the tram, ${checks[0]} is there to meet them, and the two walk over to the hospital`)} The waiting room is on the ${waitingRoom.name} background.${turnsIn() ? ` The exam room, where the doctor sees her, is on ${examRoom.name}. The doctor is ${doctorNow()}. Doctors have no character key, so narration tells what they do and quotes what they say. ${visit(checks[0])} ${wellFor(checkedUp(cast, date)[0], date)} Once SCENE SO FAR has them out of the hospital, that part is over.` : ''}`] : []
  // What comes after the hospital waits until they have been there.
  if (checked.length && early()) return [where, ...checked]
  const meets = checked.length || turnsIn() ? [] : [`The scene opens with the reader getting off the tram and ${names} there to meet them.`]
  return [where, ...meets, ...checked, ...kidTrip(who, date), time === 0
    ? `${many ? 'They have' : 'The two have'} the ${checks.length ? 'rest of the ' : ''}morning together: ${names} ${many ? 'show' : 'shows'} the reader what ${many ? 'their' : 'her'} days are like now, the good of it and the dull${checks.length ? '' : ', and they do something she has looked forward to'}.`
    : `It is Saturday evening. The reader has come out for it${many ? `, and it goes on at one of their places: ${names} each have a room of their own, and whoever asks the others over has them in hers. Whether the others come along is up to each of them. Show it on the background of the room of whoever it is` : `, and ${checks.length ? 'from the hospital they go on to' : 'spends it at'} ${name}'s place, in her room: show it on the background of her own room`}, if there is one. What happens is up to them, and it may be nothing but a quiet evening.`, ends]
}

/** Has the bookkeeping of a visit's scene plan nothing with whoever it is to, as with a graduate. */
export function settleVisit(request: StructuredRequest): StructuredRequest {
  const who = visiting()
  if (!who.length) return request
  const keys = who.map(keyOf)
  const schema = structuredClone(request.schema) as StructuredRequest['schema']
  const chars = (schema.schema as { properties?: { plans?: { items?: { properties?: { chars?: { items?: { enum?: string[] } } } } } } }).properties?.plans?.items?.properties?.chars?.items
  if (chars?.enum) {
    const rest = chars.enum.filter(key => !keys.includes(key))
    if (rest.length) chars.enum = rest
  }
  const names = listed(who.map(nameOf))
  return { ...request, schema, user: `${request.user}\nPLANS never counts anything with ${names}, whatever was said of it: ${who.length > 1 ? 'they live' : 'she lives'} out of town, and the next visit is settled by text.` }
}

/** What the bookkeeping of a slot's texts is told of whoever lives out of town. */
export function planLines(charKeys: readonly string[]): string[] {
  const now = clock()
  if (!now) return []
  const state = relationships.read()
  const seen = visiting()
  const texted = Object.keys(state.away).filter(charId => charKeys.includes(keyOf(charId)) && waiting(nextFor(charId, now.date, state), state).includes(charId))
  const never = texted.filter(charId => seen.includes(charId) || tooSoon(charId, now.date, now.time))
  const next = saturdayFrom(now.date)
  const who = next === now.date && now.time === 1 ? [] : texted.filter(charId => !never.includes(charId))
  const checks = checkUps(next, state)
  return [
    ...(never.length ? [`PLANS never counts a visit to ${listed(never.map(nameOf))} yet: that is only settled by text on Friday evening.`] : []),
    ...(who.length ? [
      `PLANS counts the reader taking the tram out to see ${listed(who.map(nameOf))} on the coming Saturday, ${who.length > 1 ? 'who live' : 'who lives'} out of town: once the reader has said yes and to which half of it, it is a plan like any other. "Morning", "daytime" and "afternoon" are the day slot, "evening" and "night" the night slot. A yes with no time to it, once she has asked about both, is the day slot. No other day counts.`,
      ...who.map(charId => `Title ${nameOf(charId)}'s "${checks.includes(charId) ? 'Check-up' : 'Saturday'} with ${nameOf(charId)}"${checks.includes(charId) ? `, and have its description say it is at ${hospital}` : ''}.`),
      ...(who.length > 1 ? [`Where each of them has said yes to coming together at one time, it is one plan with every one of them in "chars", titled "${checks.length > 1 ? 'Check-ups' : 'Saturday'} with ${listed(who.map(nameOf))}". If any of them has not, each has only the plan she agreed to herself.`] : [])
    ] : [])
  ]
}

/** What the opening after a visit is told. */
export function tripBlock(date: number, time: number, ledger?: object | null): string {
  const now = clock()
  const who = visiting()
  if (!now || !who.length || date * 2 + time !== now.date * 2 + now.time + 1) return ''
  const names = listed(who.map(nameOf))
  // After Hours has the reader wake up wherever its bookkeeping says they stayed.
  const stayed = (ledger as { stayedOverWith?: unknown } | null | undefined)?.stayedOverWith
  const host = time ? undefined : who.find(charId => typeof stayed === 'string' && keyOf(charId) === stayed)
  return host ? `STILL OUT OF TOWN\nThe reader spent the night at ${nameOf(host)}'s, out of town and not on campus. The way back is the first tram to Veridan.\n\n`
    : `BACK FROM OUT OF TOWN\n${time ? `The reader has spent the morning out of town with ${names} and taken the tram back` : `The reader spent last evening out of town with ${names} and took the last tram back`}. The narration has them on campus, on their own.\n\n`
}

const noPlans = 'They are not asking to meet up or making plans.'
/** Lifts the rule that nobody texting first makes plans off whoever is asking. */
export function letAsk<T extends StructuredRequest>(request: T, asking: readonly string[]): T {
  const names = asking.map(nameOf)
  return names.length ? { ...request, user: request.user.replace(noPlans, `Only ${listed(names)} may ask to meet up, as said beside ${names.length > 1 ? 'their names' : 'her name'}; nobody else asks to or makes plans.`) } : request
}

/** What a text is told of a day the reader is out of town, and somebody who has left of when they can meet. */
export function tripNote(npc: Character, date: number, time: number): string[] {
  const { charId, firstName: name } = npc
  const seen = visiting()
  if (seen.length) return [seen.includes(charId) ? `The reader has come out to see ${name} just now, and the two are together but for this moment.`
    : `The reader is out of town right now and not on campus, so the two cannot meet at the moment. ${name} only knows where the reader is, and with whom, if they are told.`]
  const next = nextFor(charId, date)
  const state = relationships.read()
  if (!Object.hasOwn(state.away, charId)) return []
  const { check, last, stand, misses = 0 } = state.away[charId]
  if (dinnerOn(saturdayFrom(date), 1, state) === charId) return [`The dinner with ${name}'s family is fixed for Saturday evening. She offers no other time.`]
  if (!waiting(next).includes(charId)) {
    // Still packing, or at the hospital, where the way to her is its own.
    if (date <= last || hospitalStay(charId, date * 2 + time, state)) return []
    const done = stand !== 'heart' && !(stand === 'seen' && misses < givesUp)
    return [`${done ? `The reader and ${name} cannot meet any more` : `The reader and ${name} cannot meet for now`}: she lives out of town and never comes to Veridan, and ${done ? 'does not have the reader come out to her' : 'has the reader come out only on a Saturday she has asked them to herself, which is not one of the next few'}. Whatever the reader says and however ${name} feels about it, she invites them nowhere, says yes to no visit, date or meeting and names no day or place for one. Asked to, she turns it down in her own way. The two can still text, and ${done ? 'she may well be kind or forgive them in words, but that changes nothing about it' : 'she can say that she misses them'}.`]
  }
  if (next === date && time === 1) return []
  if (tooSoon(charId, date, time)) {
    return [`${name} texts ${next === date + 1 ? 'this evening' : 'on Friday evening'} to settle Saturday, the one day the reader can come out to see her. Until then she does not bring it up, and settles no time if the reader does.`]
  }
  const when = next === date ? 'today, Saturday' : next === date + 1 ? 'tomorrow, Saturday' : 'on Saturday'
  return [`The reader can come out to see ${name} ${when}, ${next === date ? '' : 'by day or '}in the evening${next === date ? '' : ', whichever they choose'}; she never comes to Veridan. ${check === next ? `She has a check-up for the baby then${next === date ? '' : ', at either time'}. ` : ''}Once it is settled she says the time back in plain words, like "${next > date + 1 ? 'saturday' : 'tomorrow'} morning then". If they cannot make it, she lets them off.`]
}

const shares = /\b(?:check(?:ed|[ -]?ups?)?|bab(?:y|ies)|pregnan\w*|clinic|doctor|appointments?|together|both)\b/i
const placed = /\b(?:check[ -]?ups?|clinic|hospital|doctor|appointments?|student health|ultrasounds?|scans?)\b/i
/** Tells whoever the reader texts about a check-up where it is, so nobody is left to guess at the place. */
export function askPlace(request: StructuredRequest, npc: Character, date: number, time: number, text: string): StructuredRequest {
  const next = saturdayFrom(date)
  const shared = sayShared(request, npc, date, time, text)
  // Her own is on campus, and the talk is of that one.
  if (checkUpNote(npc.charId, date, time, text).length) return shared
  const said = { ...shared, user: [shared.user, ...hospitalLines(text, false)].join('\n') }
  const { away } = relationships.read()
  if (!placed.test(text) || (next === date && time === 1 && !visiting().length) || !Object.values(away).some(({ check }) => check === next)) return said
  const [doctor] = doctorNow().split(',')
  return { ...said, user: `${said.user}\nIf the reader means the check-up ${next === date ? 'today' : 'on Saturday'}, it is at ${hospital}, up the tram line, with ${doctor}. Student Health only sees students of the university. A wrong place named by the reader is a slip, and ${npc.firstName} makes nothing more of it.` }
}

/** Tells one of two with a check-up on the same Saturday that they can share it, once the reader brings the other one up. */
function sayShared(request: StructuredRequest, npc: Character, date: number, time: number, text: string): StructuredRequest {
  const next = saturdayFrom(date)
  if (visiting().length || tooSoon(npc.charId, date, time) || (next === date && time === 1)) return request
  const checks = checkUps(next, relationships.read())
  if (!checks.includes(npc.charId)) return request
  const said = [text, ...(conversation(npc.charId)?.messages ?? []).filter(message => message.sender === 'player' && message.date === date && message.time === time).map(message => message.text)].join('\n')
  const others = checks.filter(charId => charId !== npc.charId && new RegExp(`(?<!\\p{L})${nameOf(charId).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?:['’]?s)?(?!\\p{L})`, 'iu').test(said)).map(nameOf)
  if (!others.length || !shares.test(said)) return request
  return { ...request, user: `${request.user}\n${listed(others)} had to leave campus too and ${others.length > 1 ? 'have check-ups' : 'has a check-up'} the same day. It is at ${hospital} as well, which serves all the towns out there, so they can be seen on one visit if everybody is willing. ${npc.firstName} says yes or no to that as she really would.` }
}

export const hangoutCheck: ModHooks['hangoutCheck'] = () => !visiting().length

/** Whether the reader has written to somebody since `date`. */
const wrote = (charId: string, date: number): boolean =>
  !!conversation(charId)?.messages.some(message => message.sender === 'player' && message.date > date)

function put(charId: string, more: Partial<Away>) {
  const state = relationships.read()
  relationships.set({ ...state, away: { ...state.away, [charId]: { ...state.away[charId], ...more } } })
}

/** Counts a Saturday kept or missed. */
export function settleSaturday({ before }: Pick<SlotSettled, 'before'>) {
  const { date, time, cast } = before
  const there = waiting(date).filter(charId => cast.includes(charId))
  const checks = checkedUp(cast, date)
  for (const charId of there) put(charId, { stand: 'heart', misses: 0, met: date })
  if (checks.length > 1 || (checks.length && cast.length > 1)) learnOfEach(checks, cast, date)
  if (time !== 1) return
  for (const charId of waiting(date)) {
    const { stand, misses = 0, met, asked } = relationships.read().away[charId]
    if (met === date) continue
    const stood = before.events.some(event => event.date === date && event.charIds.includes(charId))
    // Nobody waits for a Saturday they never got to ask about.
    if (!stood && asked !== date) continue
    const next = misses + 1
    if (stand === 'heart' && next >= givesUp && !wrote(charId, date - silence) && !relationships.read().partings[charId]) {
      // Her last word follows by text, and only then is she gone.
      put(charId, { stand: 'over', misses: next, left: date, word: date + 4 })
      breakVow(charId, date)
      addMemory(id, charId, { date, type: 'hated', desc: 'the reader stopped coming and stopped writing, after promising to be there' })
      continue
    }
    // The game itself files that she was stood up.
    put(charId, { misses: next, ...(stood ? { stood: date } : {}) })
    if (!stood && next === 1 && !wrote(charId, date - 2)) addMemory(id, charId, { date, type: 'disliked', desc: 'she asked the reader to come out on Saturday and never got an answer' })
  }
}

/** Whoever was there, in the waiting room or before the Dean, knows of every pregnancy it was about, and that the reader knows they do. */
export function learnOfEach(checks: readonly string[], cast: readonly string[], date: number) {
  const state = relationships.read()
  const rumors = { ...state.rumors }
  for (const carrier of checks) {
    const held = Object.hasOwn(rumors, carrier) && !rumors[carrier].over ? rumors[carrier] : undefined
    const who = { ...held?.who }
    for (const one of cast) if (one !== carrier) who[one] = { ...(Object.hasOwn(who, one) ? who[one] : { on: date, said: 0, from: reader }), father: true, seen: true }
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

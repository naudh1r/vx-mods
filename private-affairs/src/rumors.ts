import { addMemory, character, characterInfo, gameFacts, rosterIds, type SlotSettled } from '@vx/modkit/renderer'
import { affectionFor, charKeyOf, dispositionOf, npcFriendsOf, npcPairOf, seededRand, type Character, type NpcRelationshipMap, type StructuredRequest } from '@vx/modkit/shared'
import { daysAlong, reader } from './conception'
import { mayBeAboutReader, pregnantTopic, readerField } from './decide'
import { expecting } from './expecting'
import { id } from './mod'
import { wronged } from './named'
import { relationships, type Effects, type How, type Knower, type Rumor, type State } from './preferences'

/**
 * Who on campus has heard of a pregnancy, and who of them knows the father. It passes from friend
 * to friend, one evening at a time, and the save alone decides how.
 */

export const othersField = 'privateAffairsOthersTold'
export const howField = 'privateAffairsHowTold'

// "Baby" by itself is what lovers call each other.
const childTopic = /\b(?:(?:my|our|your|her|his|their|the|\w+['’]?s) (?:baby|child|kid|bump)|bab(?:y|ies) (?:is|are|was) (?:mine|yours|his|ours)|gender reveal|baby shower|ultrasound|check-?ups?|(?:the|its|baby(?:['’]s)?) (?:father|dad))\b/i
/** Whether a pregnancy may have come up, in however few words. */
export const mayTell = (text: string) => mayBeAboutReader(text) || childTopic.test(text)

type Mood = 'trusted' | 'friend' | 'angry'
/** The daily chance somebody tells a friend, and how many they tell at most. */
const talk: Record<Mood, readonly [number, number]> = { trusted: [0.01, 1], friend: [0.04, 1], angry: [0.1, 3] }
/** Days after which it is old news to anybody but the angry. */
const staleAfter = 14
/** How far along it begins to show, and the daily chance somebody notices, which grows by as much again every four weeks. */
const showsFrom = 56
const notice = 0.02
/** How many have to know before it is all over campus. */
export const allOver = 6

/** Where the game counts a pair as enemies. */
const enmity = 4

const has = (record: object, key: string) => Object.hasOwn(record, key)
const nameOf = (charId: string) => character(charId)?.firstName ?? 'somebody'
const listed = (names: readonly string[]) => names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`

/** What `who` has heard of `carrier`'s pregnancy, the one she has now or the last. */
export function heardOf(who: string, carrier: string, state: State = relationships.read()): Knower | undefined {
  const rumor = has(state.rumors, carrier) ? state.rumors[carrier] : undefined
  return rumor && has(rumor.who, who) ? rumor.who[who] : undefined
}

/** Whether everybody is talking about a pregnancy that is still going on. */
export function isOut(carrier: string, state: State = relationships.read()): boolean {
  return has(state.rumors, carrier) && state.rumors[carrier].out !== undefined && !state.rumors[carrier].over
}

/** Whose pregnancies the reader could tell of: their own, and those they were told of. */
function speakable(state: State): string[] {
  return [...(state.known && has(state.pregnancies, reader) ? [reader] : []), ...Object.keys(state.told)]
}

function moodOf(who: string, carrier: string, knower: Knower, state: State, date: number, pairs: NpcRelationshipMap): Mood {
  const npc = character(who)
  const info = characterInfo(who)
  if (!npc || !info) return 'friend'
  const feels = dispositionOf(affectionFor(info, date, npc))
  const by = state.pregnancies[carrier]?.by
  const enemies = (other?: string) => !!other && other !== reader && (npcPairOf(pairs, who, other)?.affinity ?? 0) <= -enmity
  const sour = feels === 'annoyed' || feels === 'hostile'
  const close = feels === 'devoted' || feels === 'trusted' || info.flags.isLover
  if (carrier === reader ? sour || (knower.father && enemies(by)) : enemies(carrier) || (knower.father && sour)) return 'angry'
  if (knower.hurt && !close) return 'angry'
  return knower.quiet || (carrier === reader && close) ? 'trusted' : 'friend'
}

/** One evening of talk about every pregnancy its carrier knows of. */
export function spreadRumors({ before }: Pick<SlotSettled, 'before'>) {
  const run = gameFacts().playthroughId
  if (before.time !== 1 || !run) return
  const state = relationships.read()
  const { date } = before
  const pairs = before.npcRelationships
  const roster = rosterIds()
  const overlay = before.npcOverlay
  const rumors = { ...state.rumors }
  let changed = false
  for (const [carrier, { by }] of Object.entries(state.pregnancies)) {
    const own = carrier === reader
    const at = own ? undefined : expecting(carrier, date, state)
    if (own ? !state.known : !roster.includes(carrier) || (at?.stage !== 'knows' && at?.stage !== 'told')) continue
    const along = daysAlong(state, carrier, date)!
    const held = has(rumors, carrier) && !rumors[carrier].over ? rumors[carrier] : undefined
    const rumor: Rumor = { ...held, who: { ...held?.who } }
    const { who } = rumor
    const roll = (what: string) => seededRand(`${id}:rumor:v1:${run}:${state.term}:${date}:${carrier}:${what}`)()
    const pick = (from: readonly string[], what: string) => from[Math.floor(roll(what) * from.length)]
    const others = roster.filter(one => one !== carrier)
    if (own) for (const one of Object.keys(state.confided)) who[one] ??= { on: date, said: 0, from: reader, seen: true, ...(one === by ? { father: true } : {}) }
    if (at && !rumor.friend && along >= at.since + 2) {
      rumor.friend = true
      const [closest] = npcFriendsOf(pairs, carrier, others).sort((a, b) => npcPairOf(pairs, carrier, b)!.affinity - npcPairOf(pairs, carrier, a)!.affinity)
      if (closest && !has(who, closest) && roll('friend') < 0.7) {
        who[closest] = { on: date, said: 0, from: carrier, quiet: true, ...(roll('friend-father') < 0.6 ? { father: true } : {}) }
      }
    }
    // Her boyfriend hears with the rest at the latest, knows that it cannot be his, gets the name out of her and keeps it from nobody.
    const him = own ? undefined : wronged(carrier, state)
    if (him && (has(who, him) || rumor.out !== undefined)) {
      const knows = who[him] ?? { on: date, said: 0 }
      who[him] = date > knows.on ? { ...knows, father: true } : knows
      if (date >= knows.on + 3) rumor.named = true
    }
    // Whoever hears today says nothing before tomorrow.
    for (const [one, knower] of Object.entries(who)) {
      if (knower.on >= date || !roster.includes(one)) continue
      const mood = moodOf(one, carrier, knower, state, date, pairs)
      const [chance, most] = talk[mood]
      if (knower.said >= most || (mood !== 'angry' && date - knower.on >= staleAfter) || roll(`tell:${one}`) >= chance) continue
      const friends = npcFriendsOf(pairs, one, others)
      const open = friends.filter(friend => !has(who, friend))
      const to = pick(open.length || !knower.father ? open : friends.filter(friend => !who[friend].father), `to:${one}`)
      if (!to) continue
      who[one] = { ...who[one], said: knower.said + 1 }
      const names = knower.father && roll(`names:${one}`) < 0.6
      if (!has(who, to)) who[to] = { on: date, said: 0, from: one, ...(names || to === by ? { father: true } : {}) }
      else if (names) who[to] = { ...who[to], father: true }
    }
    if (along >= showsFrom && roll('shows') < notice * (1 + (along - showsFrom) / 28)) {
      const around = own ? before.cast : overlay?.groups.filter(group => group.members.includes(carrier)).flatMap(group => group.members) ?? []
      const blind = others.filter(one => !has(who, one))
      const near = blind.filter(one => around.includes(one))
      const sees = pick(near.length ? near : blind, 'sees')
      if (sees) who[sees] = { on: date, said: 0, ...(sees === by ? { father: true } : {}) }
    }
    if (rumor.out === undefined && Object.keys(who).length >= allOver) rumor.out = date
    for (const [one, knower] of Object.entries(who)) {
      const taken = !knower.hurt && !knower.seen && knower.from !== reader && !(own && has(state.confided, one)) ? takenHard(one, carrier, by, knower, state) : undefined
      if (!taken) continue
      who[one] = { ...knower, hurt: true }
      addMemory(id, one, { date, ...taken })
    }
    rumors[carrier] = rumor
    changed = true
  }
  if (changed) relationships.set({ ...state, rumors })
}

/** What hearing it from somebody else does to the father, a lover or a crush. */
function takenHard(who: string, carrier: string, by: string, { father, from }: Knower, state: State): { type: 'hated' | 'disliked'; desc: string } | undefined {
  const flags = characterInfo(who)?.flags
  const heard = from ? `heard from ${nameOf(from)}` : 'worked out alone'
  if (carrier === reader) {
    if (who === by) return { type: 'disliked', desc: `${nameOf(who)} ${heard} that the reader is pregnant, and not from the reader` }
    if (!flags?.isLover) return undefined
    return father && !flags.harem ? { type: 'hated', desc: `${nameOf(who)} ${heard} that the reader is pregnant and that ${nameOf(by)} is the father` }
      : { type: 'disliked', desc: `${nameOf(who)} ${heard} that the reader is pregnant, and not from the reader` }
  }
  // Nothing of hers may reach the reader before she says it herself.
  if (!father || !has(state.told, carrier) || !(flags?.isLover || flags?.hasCrush)) return undefined
  return { type: flags.isLover && !flags.harem ? 'hated' : 'disliked', desc: `${nameOf(who)} ${heard} that the reader got ${nameOf(carrier)} pregnant` }
}

/** What somebody has heard of a pregnancy of anybody else but the reader. */
export function heardLines(npc: Character, cast: readonly string[], date: number, text: string, where: 'scene' | 'group' | 'dm'): string[] {
  const state = relationships.read()
  const { charId, firstName: name } = npc
  const raised = pregnantTopic.test(text) || childTopic.test(text)
  return Object.entries(state.rumors).flatMap(([carrier, rumor]) => {
    const knower = carrier === reader || carrier === charId ? undefined : heardOf(charId, carrier, state)
    if (!knower) return []
    const her = nameOf(carrier)
    const fresh = date - knower.on < staleAfter
    const ending = has(state.endings, carrier) ? state.endings[carrier] : undefined
    // Until she says it is over, nothing about it may read as past.
    const untold = !!rumor.over && !!ending?.knew && !ending.known
    if (rumor.over && ending?.knew && !untold) return raised ? [`${name} heard that ${her} was pregnant, and knows no more than that or how things stand now. ${name} never guesses at it.`] : []
    if (!has(state.told, carrier) && !untold) {
      return where !== 'group' && (raised || (fresh && !rumor.over)) ? [`${name} knows something about ${her} that the reader does not. ${name} never says or hints what it is, and at most tells the reader to talk to ${her}.`] : []
    }
    const him = wronged(carrier, state)
    const father = him === charId ? `, by somebody else, as the two have never slept together${knower.father ? '. He has got out of her that it is the reader' : ', and does not know by whom'}`
      : knower.father ? ' and that the reader is the father' : him ? `, and takes it for ${nameOf(him)}'s` : ', but not who the father is'
    const how = knower.from === reader ? 'knows from the reader' : `has heard${knower.from ? ` from ${nameOf(knower.from)}` : ''}`
    if (where === 'group') {
      return raised || cast.includes(carrier) ? [`${name} ${how} that ${her} is pregnant${father}, and says nothing of it in front of anybody who does not know.`] : []
    }
    if (!raised && (knower.seen || !(fresh || knower.hurt))) return []
    return [`${name} ${how} that ${her} is pregnant${father}. ${knower.seen ? 'The reader knows that.' : `${unseen(name, where)}`}`]
  })
}

const unseen = (name: string, where: 'scene' | 'dm') =>
  `The reader has no idea of that, unless ${where === 'dm' ? 'RECENT MESSAGES' : 'SCENE SO FAR'} shows it. ${name} may bring it up, in whatever way fits how ${name} feels about it.`

/** The reader's own pregnancy, for somebody who has it from anybody but them. */
export function overheardLine(npc: Character, date: number, raised: boolean, where: 'scene' | 'group' | 'dm', shown = false): string | undefined {
  const state = relationships.read()
  const { charId, firstName: name } = npc
  const knower = heardOf(charId, reader, state)
  if (!knower || has(state.confided, charId)) return undefined
  const by = state.pregnancies[reader]?.by
  const father = by === charId ? `${name} is the father, and has worked out as much` : !knower.father ? `${name} has not heard who the father is` : `${name} has heard that ${nameOf(by)} is the father`
  const what = `${name} has heard${knower.from ? ` from ${nameOf(knower.from)}` : ''} that the reader is pregnant. ${father}.`
  if (where === 'group') return raised ? `${what} ${name} says nothing of it in front of anybody who does not know.` : ''
  if (!raised && (knower.seen || !(date - knower.on < staleAfter || knower.hurt))) return ''
  return `${what} ${knower.seen ? 'The reader knows that.' : unseen(name, where)} What to do about it is the reader's own decision. Do not bring in a birth${shown ? '' : ' or the university finding out'}.`
}

/** Who besides the reader she is said to have told, or who else of the scene knows. */
export function sharedWith(carrier: string, cast?: readonly string[]): string {
  const { rumors } = relationships.read()
  if (!has(rumors, carrier) || rumors[carrier].over) return ''
  return listed(Object.entries(rumors[carrier].who).filter(([one, { from }]) => cast ? cast.includes(one) : from === carrier).map(([one]) => nameOf(one)))
}

/** Asks whom the reader told of whose pregnancy, and how. */
/** The word a reply says a pregnancy's father has been named with. */
const fatherOf = (carrier: string) => { const her = carrier === reader ? undefined : character(carrier); return `father_${her ? charKeyOf(her.firstName, her.lastName) : 'reader'}` }

export function askRumors(request: StructuredRequest, cast: readonly Character[], text: string, dm = false): StructuredRequest {
  if (!mayTell(text)) return request
  const state = relationships.read()
  const { properties, required } = request.schema.schema
  if (!properties || typeof properties !== 'object' || !Array.isArray(required)) return request
  const keyOf = (npc: Character) => charKeyOf(npc.firstName, npc.lastName)
  const about = speakable(state).flatMap(carrier => carrier === reader ? [] : character(carrier) ?? [])
    .filter(her => cast.some(npc => npc !== her && npc.charId !== her.charId && !heardOf(npc.charId, her.charId, state)?.seen))
  const alone = cast.length === 1 ? cast[0] : undefined
  const where = dm ? 'RECENT MESSAGES or the new reply' : 'SCENE SO FAR'
  const fields: Record<string, unknown> = {}
  const rules: string[] = []
  if (about.length) {
    fields[othersField] = { type: 'array', items: { type: 'object', additionalProperties: false, required: ['who', 'about'],
      properties: { who: { type: 'string', enum: cast.map(keyOf) }, about: { type: 'string', enum: about.map(keyOf) } } } }
    rules.push(`For ${othersField}, list everybody the reader has told, in ${where}, that somebody else is pregnant, and about is whose pregnancy it is. A guess, a joke or a hint does not count. Otherwise return [].`)
  }
  if (alone && speakable(state).some(carrier => carrier !== alone.charId)) {
    const { firstName: name } = alone
    // With more than one to talk of, a father is named for each of them.
    const several = speakable(state).filter(carrier => carrier !== alone.charId)
    const fathers = several.length > 1 ? several.map(fatherOf) : ['father']
    fields[howField] = { type: 'array', items: { type: 'string', enum: [...fathers, 'secret', 'knew'] } }
    rules.push(`For ${howField}, list what holds in ${where} of a pregnancy the reader and ${name} talked about, other than one of ${name}'s own: ${several.length > 1 ? `${fathers.join(', ')} for each one whose father the reader has named, all of them where the reader has said it of all` : 'father if the reader has said who the father is'}, secret if ${name} has agreed to keep it to themselves, knew if ${name} has let the reader see that ${name} had already heard of it. Otherwise return [].`)
  }
  return !rules.length ? request : { ...request, user: [request.user, ...rules].join('\n'), schema: { ...request.schema, schema: {
    ...request.schema.schema, properties: { ...properties, ...fields }, required: [...required, ...Object.keys(fields)]
  } } }
}

/** What a reply says `npc` was told of others' pregnancies, and how. */
export function rumorsSaid(npc: Character, response: object): Pick<Effects, 'others' | 'how' | 'fathers'> {
  const state = relationships.read()
  const reply = response as Record<string, unknown>
  const rows: unknown = reply[othersField]
  const flags: unknown = reply[howField]
  const key = charKeyOf(npc.firstName, npc.lastName)
  const others = !Array.isArray(rows) ? [] : speakable(state).filter(carrier => {
    const her = character(carrier)
    return her && carrier !== npc.charId && !heardOf(npc.charId, carrier, state)?.seen
      && rows.some(row => row?.who === key && row?.about === charKeyOf(her.firstName, her.lastName))
  })
  const how = (['father', 'secret', 'knew'] as const).filter(one => Array.isArray(flags) && flags.includes(one))
  const fathers = speakable(state).filter(carrier => carrier !== npc.charId && Array.isArray(flags) && flags.includes(fatherOf(carrier)))
  return { ...(others.length ? { others } : {}), ...(how.length ? { how } : {}), ...(fathers.length ? { fathers } : {}) }
}

/** Files that somebody was told, or what they said to it. */
export function applyRumors(charId: string, { readerTold, others = [], how = [], fathers = [] }: Pick<Effects, 'readerTold' | 'others' | 'how' | 'fathers'>, today: number) {
  const state = relationships.read()
  const open = speakable(state)
  const told = [...(readerTold ? [reader] : []), ...others].filter(carrier => open.includes(carrier) && carrier !== charId)
  const known = open.filter(carrier => carrier !== charId && (heardOf(charId, carrier, state) || told.includes(carrier)))
  // Naming a father says whose only where one pregnancy can be meant.
  const about = told.length ? told : known
  const meant = [...about, ...known.filter(carrier => fathers.includes(carrier) && !about.includes(carrier))]
  if (!meant.length || (!told.length && !how.length && !fathers.length)) return
  const said = (one: How) => how.includes(one)
  const rumors = { ...state.rumors }
  for (const carrier of meant) {
    const held = has(rumors, carrier) && !rumors[carrier].over ? rumors[carrier] : undefined
    const was = held && has(held.who, charId) ? held.who[charId] : undefined
    const father = was?.father || state.pregnancies[carrier]?.by === charId || fathers.includes(carrier) || (said('father') && about.length === 1 && about.includes(carrier))
    rumors[carrier] = { ...held, who: { ...held?.who, [charId]: {
      ...(was ?? { on: today, said: 0, from: reader }), ...(father ? { father: true } : {}),
      ...(said('secret') && about.includes(carrier) ? { quiet: true } : {}), ...(told.includes(carrier) || (said('knew') && about.includes(carrier)) ? { seen: true } : {})
    } } }
  }
  relationships.set({ ...state, rumors })
}

/** Whether the scene just finished had the reader and somebody talk of what they heard. */
export function talkedOver(ledger: object | null): boolean {
  const reply = (ledger ?? {}) as Record<string, unknown>
  const some = (value: unknown) => value === true || (Array.isArray(value) && value.length > 0)
  return some(reply[readerField]) || some(reply[othersField]) || (Array.isArray(reply[howField]) && reply[howField].includes('knew'))
}

/** Marks that somebody has let the reader see what they heard. */
export function markSeen(charId: string, carrier: string) {
  const state = relationships.read()
  const knower = heardOf(charId, carrier, state)
  if (knower && !knower.seen) relationships.set({ ...state, rumors: { ...state.rumors, [carrier]: { ...state.rumors[carrier], who: { ...state.rumors[carrier].who, [charId]: { ...knower, seen: true } } } } })
}

/** The pregnancy somebody took hard and has not brought up, to text the reader about. */
export function confronts(charId: string, state: State): { carrier: string; about: string } | undefined {
  for (const carrier of speakable(state)) {
    const knower = heardOf(charId, carrier, state)
    if (!knower?.hurt || knower.seen || state.rumors[carrier].over) continue
    const from = knower.from ? ` from ${nameOf(knower.from)}` : ''
    return { carrier, about: carrier === reader ? `having heard${from} that the reader is pregnant, and wanting to hear it from the reader`
      : `having heard${from} that the reader got ${nameOf(carrier)} pregnant, and wanting to hear it from the reader` }
  }
  return undefined
}

/** Whose pregnancy campus has begun to talk about, until a report says so. */
export function unaired(state: State = relationships.read()): string[] {
  return speakable(state).filter(carrier => isOut(carrier, state) && !state.rumors[carrier].aired)
}

export function airRumors() {
  const state = relationships.read()
  const due = unaired(state)
  if (due.length) relationships.set({ ...state, rumors: { ...state.rumors, ...Object.fromEntries(due.map(carrier => [carrier, { ...state.rumors[carrier], aired: true }])) } })
}

/** Whom the reader knows to have heard of it. */
export function knowers(carrier: string, state: State): string[] {
  const rumor = has(state.rumors, carrier) ? state.rumors[carrier].who : {}
  const all = [...(carrier === reader ? Object.keys(state.confided) : []), ...Object.keys(rumor).filter(one => rumor[one].seen)]
  return [...new Set(all)].filter(one => !!character(one))
}
export const knownBy = (carrier: string, state: State): string[] => knowers(carrier, state).map(one => character(one)!.firstName)

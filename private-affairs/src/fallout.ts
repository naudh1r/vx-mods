import { addMemory, character, characterInfo, gameFacts, rosterIds, type SlotSettled } from '@vx/modkit/renderer'
import { npcFriendsOf, npcPairOf, seededRand, type Character, type StructuredRequest } from '@vx/modkit/shared'
import { id } from './mod'
import { relationships, type Blames, type State } from './preferences'
import { heardOf } from './rumors'

/** What leaving somebody on their own after they were expelled costs the reader among those who hear of it. */

/** How long it takes a friend to hear, and campus to put it together with who the father is. */
const friendsHear = 4
const campusHears = 7
/** After this it is nobody's news. */
const oldNews = 28
/** The affinity from which a friend is a close one. */
const closeAt = 7

const has = (record: object, key: string) => Object.hasOwn(record, key)
const nameOf = (charId: string) => character(charId)?.firstName ?? 'somebody'

/** Whether the reader has left anybody on their own. */
/** What had become of her when the reader left her on her own. */
const afterwards = (charId: string) => relationships.read().away[charId]?.moved ? 'after she had moved away to have the baby' : 'after she was expelled'
export const abandoned = (state: State = relationships.read()): string[] => Object.keys(state.away).filter(charId => state.away[charId].left !== undefined)
/** What somebody holds against the reader, until they have had it out. */
export const grudge = (charId: string, state: State = relationships.read()): Blames | undefined => has(state.blamed, charId) ? state.blamed[charId] : undefined

/** Each evening: whoever hears of it today, from her or on campus. */
export function settleFallout({ before }: Pick<SlotSettled, 'before'>) {
  if (before.time !== 1) return
  const { date } = before
  for (const her of abandoned()) {
    const { left } = relationships.read().away[her]
    if (left === undefined || date <= left || date > left + oldNews) continue
    const roster = rosterIds().filter(one => one !== her)
    const friends = npcFriendsOf(before.npcRelationships, her, roster)
    for (const one of roster) {
      const state = relationships.read()
      // One thing at a time, but having had it out over one is no pass for the next.
      const old = grudge(one, state)
      if (old && (old.about === her || !old.talked)) continue
      const friend = friends.includes(one)
      const due = friend ? left + 1 + Math.floor(seededRand(`${id}:fallout:v1:${gameFacts().playthroughId}:${state.term}:${her}:${one}`)() * friendsHear)
        : heardOf(one, her, state)?.father ? left + campusHears : Infinity
      if (date < due) continue
      const lover = characterInfo(one)?.flags.isLover === true
      const close = friend && (npcPairOf(before.npcRelationships, one, her)?.affinity ?? 0) >= closeAt
      relationships.set({ ...state, blamed: { ...state.blamed, [one]: { about: her, on: date, ...(friend ? { friend: true as const } : {}), ...(close ? { close: true as const } : {}) } } })
      addMemory(id, one, { date, type: lover || close ? 'hated' : 'disliked', desc: `the reader left ${nameOf(her)} on her own ${afterwards(her)}` })
    }
  }
}

/** What a lover who has heard has yet to confront the reader with. */
export function confrontsOver(charId: string, state: State): string | undefined {
  const own = grudge(charId, state)
  return own && !own.asked && !own.talked && characterInfo(charId)?.flags.isLover
    ? `confronting the reader over having left ${nameOf(own.about)} on her own ${afterwards(own.about)}, which ${nameOf(charId)} has just heard ${own.friend ? `from ${nameOf(own.about)} herself` : 'on campus'}` : undefined
}
export function confronted(charId: string) {
  const state = relationships.read()
  if (has(state.blamed, charId)) relationships.set({ ...state, blamed: { ...state.blamed, [charId]: { ...state.blamed[charId], asked: true } } })
}

/** What a scene or text alone with somebody who holds it against the reader is told. */
export function falloutLines(npc: Character, dm: boolean): string[] {
  const own = grudge(npc.charId)
  if (!own) return []
  const { firstName: name } = npc
  const her = nameOf(own.about)
  const lover = characterInfo(npc.charId)?.flags.isLover === true
  const what = `${name} ${own.friend ? `is ${own.close ? 'a close' : 'a'} friend of ${her}'s and knows from her` : 'has heard on campus'} that the reader left ${her} on her own ${afterwards(own.about)}.`
  if (own.talked) return [`${what} The two have had it out. It is not forgotten, but ${name} does not start over with it.`]
  if (!lover) return [`${what} ${name} thinks less of the reader for it, keeps more of a distance and says why if asked. Only something real from the reader changes that.`]
  return [`${what} It has ${name} asking who the reader is, and whether to stay with them at all${own.close ? `, and ${name} is firmly on ${her}'s side` : ''}. This is about how the reader treats people, not jealousy, so an open relationship is no answer to it. Unless ${dm ? 'RECENT MESSAGES' : 'SCENE SO FAR'} already shows it, ${name} brings it up and wants to hear why. What the reader says to it decides, judged as ${name} really would: owning up to it may win ${name} over, slowly; an excuse, a joke or a shrug may be the end of it. If ${name} ends the relationship, ${name} says so in plain words. Decide nothing before the reader has answered.`]
}

const talkField = 'privateAffairsHadItOut'
/** Asks whether the two have had it out. */
export function askFallout(request: StructuredRequest, npc: Character | undefined, dm: boolean): StructuredRequest {
  const own = npc && grudge(npc.charId)
  const { properties, required } = request.schema.schema
  if (!own || own.talked || !properties || typeof properties !== 'object' || !Array.isArray(required)) return request
  return { ...request,
    user: `${request.user}\nFor ${talkField}, return true only if, in ${dm ? 'RECENT MESSAGES or the new reply' : 'SCENE SO FAR'}, the reader has given ${npc.firstName} an answer on having left ${nameOf(own.about)} on her own, and ${npc.firstName} has said what it means for the two of them. Otherwise return false.`,
    schema: { ...request.schema, schema: { ...request.schema.schema, properties: { ...properties, [talkField]: { type: 'boolean' } }, required: [...required, talkField] } } }
}
export const talkedOut = (reply: object): boolean => (reply as Record<string, unknown>)[talkField] === true
export function settleTalk(charId: string) {
  const state = relationships.read()
  if (has(state.blamed, charId)) {
    relationships.set({ ...state, blamed: { ...state.blamed, [charId]: { ...state.blamed[charId], talked: true } } })
  }
}

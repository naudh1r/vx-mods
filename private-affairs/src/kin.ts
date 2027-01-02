import { addMemory, character, characterInfo, clock, conversation, gameFacts, leaveCampus, scene, type SlotReport, type SlotSettled } from '@vx/modkit/renderer'
import { READER_SPEAKER, charKeyOf, seededRand, type Character, type SceneLine, type StructuredRequest } from '@vx/modkit/shared'
import { reader } from './conception'
import { coming, familyNews, familyTold, noHome, promised, taken, type FamilyTopic } from './family'
import { id } from './mod'
import { relationships, type Baby, type Effects, type First, type Parting, type State } from './preferences'

/**
 * A child of the reader's as it grows, and what the reader is to it and its mother: there for good, or not.
 * Where they are not, she goes on to a life of her own.
 */

const has = (record: object, key: string) => Object.hasOwn(record, key)
const nameOf = (charId: string) => character(charId)?.firstName ?? 'Somebody'
const kidOf = (charId: string, state: State): Baby | undefined => {
  const kid = has(state.babies, charId) ? state.babies[charId].at(-1) : undefined
  return kid && !kid.adopted ? kid : undefined
}
const year = 365

// ---- growing up

/** The first times there are, in the days they may come, and how each reads after the child. */
const firsts: Record<First, { days: readonly [number, number]; does: string; did: string; report: string }> = {
  smile: { days: [40, 60], does: 'smiles at somebody for the very first time', did: 'has smiled for the first time', report: 'first smile' },
  crawl: { days: [220, 270], does: 'crawls for the very first time', did: 'has started to crawl', report: 'first crawl' },
  step: { days: [330, 420], does: 'takes a first step alone', did: 'has taken a first step', report: 'first step' },
  word: { days: [350, 450], does: 'says a first word that anybody can make out', did: 'has said a first word', report: 'first word' }
}
/** The day of each, off the child itself, so no reload moves it. */
function dayOf(charId: string, kid: Baby, first: First): number {
  const [from, to] = firsts[first].days
  const mark = kid.look ? `${kid.look.hair}${kid.look.eyes}` : ''
  return kid.on + from + Math.floor(seededRand(`${id}:first:v1:${gameFacts().playthroughId}:${charId}:${first}:${mark}${kid.sex ?? ''}`)() * (to - from + 1))
}
/** Whoever has the reader as a part of it. */
const together = (charId: string, state: State) => { const stand = has(state.away, charId) ? state.away[charId].stand : undefined; return stand === 'heart' || stand === 'seen' }
/** The first time that comes on a visit: one that would have come within the week. */
function firstOn(charId: string, date: number, state: State): First | undefined {
  const kid = kidOf(charId, state)
  return kid?.knows ? (Object.keys(firsts) as First[]).find(one => { const day = kid.firsts?.[one] ? NaN : dayOf(charId, kid, one); return date >= day - 6 && date <= day }) : undefined
}
/** The one the reader has missed and not been told of. */
function firstMissed(charId: string, date: number, state: State): First | undefined {
  const kid = kidOf(charId, state)
  return kid?.knows && kid.said && together(charId, state) ? (Object.keys(firsts) as First[]).find(one => { const day = kid.firsts?.[one] ? NaN : dayOf(charId, kid, one); return day >= 0 && date > day && date <= day + 14 }) : undefined
}

/** Which birthday a Saturday is kept for: the one within three days of it. */
export function birthdayOn(charId: string, date: number, state: State = relationships.read()): number | undefined {
  const kid = kidOf(charId, state)
  const turns = kid?.knows ? Math.round((date - kid.on) / year) : 0
  return kid && turns > 0 && Math.abs(date - kid.on - turns * year) <= 3 ? turns : undefined
}

const counted = ['', 'one', 'two', 'three', 'four', 'five']
const ordinal = ['', 'first', 'second', 'third', 'fourth', 'fifth']
/** What a child is called by its age: a baby boy, a two-year-old girl. */
export function childAs({ name, sex }: Pick<Baby, 'name' | 'sex'>, days = 0): string {
  const years = Math.floor(days / year)
  return `a ${years ? `${counted[years] ?? years}-year-old${sex ? ` ${sex}` : ' child'}` : `baby${sex ? ` ${sex}` : ''}`}${name ? ` named ${name}` : ''}`
}
/** What a child of that age does all day. */
export function growth(charId: string, kid: Baby, date: number): string {
  const by = (one: First) => date >= dayOf(charId, kid, one) || !!kid.firsts?.[one]
  const days = date - kid.on
  if (!by('smile')) return 'It is shown as a baby so small is: asleep, fed, carried about, and too little to smile yet.'
  if (!by('crawl')) return days < 150 ? 'It is shown as a baby that age is: awake for longer, smiling at faces, grabbing at fingers and hair.' : 'It is shown as a baby that age is: laughing, rolling over, sitting up with help and putting everything in its mouth. It does not crawl yet.'
  if (!by('step')) return `It is shown as a child that age is: crawling after everything, pulling itself up on furniture and babbling. It does not walk${by('word') ? ' yet and has a word or two' : ' or talk yet'}.`
  return days < 2 * year ? `It is shown as a child that age is: up on unsteady feet and into everything, ${by('word') ? 'with a few words it uses for all sorts of things' : 'babbling, with no real words yet'}.`
    : 'It is shown as a child that age is: running, talking in short, stubborn sentences and asking why.'
}
/** How well it knows the reader, once it is old enough to tell people apart. */
export function bond(kid: Baby, date: number): string {
  if (date - kid.on < 180) return ''
  const known = (kid.visits ?? 0) >= 4 && kid.seen !== undefined && date - kid.seen <= 60
  return known ? ' It knows the reader well, and lights up at them.' : (kid.visits ?? 0) ? ' It has seen the reader now and then, and needs a while to warm to them again.' : ' It does not know the reader, and is shy of them.'
}

/** What a Saturday with her is told of the child besides. */
export function kidTrip(cast: readonly string[], date: number): string[] {
  const state = relationships.read()
  return cast.flatMap(charId => {
    const kid = kidOf(charId, state)
    if (!kid?.knows || !together(charId, state)) return []
    const name = nameOf(charId)
    const called = kid.name ?? 'the baby'
    const first = firstOn(charId, date, state)
    const turns = birthdayOn(charId, date, state)
    return [`${called} is with ${name} on this visit, and has a part in it, unless anything intimate is about to happen.`
      + (turns ? ` It is kept as ${called}'s ${ordinal[turns] ?? 'latest'} birthday: there is a small cake, a candle and a present or two.` : '')
      + (first ? ` At some point in it, once and out of nowhere, ${called} ${firsts[first].does}, and the reader is there to see it.` : '')]
  })
}

/** What asking for a Saturday adds where it is a birthday. */
export const birthdayAsk = (charId: string, date: number): string => {
  const turns = birthdayOn(charId, date)
  const kid = kidOf(charId, relationships.read())
  return turns ? `. It is ${kid?.name ?? 'the baby'}'s ${ordinal[turns] ?? 'next'} birthday they would keep that day, and she wants the reader there for it` : ''
}

function putKid(charId: string, more: Partial<Baby>) {
  const state = relationships.read()
  const all = state.babies[charId]
  if (all?.length) relationships.set({ ...state, babies: { ...state.babies, [charId]: [...all.slice(0, -1), { ...all.at(-1)!, ...more }] } })
}

// ---- there for good, or not

const topic = /\b(?:dad|daddy|father(?:hood)?|parent(?:s|ing)?|co-?parent\w*|raise|raising|adopt\w*|be there for|(?:can['’]?t|cannot|can not) (?:do|be|keep doing) (?:this|a|the|it)|not ready|let (?:you|her|me|us) go|end (?:this|things|it)|stop (?:this|coming|seeing|doing)|(?:our|the|your|my) (?:future|family|bab(?:y|ies)|kid|child|son|daughter)|commit\w*|promis\w*|i['’]?m in|saturdays?|move on|moving on)\b/i

/** Whether what the reader is to her and the child is a thing between the two of them. */
export function open(charId: string, state: State = relationships.read()): boolean {
  if (charId === reader || state.partings[charId]?.done || (has(state.decisions, charId) && state.decisions[charId].what === 'end')) return false
  return (has(state.pregnancies, charId) && has(state.told, charId)) || !!kidOf(charId, state)?.knows
}
/** A child can only be given up before it is born or in its first weeks, and never against a promise. */
const mayAdopt = (charId: string, date: number, state: State) => {
  const kid = kidOf(charId, state)
  return !promised(charId, state) && (has(state.pregnancies, charId) ? has(state.told, charId) : !!kid && date >= kid.on && date - kid.on <= 42)
}
/** One whose family has given her up has none to go home to. */
const paths = (charId: string, date: number, state: State): Parting['how'][] => ['someone', ...(noHome(charId, state) ? [] : ['family' as const]), ...(mayAdopt(charId, date, state) ? ['adoption' as const] : [])]
const pathWords: Record<Parting['how'], string> = {
  someone: 'somebody new in her life, who takes the child on as well',
  family: 'her family, who take her in and look after the two',
  adoption: 'an adoption by a family who long for a child, and her degree at a university in another city'
}
const unsaid = 'Never choose "adoption" unless she has said so herself.'
const child = "(?:him|her|it|them|the (?:baby|child|kid)|(?:our|my) (?:baby|child|kid|son|daughter))"
/** Giving the child to others in so many words. Moving house, a cat or her own childhood is none of it. */
const adoption = new RegExp(`\\badopt(?!\\w* (?:a|an|the|some|another) (?:\\w+ )?(?:cat|kitten|dog|puppy|pet|rabbit|bunny))\\w*|\\bg[ia]v(?:e|en|ing) ${child} (?:up|away)\\b|\\b(?:a|another|some|any) (?:\\w+ )?(?:family|couple|parents)\\b[^.!?\\n]{0,40}\\b(?:raise|take|have|want|love|adopt|keep) ${child}\\b|\\b${child} (?:to|with|by) (?:a|another|some) (?:\\w+ )?(?:family|couple|parents)\\b`, 'i')
const proposal = (text: string) => adoption.test(text.replace(/\b(?:(?:i|we) (?:was|were|got|am) (?:also |actually |both )?|i['’]m |being |having been |was |were )adopted\b|\badopt(?:ed|ing)? (?:myself|me|us)\b|\bmy (?:own )?adoption\b/gi, ''))

// A string follows the pregnancy until birth. A number follows the child's birth date.
export function adoptionTarget(charId: string, date: number, state: State) {
  const pregnancy = state.pregnancies[charId]
  if (pregnancy) return pregnancy.mark ?? String(pregnancy.since)
  const baby = kidOf(charId, state)
  return baby && date >= baby.on && date - baby.on <= 42 ? baby.on : undefined
}

function adopt(charId: string, target: Parting['target']) {
  const state = relationships.read()
  if (typeof target !== 'number' || !state.babies[charId]) return
  const kids = state.babies[charId].map(kid => kid.on === target ? { ...kid, adopted: true as const } : kid)
  relationships.set({ ...state, babies: { ...state.babies, [charId]: kids } })
}

/** Whether giving the child up is something she has brought up, in what she has just written or a little before. */
function broughtUp(charId: string, response: object): boolean {
  const { texts, messages } = response as { texts?: unknown; messages?: unknown }
  const npc = character(charId)
  const key = npc && charKeyOf(npc.firstName, npc.lastName)
  return [texts, messages].flat().some(text => typeof text === 'string' && proposal(text))
    || !!scene()?.lines.some(({ speaker, text }) => speaker === key && proposal(text))
    || !!conversation(charId)?.messages.slice(-20).some(({ sender, text }) => sender === 'contact' && proposal(text))
}
const choices = (charId: string, date: number, state: State) => paths(charId, date, state).map(how => `"${how}" is ${pathWords[how]}`).join('; ')
const fallback: Record<Parting['how'], string> = { someone: 'living up the tram line with somebody who makes her laugh', family: 'living with her family, who look after her', adoption: 'finishing her degree at a university in another city' }

/** What a scene or a text with her is told of it, once the talk comes near. */
export function vowLines({ charId, firstName: name }: Character, date: number, text: string): string[] {
  const state = relationships.read()
  const parting = state.partings[charId]
  if (parting?.done || parting && parting.until === undefined) return [`The reader and ${name} have settled between them that the reader is no part of this, and there are no hard feelings.${parting.how === 'adoption' ? ` The child ${kidOf(charId, state) ? 'goes' : has(state.pregnancies, charId) ? 'will go' : 'has gone'} to a family who longed for one, which ${name} decided herself and stands by.` : ''}`]
  if (!open(charId, state)) return []
  const back = `She can still change her mind if she believes the reader's promise to be there${taken(charId, state) ? '' : ' or the reader visits on Saturday'}.`
  if (taken(charId, state)) return [`${name}'s family have taken her home over the baby and keep her there. They will not hear of the reader, so nobody can visit her, but she still has her phone. ${back} She would then walk out on them for good, and find a small place of her own up the tram line.`]
  if (parting?.why === 'family') return [`${name}'s family want her home with them, and ${parting.said ? 'she has told the reader that ' : ''}she is thinking of going. ${back}`]
  if (parting) return [`${name} has told the reader that she cannot go on waiting for them, and that she means to be ${parting.now} before long. ${back}`]
  if (!topic.test(text)) return []
  if (has(state.vows, charId)) return [`The reader has promised ${name} to be there for good, as the father. She holds them to it.`]
  return [`What the reader is going to be to ${name} and the child is not settled between them. If the reader promises to be there for good, she believes it or not as she really would. If the reader lets her know that they cannot be, she takes it as she really would too, and may fight it. Only once she has come to accept it do the two stop, on decent terms, and then what comes next is hers to say, as fits her: ${paths(charId, date, state).map(how => pathWords[how]).join(', or ')}. She never settles it for the reader.`]
}

const groupField = 'privateAffairsPromise'
const commitment = /\b(?:promis\w*|raise|raising|be there|stand by|father|dad|for good|always|forever|saturdays?)\b/i

export function askPromise(request: StructuredRequest, cast: Character[], transcript: string) {
  const schema = request.schema.schema
  if (!Array.isArray(schema.required) || !schema.properties || typeof schema.properties !== 'object' ||
      !commitment.test(transcript) || !cast.some(c => open(c.charId))) return request
  return { ...request, user: request.user + '\nFor ' + groupField + ', copy the complete READER line without speaker label only if they address one person by name and promise lasting support as a parent, accepted by that person. Otherwise return an empty string.',
    schema: { ...request.schema, schema: { ...schema, properties: { ...schema.properties, [groupField]: { type: 'string' } }, required: [...schema.required, groupField] } } }
}

export function settlePromise({ before, ledger, closingCast }: SlotSettled) {
  if (!ledger || !(groupField in ledger) || closingCast.length < 2) return
  const quote = ledger[groupField]
  if (typeof quote !== 'string' || !commitment.test(quote) || /\b(?:maybe|might|not ready|cannot|can['’]?t|won['’]?t|don['’]?t|no promises)\b/i.test(quote) || ![...before.sceneLog, ...before.pendingLines].some(line =>
    !line.status && line.speaker === READER_SPEAKER && line.text.trim() === quote.trim())) return
  const words = quote.toLowerCase().split(/[^\p{L}\p{N}'-]+/u)
  const named = closingCast.filter(c => words.includes(c.firstName.toLowerCase()))
  if (named.length !== 1) return
  const { charId } = named[0]
  const state = relationships.read()
  if (state.vows[charId] && !state.partings[charId] && state.away[charId]?.stand !== 'over') return
  applyVow(charId, { vow: 'in' }, before.date)
}

const vowField = 'privateAffairsVow'
const what = 'one short lowercase phrase that reads after "she is now" and starts with an -ing verb, like "living with her parents by the sea and working mornings". It is somewhere other than Veridan and says nothing of a baby'
/** Asks whether the two have settled it. */
export function askVow(request: StructuredRequest, npc: Character | undefined, date: number, text: string, dm: boolean): StructuredRequest {
  const { properties, required } = request.schema.schema
  const state = relationships.read()
  if (!npc || !open(npc.charId, state) || (state.partings[npc.charId] && state.partings[npc.charId].until === undefined && state.partings[npc.charId].on !== date) || !(topic.test(text) || state.partings[npc.charId] || coming(npc.charId, state))
    || !properties || typeof properties !== 'object' || vowField in properties || !Array.isArray(required)) return request
  const { charId, firstName: name } = npc
  const where = dm ? `RECENT MESSAGES and ${name}'s new reply` : 'SCENE SO FAR'
  const next = paths(charId, date, state)
  const back = state.away[charId]?.stand === 'over'
  return { ...request, user: `${request.user}\nFor ${vowField}, say what the reader and ${name} have settled in ${where} about what the reader is to her and the child. "in": the reader has plainly promised to be there for good as the father${back || state.partings[charId] ? `, and ${name} has taken them back on it` : ''}. "out": the reader has told her that they will not be, and ${name} has accepted it and agreed that the two stop here. Anger, a maybe, a missed Saturday, a breakup alone or talk of ending the pregnancy is "none". Only for "out", next is what becomes of her, as she has it or else as fits her: ${choices(charId, date, state)}.${next.includes('adoption') ? ` ${unsaid}` : ''} now is what she will be doing then, ${what}. Otherwise next is "none" and now is empty.`,
    schema: { ...request.schema, schema: { ...request.schema.schema, properties: { ...properties, [vowField]: { type: 'object', additionalProperties: false, required: ['answer', 'next', 'now'],
      properties: { answer: { type: 'string', enum: ['none', 'in', 'out'] }, next: { type: 'string', enum: ['none', ...next] }, now: { type: 'string' } } } }, required: [...required, vowField] } } }
}
/** What she will be doing, as it is kept. */
export function phrase(raw: unknown): string | undefined {
  const text = typeof raw === 'string' ? raw.trim().replace(/^(?:she is now|she is|now)\s+/i, '').replace(/[.\s]+$/, '') : ''
  return /^\w+ing\b/i.test(text) && text.length <= 140 && !/pregnan|\bbaby\b/i.test(text) ? text[0].toLowerCase() + text.slice(1) : undefined
}
/** Where she goes and what she does there. A child nobody spoke of giving up stays with her. */
function lifeFrom(raw: unknown, now: unknown, charId: string, date: number, response: object): Pick<Parting, 'how' | 'now' | 'target'> {
  const how = paths(charId, date, relationships.read()).find(one => one === raw && (one !== 'adoption' || broughtUp(charId, response)))
  const home = paths(charId, date, relationships.read()).includes('family') ? 'family' : 'someone'
  return how ? { how, ...(how === 'adoption' ? { target: adoptionTarget(charId, date, relationships.read()) } : {}), now: phrase(now) ?? fallback[how] } : { how: home, now: fallback[home] }
}

export function vowSaid({ charId }: Character, response: object, date: number): Pick<Effects, 'vow'> {
  const value = (response as Record<string, unknown>)[vowField] as { answer?: unknown; next?: unknown; now?: unknown } | null | undefined
  const state = relationships.read()
  if (!value || typeof value !== 'object' || !open(charId, state)) return {}
  if (value.answer === 'in') return has(state.vows, charId) && !state.partings[charId] && state.away[charId]?.stand !== 'over' ? {} : { vow: 'in' }
  if (value.answer !== 'out') return {}
  return { vow: lifeFrom(value.next, value.now, charId, date, response) }
}
/** Files what they have settled. Nothing of it reaches the game before the half-day is over, as a reply can be written again. */
export function applyVow(charId: string, { vow }: Pick<Effects, 'vow'>, date: number) {
  const state = relationships.read()
  if (!vow || !open(charId, state)) return
  if (vow !== 'in' && vow.how === 'adoption' && !mayAdopt(charId, date, state)) return
  if (vow === 'in') {
    const { [charId]: _open, ...partings } = state.partings
    relationships.set({ ...state, vows: { ...state.vows, [charId]: 'new' }, partings })
  } else {
    const { [charId]: _vow, ...vows } = state.vows
    relationships.set({ ...state, vows, partings: { ...state.partings, [charId]: { ...vow, on: date } } })
  }
}

/** A promise that has been broken is none, and only another one makes up for it. */
export function breakVow(charId: string, date: number) {
  if (noHome(charId, relationships.read())) addMemory(id, charId, { date, type: 'hated', desc: 'the reader left her too, when there was nobody else' })
  const state = relationships.read()
  const { [charId]: was, ...vows } = state.vows
  if (was) relationships.set({ ...state, vows })
}

function change(charId: string, leaving: Parameters<typeof leaveCampus>[2]) {
  const done = leaveCampus(id, charId, leaving)
  if (!done.ok) console.warn('[private-affairs] going separate ways failed:', done.error.message)
}

/** After every slot: what a visit and a talk came to. */
export function settleKin({ before }: Pick<SlotSettled, 'before'>, there: readonly string[]) {
  const { date } = before
  for (const charId of there) {
    const state = relationships.read()
    const kid = kidOf(charId, state)
    // One Saturday is one visit.
    if (!kid?.knows || kid.seen === date) continue
    const first = firstOn(charId, date, state)
    const turns = birthdayOn(charId, date, state)
    putKid(charId, { visits: (kid.visits ?? 0) + 1, seen: date, ...(first ? { firsts: { ...kid.firsts, [first]: 'seen' } } : {}) })
    if (first) addMemory(id, charId, { date, type: 'loved', desc: `the reader was there for their child's ${firsts[first].report}` })
    if (turns) addMemory(id, charId, { date, type: 'loved', desc: `the reader came for their child's ${ordinal[turns] ?? 'latest'} birthday` })
  }
  for (const [charId, parting] of Object.entries(relationships.read().partings)) {
    // Nobody runs out of days on a warning they have yet to get, unless she finds no way to give it.
    if (parting.why === 'family' && !parting.said && parting.until !== undefined && !there.includes(charId) && date < parting.until + 10) continue
    if (parting.done || (parting.until !== undefined && !there.includes(charId) && date < parting.until)) continue
    const state = relationships.read()
    // Coming out after all is an answer as well.
    if (parting.until !== undefined && there.includes(charId)) {
      const { [charId]: _open, ...partings } = state.partings
      relationships.set({ ...state, partings })
      continue
    }
    if (!has(state.away, charId)) {
      // On campus she has made up her mind, and goes with the break.
      if (parting.until !== undefined) relationships.set({ ...state, partings: { ...state.partings, [charId]: { ...parting, until: undefined } } })
      continue
    }
    part(charId)
  }
  for (const [charId, made] of Object.entries(relationships.read().vows)) {
    if (made !== 'new') continue
    relationships.set({ ...relationships.read(), vows: { ...relationships.read().vows, [charId]: true } })
    const state = relationships.read()
    const away = has(state.away, charId) ? state.away[charId] : undefined
    if (!away?.stand || away.stand === 'heart' || state.partings[charId]) continue
    // A promise she has taken makes up for the goodbye there never was.
    const { left: _left, word: _word, ...rest } = away
    relationships.set({ ...state, away: { ...state.away, [charId]: { ...rest, stand: 'heart', misses: 0 } } })
    change(charId, { quiet: false })
  }
  for (const [charId, parting] of Object.entries(relationships.read().partings)) if (yearNews(charId, date + 1, relationships.read()) && parting.done) change(charId, { quiet: false })
}

/** The two go their ways, and nobody is to blame for it. */
export function part(charId: string) {
  const state = relationships.read()
  const { how, now, on, target } = state.partings[charId]
  const child = how === 'adoption' ? target ?? adoptionTarget(charId, clock()?.date ?? on, state) : undefined
  const { left: _left, word: _word, asked: _asked, stood: _stood, misses: _misses, check: _check, ...away } = state.away[charId]
  relationships.set({ ...state, away: { ...state.away, [charId]: { ...away, stand: 'parted' } }, partings: { ...state.partings, [charId]: { how, now, on, ...(child === undefined ? {} : { target: child }), done: true } } })
  adopt(charId, child)
  change(charId, { now, parted: true, quiet: true, here: null })
}

/** How somebody who carries the reader's child moves out, where the two have settled it before the break. */
export function settledBefore(charId: string, state: State): { stand: 'heart' | 'parted'; now?: string } | undefined {
  return state.partings[charId] && state.partings[charId].until === undefined ? { stand: 'parted', now: state.partings[charId].now } : has(state.vows, charId) ? { stand: 'heart' } : undefined
}

// ---- what she writes about unasked

/** A text for a child's first birthday from somebody who has gone her own way, the one she still sends. */
const yearNews = (charId: string, date: number, state: State): boolean => {
  const kid = kidOf(charId, state)
  const parting = state.partings[charId]
  return !!parting?.done && !parting.wrote && !!kid?.knows && date >= kid.on + year && date <= kid.on + year + 6
}
/** Saturdays asked for in vain after which she thinks of herself: sooner where the reader has never come at all. */
const enough = { heart: 5, seen: 3 } as const
const lateFrom = 112
const lateTo = 120

export type KinTopic = First | 'vow' | 'leaves' | 'year' | FamilyTopic
const topics: readonly KinTopic[] = ['smile', 'crawl', 'step', 'word', 'vow', 'leaves', 'year', 'dinner', 'alone', 'home', 'fetch']
/** What she would write to the reader about her and the child, if this is a day for it. */
export function kinNews(charId: string, date: number, state: State = relationships.read()): { topic: KinTopic; about: string } | undefined {
  const info = characterInfo(charId)
  if (!info?.nameKnown || info.flags.blocked) return undefined
  if (yearNews(charId, date, state)) return { topic: 'year', about: `${kidOf(charId, state)?.name ?? 'the child'} turning one, which she thought the reader should know. She is ${state.partings[charId].now}, and wants nothing from them` }
  if (!open(charId, state)) return undefined
  const { stand, misses = 0 } = has(state.away, charId) ? state.away[charId] : {}
  if (!state.partings[charId] && (stand === 'heart' || stand === 'seen') && misses >= enough[stand]) {
    return { topic: 'leaves', about: `not being able to go on like this: she has asked for one Saturday after another and the reader never comes. She has begun to think of a life without them in it, says what that would be, and wants to hear from the reader before she goes through with it. She is sad rather than angry` }
  }
  const family = familyNews(charId, date, state)
  if (family) return family
  const first = firstMissed(charId, date, state)
  if (first) return { topic: first, about: `${kidOf(charId, state)?.name ?? 'the baby'}, who ${firsts[first].did} this week, without the reader there to see it` }
  if (has(state.vows, charId) || state.partings[charId] || state.asks[charId] === state.term) return undefined
  // Whoever is still on campus asks before the break, anybody else as the semester begins.
  if (!has(state.away, charId)) return date >= lateFrom && date <= lateTo ? { topic: 'vow', about: 'the break that is coming, and that she will not be back on campus after it. Before she goes she asks the reader plainly what they mean to be to her and the baby' } : undefined
  // One who moved over this break asks with her first text.
  const { last, moved } = state.away[charId]
  const carried = last < (moved ? -100 : 0)
  return carried && date <= 10 && (stand === 'heart' || stand === 'seen') ? { topic: 'vow', about: 'the new semester, and how the break was out there. She asks the reader plainly what they mean to be to her and the child from now on' } : undefined
}

const kinField = 'privateAffairsKin'
const plain = (charId: string) => charId.replace(/\W/g, '')
/** What a text of hers is about rides in the name of its field, as the opening may come off a save. */
export const kinFieldOf = (charId: string, topic: KinTopic) => `${kinField}_${topic}_${plain(charId)}`
const lifeFields = (charId: string) => [`${kinField}Next_${plain(charId)}`, `${kinField}Now_${plain(charId)}`] as const

/** The rule beside her name in the opening, and the fields it speaks of. `life` asks what becomes of her. */
export function lifeRule(charId: string, date: number): string {
  const [next, now] = lifeFields(charId)
  return `  For ${next} and ${now}, say what she goes on to instead, as her texts have it or else as fits her. ${next}: ${choices(charId, date, relationships.read())}.${paths(charId, date, relationships.read()).includes('adoption') ? ` ${unsaid}` : ''} ${now}: ${what}.`
}
export const lifeSchema = (charId: string, date: number): Record<string, object> => {
  const [next, now] = lifeFields(charId)
  return { [next]: { type: 'string', enum: ['none', ...paths(charId, date, relationships.read())], description: '"none" for anybody whose entry has no rule for it.' }, [now]: { type: 'string', description: 'Empty for anybody whose entry has no rule for it.' } }
}
export function lifeOf(charId: string, reply: object, date: number): Pick<Parting, 'how' | 'now' | 'target'> | undefined {
  const said = reply as Record<string, unknown>
  const [next, now] = lifeFields(charId)
  if (typeof said[next] !== 'string' || said[next] === 'none') return undefined
  return lifeFrom(said[next], said[now], charId, date, reply)
}

/** Files that she has written of it; whether that was what her text was for. */
export function kinSaid(charId: string, reply: object, date: number): boolean {
  const said = reply as Record<string, unknown>
  const topic = topics.find(one => typeof said[kinFieldOf(charId, one)] === 'boolean')
  if (!topic) return false
  if (said[kinFieldOf(charId, topic)] !== true) return true
  const state = relationships.read()
  if (topic === 'vow') relationships.set({ ...state, asks: { ...state.asks, [charId]: state.term } })
  else if (topic === 'dinner' || topic === 'alone' || topic === 'home' || topic === 'fetch') familyTold(charId, topic, date)
  else if (topic === 'year') {
    relationships.set({ ...state, partings: { ...state.partings, [charId]: { ...state.partings[charId], wrote: true } } })
    change(charId, { quiet: true })
  } else if (topic === 'leaves') {
    if (open(charId, state) && !state.partings[charId]) relationships.set({ ...state, partings: { ...state.partings, [charId]: { ...(lifeOf(charId, reply, date) ?? lifeFrom(undefined, '', charId, date, reply)), on: date, until: date + 10 } } })
  } else putKid(charId, { firsts: { ...kidOf(charId, state)?.firsts, [topic]: 'told' } })
  return true
}
/** The life of somebody the reader has left without a word, which is hers all the same. */
export function goesOnWithout(charId: string, reply: object, date: number) {
  const life = lifeOf(charId, reply, date)
  if (!life) return
  const state = relationships.read()
  const { [charId]: _vow, ...vows } = state.vows
  relationships.set({ ...state, vows, partings: { ...state.partings, [charId]: { ...life, on: date, done: true, wrote: true } } })
  adopt(charId, life.target)
  change(charId, { now: life.now })
}

/** Where it stands on her page, for whoever has gone her own way. */
export const lifeNow = (charId: string, state: State): string | undefined => { const parting = state.partings[charId]; return parting?.done ? parting.now[0].toUpperCase() + parting.now.slice(1) : undefined }

const status = (text: string, polarity?: 'positive' | 'negative'): SceneLine => ({ speaker: '', text, status: { marks: [], ...(polarity ? { polarity } : {}) } })
/** What the closing report says of it. */
export function kinReport({ before, ledger, closingCast }: SlotReport, there: readonly string[]): SceneLine[] {
  if (before.replaying || before.createdScene) return []
  const state = relationships.read()
  const lines = there.flatMap(charId => {
    const first = firstOn(charId, before.date, state)
    return first ? [status(`You were there for ${kidOf(charId, state)?.name ?? 'your baby'}’s ${firsts[first].report}.`, 'positive')] : []
  })
  const npc = closingCast.length === 1 ? closingCast[0] : undefined
  const vow = npc && ledger ? vowSaid(npc, ledger, clock()?.date ?? before.date).vow : undefined
  if (npc && vow) lines.push(vow === 'in' ? status(`You promised ${npc.firstName} to be there for good.`, 'positive') : status(`You and ${npc.firstName} agreed to go separate ways.`))
  return lines
}

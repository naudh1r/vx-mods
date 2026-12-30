import { character, characterInfo, clock, formatNumericGameDate, gameFacts, leaveCampus, npcRelationships, rosterIds, type SlotReport, type SlotSettled } from '@vx/modkit/renderer'
import { affectionFor, dispositionOf, genderOf, npcPairOf, PRONOUNS, readerGenderOf, seededRand, type Character, type Season, type StructuredRequest } from '@vx/modkit/shared'
import { reader, slotOf } from './conception'
import { cycleAt, cycleLength, indexOf } from './cycle'
import { hearingDay, lastDay, longDate, officeDay } from './letters'
import { id } from './mod'
import { npcCovered } from './pills'
import { currentPreference, relationships, type Couple, type Effects, type State, type What } from './preferences'

/**
 * A pregnancy between two characters who are dating, with the reader no part of it. It begins off screen,
 * the two settle it among themselves, and the reader is told, hears of it on campus or reads it on the feed.
 */

// Fictional game balance: what a night in is worth beside the bands in cycle.ts, and what is left of it.
const scale = 1.5
const onPill = 0.05
const withCondoms = 0.3
/** How long after the reader's own last time with her nobody else can be the father. */
const apart = 30
/** Days to a birth, and days it is talked of once it is over. */
const term = 266
const oldNews = 28
const fresh = 14
const quietSlots = 4

const has = (record: object, key: string) => Object.hasOwn(record, key)
const nameOf = (charId: string) => character(charId)?.firstName ?? 'somebody'
const roll = (what: string, { mark }: Pick<Couple, 'mark'>, her: string) => seededRand(`${id}:couple:${what}:v1:${gameFacts().playthroughId}:${her}:${mark}`)()
const span = (from: number, to: number, at: number) => from + Math.floor(at * (to - from + 1))

/** Whether somebody carries another student's child. */
export const carriesAnothers = (charId: string, state: State = relationships.read()): boolean => has(state.couples, charId) && !state.couples[charId].over

/** The day she finds out on, and tells him. */
function foundOn(her: string, own: Couple): number {
  const start = indexOf(own.on, characterInfo(her)?.moodCycleOffset ?? 0)
  return own.on + cycleLength - start + span(4, 9, roll('found', own, her))
}

/** The pregnancy `charId` is one of the two in, once they know of it and until it is old news. */
function sharedBy(charId: string, date: number, state: State = relationships.read()): { her: string; own: Couple } | undefined {
  for (const [her, own] of Object.entries(state.couples)) {
    if ((her === charId || own.with === charId) && date >= foundOn(her, own) && !(own.over && date - own.over.on > fresh)) return { her, own }
  }
  return undefined
}

export const knowsOfTheirs = (charId: string, date: number): boolean => { const at = sharedBy(charId, date); return !!at && !at.own.over }

/** What her page shows of it once the reader knows. */
export function shownOnPage(charId: string, date: number, state: State): { him: string; week: number } | undefined {
  const at = sharedBy(charId, date, state)
  return at && at.her === charId && !at.own.over && (at.own.told || at.own.out !== undefined) ? { him: nameOf(at.own.with), week: Math.floor((date - at.own.on) / 7) + 1 } : undefined
}

function put(her: string, more: Partial<Couple>) {
  const state = relationships.read()
  if (has(state.couples, her)) relationships.set({ ...state, couples: { ...state.couples, [her]: { ...state.couples[her], ...more } } })
}

/** Whether the reader was with her too recently for anybody to be sure. */
function lately(her: string, state: State, date: number, season: Season): boolean {
  if (state.chances.some(({ carrier }) => carrier === her)) return true
  const last = has(state.last, her) ? state.last[her] : undefined
  return last !== undefined && Array.from({ length: Math.min(apart, date) + 1 }, (_, i) => formatNumericGameDate(date - i, season)).includes(last)
}

/** A half-day two who are dating have kept to one of their rooms, rolled there and then. */
function nightIn({ before }: Pick<SlotSettled, 'before'>) {
  const { date, time, npcOverlay: overlay, npcRelationships: pairs } = before
  const run = gameFacts().playthroughId
  const state = relationships.read()
  if (!run || !overlay || overlay.date !== date || overlay.time !== time || Object.values(state.couples).some(one => !one.over)) return
  const roster = rosterIds()
  for (const { location, members } of overlay.groups) {
    if (location !== 'room' || members.length !== 2 || members.some(one => before.cast.includes(one) || !roster.includes(one))) continue
    const her = members.find(one => genderOf(character(one)!) === 'female')
    const him = members.find(one => genderOf(character(one)!) === 'male')
    if (!her || !him || npcPairOf(pairs, her, him)?.dating === undefined) continue
    if (has(state.couples, her) || has(state.pregnancies, her) || has(state.babies, her) || has(state.away, her) || has(state.away, him)
      || state.pregnancies[reader]?.by === him || date - (state.endings[her]?.on ?? -apart) < apart || (readerGenderOf(before.playerPronouns) !== 'female' && lately(her, state, date, before.calendar.season))) continue
    const npc = character(her)!
    const percent = cycleAt(date, characterInfo(her)?.moodCycleOffset ?? 0).percent * scale * (npcCovered(npc, date) ? onPill : 1)
      * ([npc, character(him)!].some(one => currentPreference(one) === 'condoms') ? withCondoms : 1)
    const mark = `${state.term}:${slotOf(date, time)}`
    if (roll('conceive', { mark }, her) * 100 >= percent) continue
    relationships.set({ ...state, couples: { ...state.couples, [her]: { with: him, on: date, mark } } })
    return
  }
}

/** Whether somebody is close enough to the reader to come to them with it. */
function closeTo(charId: string, date: number): boolean {
  const npc = character(charId)
  const info = characterInfo(charId)
  return !!npc && !!info && !info.flags.blocked && (info.flags.isLover || ['friendly', 'trusted', 'devoted'].includes(dispositionOf(affectionFor(info, date, npc))))
}
/** Which of the two would come to the reader. */
const teller = (her: string, own: Couple, date: number): string | undefined => [her, own.with].find(one => closeTo(one, date))

/** What the two settle on by themselves. */
function settledAlone(her: string, own: Couple, date: number): What {
  const at = roll('decide', own, her)
  return at < 0.4 ? 'hide' : at < 0.75 || date - own.on > 63 ? 'register' : 'end'
}

const how = 'was expelled from Venus University after a hearing'
const now = 'living back home and looking for work'
/** Has those the Dean has decided against leave, and says who did. */
function expel(who: readonly string[]): string[] {
  return who.filter(charId => {
    const done = leaveCampus(id, charId, { how, now })
    if (!done.ok) console.warn('[private-affairs] leaving campus failed:', done.error.message)
    return done.ok
  })
}

/** What a day brings to the two. */
function evening(her: string, date: number, season: Season) {
  const own = () => relationships.read().couples[her]
  const start = own()
  const known = !!start.told || start.out !== undefined
  if (start.over) {
    if (date - start.over.on <= oldNews) return
    const state = relationships.read()
    const { [her]: _over, ...couples } = state.couples
    return relationships.set({ ...state, couples })
  }
  if (date - start.on >= term) return put(her, { over: { how: 'born', on: date }, say: undefined, ...(known ? { news: 'born' as const } : {}) })
  const found = foundOn(her, start)
  if (date < found) return
  // Somebody they mean to ask is given the time to answer.
  if (!start.what) {
    if (date >= found + (teller(her, start, date) ? span(6, 9, roll('wait', start, her)) : span(2, 5, roll('wait', start, her)))) settle(her, settledAlone(her, start, date), date)
    return
  }
  const roster = rosterIds()
  if (start.what === 'end') {
    if (date >= start.since! + 3) put(her, { over: { how: 'ended', on: date }, ...(start.told ? { say: true as const } : {}) })
    return
  }
  const gossip = roll('out', start, her) < 0.8 ? start.since! + span(3, 12, roll('when', start, her)) : start.on + 90
  if (own().out === undefined && date >= gossip) put(her, { out: date, news: 'out' })
  if (own().what !== 'hide' || own().out === undefined || own().verdict) return
  if (own().hearing === undefined) {
    const hearing = hearingDay(officeDay(officeDay(date + 2, season) + 7, season) + 3, season)
    if (hearing <= lastDay) put(her, { hearing, ...(start.told ? { say: true as const } : {}) })
    return
  }
  const hearing = own().hearing!
  if (date === hearing - 4 && roll('late', start, her) < 0.2) return put(her, { what: 'register', hearing: undefined, news: 'registered', say: undefined })
  if (date < hearing) return
  const at = roll('verdict', start, her)
  const against = at < 0.4 ? [] : at < 0.65 ? [start.with] : at < 0.85 ? [her, start.with] : [her]
  // Whoever has gone already, or answers for the reader's child as well, is not sent away here.
  const gone = expel(against.filter(one => roster.includes(one) && relationships.read().pregnancies[reader]?.by !== one))
  const verdict = gone.length === 2 ? 'both' : gone[0] === her ? 'her' : gone.length ? 'him' : 'warned'
  put(her, { what: 'register', verdict, news: verdict, say: undefined })
}

function settle(her: string, what: What, date: number, aloud = false) {
  put(her, { what, since: date, say: relationships.read().couples[her].told && !aloud ? true : undefined })
}

/** After every slot: what a night in came to, and each evening what has become of it. */
export function settleCouples({ before, ledger }: Pick<SlotSettled, 'before' | 'ledger'>) {
  if (ledger) for (const [her, { news }] of Object.entries(relationships.read().couples)) if (news) put(her, { news: undefined })
  if (before.time === 1) for (const her of Object.keys(relationships.read().couples)) {
    // Whoever graduated or left for another reason takes it along.
    if (!rosterIds().includes(her) && !relationships.read().couples[her].verdict) {
      const state = relationships.read()
      const { [her]: _gone, ...couples } = state.couples
      relationships.set({ ...state, couples })
    } else evening(her, before.date, before.calendar.season)
  }
  nightIn({ before })
}

const headlines: Record<NonNullable<Couple['news']>, (her: string, him: string) => readonly [string, 'positive' | 'negative' | undefined]> = {
  out: (her, him) => [`Campus can’t stop talking about ${her} and ${him}. She’s pregnant...`, undefined],
  registered: (her, him) => [`${her} and ${him} registered the pregnancy just in time. There won’t be a hearing.`, 'positive'],
  warned: (her, him) => [`${her} and ${him} had their hearing with the Dean. They both get to stay.`, 'positive'],
  him: (her, him) => [`${her} and ${him} had their hearing with the Dean. ${him} was expelled.`, 'negative'],
  her: (her, him) => [`${her} and ${him} had their hearing with the Dean. ${her} was expelled.`, 'negative'],
  both: (her, him) => [`${her} and ${him} had their hearing with the Dean. They were both expelled.`, 'negative'],
  born: (her, him) => [`${her} and ${him} had their baby.`, 'positive']
}
const shown = (charId: string) => characterInfo(charId)?.nameKnown ? nameOf(charId) : '???'

/** The closing report's lines on them: what campus says, and what one of the two has just let the reader know. */
export function coupleReport({ before, ledger, closingCast }: Pick<SlotReport, 'before' | 'ledger' | 'closingCast'>): { text: string; polarity?: 'positive' | 'negative' }[] {
  if (!ledger) return []
  const { couples } = relationships.read()
  const lines = Object.entries(couples).flatMap(([her, own]) => {
    if (!own.news || (!characterInfo(her)?.nameKnown && !characterInfo(own.with)?.nameKnown)) return []
    const [text, polarity] = headlines[own.news](shown(her), shown(own.with))
    return [{ text, ...(polarity ? { polarity } : {}) }]
  })
  const said = closingCast.length === 1 ? coupleSaid(closingCast[0], ledger, before.date) : undefined
  const at = said && sharedBy(closingCast[0].charId, before.date)
  if (!said || !at) return lines
  const { her, own } = at
  if (!own.told && own.out === undefined) lines.push({ text: her === closingCast[0].charId ? `${nameOf(her)} told you she’s pregnant, and that ${nameOf(own.with)} is the father.` : `${nameOf(own.with)} told you that ${nameOf(her)} is pregnant with his baby.` })
  if (said !== 'told') lines.push({ text: `${nameOf(her)} and ${nameOf(own.with)} decided to ${said === 'register' ? 'register the pregnancy with Student Health' : said === 'hide' ? 'keep the pregnancy hidden' : 'end the pregnancy'}.` })
  return lines
}

/** The other of the two, as somebody would speak of them now. */
function otherOf(charId: string, her: string, own: Couple): string {
  const p = PRONOUNS[genderOf(character(charId)!)]
  const other = charId === her ? own.with : her
  const still = npcPairOf(npcRelationships(), her, own.with)?.dating !== undefined
  return `${p.their} ${still ? '' : 'ex-'}${charId === her ? 'boyfriend' : 'girlfriend'} ${nameOf(other)}`
}
const fact = (charId: string, her: string, own: Couple) => charId === her ? `${nameOf(her)} is pregnant by ${otherOf(her, her, own)}` : `${nameOf(charId)} got ${otherOf(charId, her, own)} pregnant`

/** How things stand between the two and the university. */
function standing(her: string, own: Couple, season: Season): string {
  const { with: him, what, out, hearing, verdict } = own
  if (verdict) return `At a hearing over it the Dean ${verdict === 'warned' ? 'let both of them stay' : `expelled ${verdict === 'both' ? 'both of them' : `${nameOf(verdict === 'him' ? him : her)}, but not ${nameOf(verdict === 'him' ? her : him)}`}`}.`
  if (!what) return 'The two have not decided what to do.'
  if (what === 'end') return 'They have decided to end the pregnancy.'
  if (what === 'register') return 'They have registered it with Student Health, as the university requires, and have nothing to fear from the Dean.'
  return `They have not registered it with Student Health, as the university requires, and mean to keep it from the Dean${out === undefined ? '' : ', but it is all over campus'}.${hearing === undefined ? '' : ` There is a hearing over it on ${longDate(hearing, season)}, and either could be expelled.`}`
}

/** What a scene or a text with somebody is told of it: the two themselves, and whoever has reason to speak of them. */
export function coupleLines(npc: Character, date: number, text: string, where: 'scene' | 'group' | 'dm', cast: readonly string[] = []): string[] {
  const state = relationships.read()
  const season = clock()?.season ?? 'spring'
  const name = npc.firstName
  const at = sharedBy(npc.charId, date, state)
  if (at) {
    const { her, own } = at
    // With nobody but the two there, it is told once and as if to one of them.
    if (cast.length === 2 && cast.includes(her) && cast.includes(own.with)) return npc.charId === her ? coupleLines(npc, date, text, 'scene') : []
    const known = !!own.told || own.out !== undefined
    if (where === 'group' && !known) return []
    if (own.over) return !known ? [] : [own.over.how === 'born' ? `${nameOf(her)} has had her baby, and ${nameOf(own.with)} is the father.` : `${nameOf(her)} was pregnant by ${nameOf(own.with)} and ended it a few days ago.${own.out === undefined ? ` Besides the two, only the reader knows${where === 'group' ? `, and ${name} does not mention it here` : ''}.` : ''}`]
    return [`${fact(npc.charId, her, own)}, in week ${Math.floor((date - own.on) / 7) + 1}. The reader has nothing to do with it. ${standing(her, own, season)} ${known
      ? `The reader knows${own.out === undefined && where === 'group' ? `, but nobody else here does, and ${name} does not mention it` : ''}.`
      : `The reader does not know, unless ${where === 'dm' ? 'RECENT MESSAGES already show' : 'SCENE SO FAR already shows'} otherwise. Whether ${name} says so is up to ${name}.`}${!own.what && where !== 'group' ? ` What the reader has to say about it may sway ${name}.` : ''}`]
  }
  // Anybody else has it from campus, and only while it is news or somebody asks.
  return Object.entries(state.couples).flatMap(([her, own]) => {
    if (own.out === undefined || npc.charId === her || npc.charId === own.with || date - (own.over?.on ?? (own.verdict ? own.hearing : undefined) ?? own.out) > fresh || !new RegExp(`\\b(?:${nameOf(her)}|${nameOf(own.with)})\\b`, 'i').test(text)) return []
    return [`${name} knows what all of campus does: ${nameOf(own.with)} got ${nameOf(her)} pregnant.${own.verdict ? ` ${standing(her, own, season)}` : ''}`]
  })
}

/** The same for a chat, which goes by what the reader has just written. */
export function tellCouple(request: StructuredRequest, npc: Character, date: number, text: string): StructuredRequest {
  const lines = coupleLines(npc, date, text, 'dm')
  return lines.length ? { ...request, user: [request.user, ...lines].join('\n') } : request
}

const field = 'privateAffairsCouple'
/** Asks whether one of the two let the reader know, or settled it in front of them. */
export function askCouple(request: StructuredRequest, npc: Character | undefined, date: number, dm: boolean): StructuredRequest {
  const at = npc && sharedBy(npc.charId, date)
  const { properties, required } = request.schema.schema
  if (!at || at.own.over || (at.own.what && (at.own.told || at.own.out !== undefined)) || !properties || typeof properties !== 'object' || field in properties || !Array.isArray(required)) return request
  const { firstName: name } = npc
  const choices = ['none', 'told', ...(at.own.what ? [] : ['register', 'hide', 'end'])]
  return { ...request,
    user: `${request.user}\nFor ${field}, go by ${dm ? `${name}'s new reply` : 'SCENE SO FAR'}: ${at.own.what ? '' : `"register", "hide" or "end" where ${name} says in plain words that this is what they will do about the pregnancy, a maybe not counting, `}"told" where ${name} has ${at.own.what ? '' : 'only '}let the reader know of the pregnancy, and otherwise "none".`,
    schema: { ...request.schema, schema: { ...request.schema.schema, properties: { ...properties, [field]: { type: 'string', enum: choices } }, required: [...required, field] } } }
}

export function coupleSaid(npc: Character, response: object, date: number): Effects['couple'] {
  const value = (response as Record<string, unknown>)[field]
  const at = sharedBy(npc.charId, date)
  if (!at || at.own.over) return undefined
  return value === 'told' ? 'told' : (value === 'register' || value === 'hide' || value === 'end') && !at.own.what ? value : undefined
}
export function applyCouple(charId: string, said: Effects['couple'], date: number) {
  const at = said && sharedBy(charId, date)
  if (!at || at.own.over) return
  put(at.her, { told: true })
  if (said !== 'told' && !at.own.what) settle(at.her, said, date, true)
}

/** Whichever of the two has something to tell the reader, and what. */
export function coupleText(date: number, time: number, canText: (charId: string) => boolean): { charId: string; about: string } | undefined {
  const state = relationships.read()
  const season = clock()?.season ?? 'spring'
  for (const [her, own] of Object.entries(state.couples)) {
    const charId = teller(her, own, date)
    if (!charId || date <= foundOn(her, own) || !(own.say || (!own.told && own.out === undefined && !own.over))) continue
    if ((has(state.texted, charId) && slotOf(date, time) - state.texted[charId] < quietSlots) || !canText(charId)) continue
    if (own.over) return { charId, about: charId === her ? `letting the reader know that the pregnancy is over: she and ${nameOf(own.with)} have ended it` : `letting the reader know that the pregnancy is over: he and ${nameOf(her)} have ended it` }
    const news = charId === her ? `she is pregnant and that ${otherOf(her, her, own)} is the father` : `${otherOf(charId, her, own)} is pregnant and that he is the father`
    return { charId, about: own.told ? `letting the reader know where things stand with the pregnancy the reader was told of. ${standing(her, own, season).slice(0, -1)}`
      : `telling the reader, as a friend, that ${news}. The reader has nothing to do with it. ${own.what ? standing(her, own, season).slice(0, -1) : 'The two do not know what to do, and the reader is asked what they think'}` }
  }
  return undefined
}
/** One of the two has said so in a text. */
export function toldByText(charId: string, date: number) {
  const at = sharedBy(charId, date)
  if (at) put(at.her, { told: true, say: undefined })
}

/** What somebody posting knows of their own. What becomes of it is theirs to say. */
export function couplePosterNote({ charId, firstName }: Character, date: number): string[] {
  const at = sharedBy(charId, date)
  if (!at || at.own.over?.how === 'ended') return []
  const { her, own } = at
  return [`  ${own.over ? `${nameOf(her)} has just had her baby, and ${nameOf(own.with)} is the father` : fact(charId, her, own)}${own.over || own.verdict || !own.what ? '' : own.what === 'register' ? ', and it is registered with the university' : own.what === 'hide' ? ', and the two have kept it from the university' : ', and the two mean to end it'}. Whether any of that goes into this post is up to ${firstName}.`]
}

/** Takes a post of either that gives it away for the news it is. */
export function couplePosted(charId: string, date: number) {
  const at = sharedBy(charId, date)
  if (at && !at.own.over && at.own.out === undefined) put(at.her, { out: date, news: 'out' })
}

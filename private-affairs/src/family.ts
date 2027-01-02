import { keepSceneOpen } from './prompt'
import { addMemory, character, characterInfo, clock, gameFacts, leaveCampus, readerCommitment, readerSick, startStagedScene, type ModHooks, type ReaderAppointment, type RelaxRow, type SceneReplyLanded, type SlotReport, type SlotSettled } from '@vx/modkit/renderer'
import { affectionFor, charKeyOf, dispositionOf, seededRand, type Character, type SceneLine, type StructuredRequest } from '@vx/modkit/shared'
import { atHospital, babyOf } from './birth'
import { daysAlong } from './conception'
import { childAs, open, part } from './kin'
import { longDate } from './letters'
import { id } from './mod'
import { turnsIn } from './pace'
import { isOut } from './rumors'
import { heads, relationships, type Effects, type Family, type State, type WayOut } from './preferences'
import { atDinner, manners, stage, tableQuestions, type Dinner, type Manner, type TableQuestion } from './stage'

/**
 * What the family of somebody who has the reader's child makes of it, as her own backstory has them. Most have
 * none worth a word. Some want to meet the reader, once, over dinner, some want nothing to do with her, and a
 * few come to fetch her home without a word to the reader.
 */

const has = (record: object, key: string) => Object.hasOwn(record, key)
const nameOf = (charId: string) => character(charId)?.firstName ?? 'Somebody'
const familyOf = (charId: string, state: State = relationships.read()): Family | undefined => has(state.families, charId) ? state.families[charId] : undefined
function put(charId: string, more: Partial<Family>) {
  const state = relationships.read()
  relationships.set({ ...state, families: { ...state.families, [charId]: { ...state.families[charId], ...more } } })
}

// ---- what they are like

const familyField = 'privateAffairsFamily'
const noField = 'privateAffairsNoDinner'
const dinnerTopic = /\b(?:dinner|saturday|famil\w+|parents?|father|mother|dad|mom|mum|can['’]?t|cannot|won['’]?t|sorry|busy|another (?:day|time|week)|not coming|postpone|move it|reschedul\w*)\b/i

/** Asks, the once, what her backstory says of her family, and later whether the reader is not coming to dinner. */
export function askFamily(request: StructuredRequest, npc: Character | undefined, date: number, text: string, dm: boolean): StructuredRequest {
  const { properties, required } = request.schema.schema
  const state = relationships.read()
  if (!npc || !open(npc.charId, state) || atDinner() || !properties || typeof properties !== 'object' || !Array.isArray(required)) return request
  const { charId, firstName: name } = npc
  const family = familyOf(charId, state)
  const asks: Record<string, object> = {}
  const rules: string[] = []
  if (!family && npc.backstory?.trim()) {
    asks[familyField] = { type: 'object', additionalProperties: false, required: ['kind', 'who', 'heads'], properties: {
      kind: { type: 'string', enum: ['nothing', 'warm', 'strict', 'broken', 'furious'] }, who: { type: 'string' }, heads: { type: 'array', items: { type: 'string', enum: heads } } } }
    rules.push(`For ${familyField}, go by ${name}'s backstory alone, which is: "${npc.backstory.trim().replace(/\s+/g, ' ')}" It is about how the people who raised her would take it that she is having the reader's child. kind: "furious", which is rare, only where they rule her life with power, money, guards or their good name, so that they would fetch her home at once and refuse to meet the reader at all, "strict" where they are ambitious for her, controlling or hard to please but would hear the reader out, "warm" where they are close or loving, however rough, "broken" where they gave her up, are dead, cut off or cruel, and "nothing" where it says nothing of them. who is one short sentence on who they are, from what it says and no more, or empty for "nothing". heads are the one or two of them who would speak for the family, or [].`)
  }
  if (dm && family && family.kind !== 'furious' && family.on !== undefined && !family.result && date <= family.on && dinnerTopic.test(text)) {
    asks[noField] = { type: 'boolean' }
    rules.push(`For ${noField}, return true only if, in RECENT MESSAGES and ${name}'s new reply, the reader has said that they are not coming to the dinner with her family on ${longDate(family.on, clock()?.season ?? 'spring')}. Otherwise return false.`)
  }
  if (!dm) rules.push(...noPlan([charKeyOf(npc.firstName, npc.lastName)]))
  if (!rules.length) return request
  return { ...request, user: [request.user, ...rules].join('\n'), schema: { ...request.schema, schema: { ...request.schema.schema, properties: { ...properties, ...asks }, required: [...required, ...Object.keys(asks)] } } }
}
export function familySaid({ charId }: Character, response: object): Pick<Effects, 'family' | 'noDinner'> {
  const said = response as Record<string, unknown>
  const value = said[familyField] as { kind?: unknown; who?: unknown; heads?: unknown } | null | undefined
  const kind = value && typeof value === 'object' ? (['nothing', 'warm', 'strict', 'broken', 'furious'] as const).find(one => one === value.kind) : undefined
  const speak = Array.isArray(value?.heads) ? [...new Set(value.heads.filter((one): one is Family['heads'][number] => (heads as readonly unknown[]).includes(one)))].slice(0, 2) : []
  const who = typeof value?.who === 'string' ? value.who.trim().slice(0, 200) : ''
  return {
    // A family nobody can speak for is none to have dinner with.
    ...(kind && !familyOf(charId) ? { family: kind === 'nothing' || !who || (kind !== 'broken' && kind !== 'furious' && !speak.length) ? { kind: 'nothing' as const, who: '', heads: [] } : { kind, who, heads: kind === 'furious' ? [] : speak } } : {}),
    ...(said[noField] === true ? { noDinner: true as const } : {})
  }
}
export function applyFamily(charId: string, { family, noDinner }: Pick<Effects, 'family' | 'noDinner'>, date: number) {
  const state = relationships.read()
  if (family && !familyOf(charId, state)) relationships.set({ ...state, families: { ...state.families, [charId]: { ...family, since: date } } })
  // What it comes to is settled with the half-day, as a reply can be written again.
  if (noDinner && familyOf(charId)?.on !== undefined) put(charId, { no: true })
}

// ---- when they hear of it

const lastSaturday = 117
const springBreak = [47, 54] as const
/** The first Saturday evening from `from` on that is free for it, or undefined where the semester has none left. */
function evening(charId: string, from: number, state: State): number | undefined {
  const season = clock()?.season
  for (let on = from + (12 - from % 7) % 7; on <= lastSaturday; on += 7) {
    if (season === 'spring' && on >= springBreak[0] && on <= springBreak[1]) continue
    if (Object.entries(state.families).some(([one, family]) => one !== charId && family.on === on) || atHospital(charId, on, state)) continue
    if (readerCommitment(on, 1)) continue
    return on
  }
  return undefined
}
const roll = (charId: string, from: number, to: number) => from + Math.floor(seededRand(`${id}:family:v1:${gameFacts().playthroughId}:${charId}`)() * (to - from + 1))
/** Whether the reader has promised her to be there, for good or on Saturdays. */
export const promised = (charId: string, state: State): boolean => has(state.vows, charId) || (has(state.away, charId) && state.away[charId].stand === 'heart')
/** The week from which a belly cannot be hidden on a call. */
const shows = 18
/** How they come to know, by what has really happened. A loving family hears it from her: sooner where she is alone with it. */
function wayOut(charId: string, date: number, state: State): WayOut {
  const family = familyOf(charId, state)
  if (family?.by) return family.by
  if (family?.kind === 'warm') return promised(charId, state) ? 'ready' : 'scared'
  const away = has(state.away, charId) ? state.away[charId] : undefined
  return has(state.babies, charId) && !has(state.pregnancies, charId) ? 'born' : away ? away.moved ? 'moved' : 'expelled' : isOut(charId, state) ? 'talk' : (daysAlong(state, charId, date) ?? 0) >= shows * 7 ? 'showing' : 'slip'
}
const waysKnown: Record<WayOut, string> = {
  scared: 'She was terrified, with nothing settled between her and the reader, until she could not carry it any longer: she called home in tears and told them everything. They were good to her about it, and want to know why she was so afraid',
  ready: 'She told them herself once she felt ready, nervous but glad to, and said that the reader has promised to be there',
  born: 'She had kept the baby from them, until they heard it in the background of a call',
  moved: 'They could not make sense of her giving up her place on campus, and kept asking until the reason came out',
  expelled: 'They wanted to know why the university had put her out, and kept asking until the reason came out',
  talk: 'It had got around campus, and through somebody there it reached them before she had said a word',
  showing: 'She had kept it from them, until they saw her belly on a video call',
  slip: 'She had kept it from them, until something small gave her away: whatever fits this family and how closely they watch her, like a doctor\'s bill that went to them, a visit home she kept putting off or how she sounded on the phone. It was not the university, talk on campus or the reader'
}
const wayKnown = (charId: string, date: number, state: State): string => waysKnown[wayOut(charId, date, state)]
/** Whether they know of it by now. */
function knows(charId: string, date: number, state: State): boolean {
  const family = familyOf(charId, state)
  if (!family || family.kind === 'nothing' || date < family.since + 2) return false
  if (family.by) return true
  const along = daysAlong(state, charId, date)
  const told = state.toldAt[charId]
  const waited = along === undefined ? Infinity : told === undefined ? date - family.since : along - told
  return waited >= (family.kind === 'warm' ? promised(charId, state) ? roll(charId, 21, 35) : roll(charId, 7, 14) : family.kind === 'strict' ? roll(charId, 14, 28) : roll(charId, 14, 21))
}
/** Whether she has no family left to go home to: one that gave her up, or cut her off over the reader. */
export const noHome = (charId: string, state: State): boolean => { const family = familyOf(charId, state); return family?.kind === 'broken' || family?.result === 'cut' }
/** Whether her family has fetched her home and she has not walked out on them. */
export const taken = (charId: string, state: State): boolean => familyOf(charId, state)?.result === 'took'
/** Whether her family is on its way to fetch her. */
export const coming = (charId: string, state: State): boolean => { const family = familyOf(charId, state); return family?.kind === 'furious' && family.on !== undefined && !family.result }
/** Whether she turns them away: for a promise of the reader's, or because the two are close. */
const stays = (charId: string, date: number, state: State): boolean => promised(charId, state) || close(charId, date)
/** The Saturday they come on: she has a few days' warning, and they come while the semester lasts. */
function fetching(charId: string, from: number, state: State): number | undefined {
  for (let on = from + (12 - from % 7) % 7; on <= lastSaturday; on += 7) {
    if (!(clock()?.season === 'spring' && on >= springBreak[0] && on <= springBreak[1]) && !atHospital(charId, on, state)) return on
  }
  return undefined
}
const voices = (charId: string, { heads: who }: Family) => who.map(one => `${nameOf(charId)}'s ${one}`)
const listed = (names: readonly string[]) => names.join(' and ')
const place = (charId: string, state: State) => has(state.away, charId) ? 'out where she lives now' : 'at a restaurant in Veridan, as they are coming into town for it'

export type FamilyTopic = 'dinner' | 'alone' | 'home' | 'fetch'
/** What she would write to the reader about them, if this is a day for it. */
export function familyNews(charId: string, date: number, state: State = relationships.read()): { topic: FamilyTopic; about: string } | undefined {
  const family = familyOf(charId, state)
  if (!family || !open(charId, state)) return undefined
  const { kind, who, on, told, result } = family
  if (state.partings[charId]?.why === 'family' && !state.partings[charId].said && state.partings[charId].until !== undefined) {
    if (taken(charId, state)) return { topic: 'home', about: `being back home: her family (${who.replace(/\.$/, '')}) came for her, and with nothing promised to her she went with them. Her place on campus is gone, they will not hear of the reader, and nobody may visit. She writes in secret, says how it is there, and wants to hear plainly whether the reader will be there for her and the baby, as she would walk out on them for that` }
    return { topic: 'home', about: `her family (${who.replace(/\.$/, '')}), who want her home with them after ${result === 'never' ? 'the reader never came to the dinner' : 'that dinner'}. She has begun to think that they may be right, and wants to hear from the reader before she decides` }
  }
  if (result === 'cut' && !told) return { topic: 'alone', about: `her family: ${who} They wanted her home with them, she told them no${state.away[charId]?.moved === 'home' ? ' and walked out' : ''}, and they have cut her off for good. She says so in her own way, however much she shows of what it does to her. The reader and the baby are what she has now` }
  if (state.partings[charId] || result || !knows(charId, date, state)) return undefined
  if (kind === 'broken') return told ? undefined : { topic: 'alone', about: `her family: ${who} Where any of them are left to tell, she worked up the nerve to tell them herself about the baby, hoping for once that they would care, and they want nothing to do with it. Where nobody is left, there is nobody for her to tell, and that weighs on her now. She says so in her own way, however much she shows of what it does to her. The reader is what she has` }
  if (on !== undefined) return undefined
  if (kind === 'furious') {
    const day = has(state.away, charId) && !state.away[charId].stand ? undefined : fetching(charId, date + 3, state)
    return day === undefined ? undefined : { topic: 'fetch', about: `her family: ${who} They have found out about the baby and are beside themselves. ${wayKnown(charId, date, state)}. They are coming on ${longDate(day, clock()?.season ?? 'spring')} to take her home for good, whatever it costs, and refuse to so much as meet the reader. ${stays(charId, date, state) ? 'She does not mean to go, and is afraid of what that will cost her' : 'She does not know what to tell them, and wants to know what the reader is going to be to her before then'}` }
  }
  const next = evening(charId, date + 2, state)
  if (next === undefined) return undefined
  return { topic: 'dinner', about: `her family: ${who} ${kind === 'warm' ? 'They know about the baby' : 'They have found out about the baby, sooner than she wanted'}. ${wayKnown(charId, date, state)}. Now ${listed(voices(charId, family))} ${family.heads.length > 1 ? 'want' : 'wants'} to meet the reader over dinner on ${longDate(next, clock()?.season ?? 'spring')}, in the evening, ${place(charId, state)}. She asks the reader to come, and says what they are in for as she sees it` }
}
/** Files that she has written of it. */
export function familyTold(charId: string, topic: FamilyTopic, date: number) {
  const state = relationships.read()
  if (topic === 'alone') put(charId, { told: true })
  // The reader has ten days from the day they hear of it.
  else if (topic === 'home') { if (state.partings[charId]) relationships.set({ ...state, partings: { ...state.partings, [charId]: { ...state.partings[charId], said: true, until: date + 10 } } }) }
  else {
    const on = topic === 'fetch' ? fetching(charId, date + 3, state) : evening(charId, date + 2, state)
    // How they heard is kept as she tells it, whatever happens after.
    if (on !== undefined) put(charId, { on, by: wayOut(charId, date, state) })
  }
}

/** Whose family the reader is expected by on an evening. */
export const dinnerOn = (date: number, time: number, state: State = relationships.read()): string | undefined =>
  time !== 1 ? undefined : Object.keys(state.families).find(charId => state.families[charId].on === date && state.families[charId].kind !== 'furious' && !state.families[charId].result && open(charId, state))
export function dinnerBooked(date: number, time: number): ReaderAppointment | undefined {
  const now = clock()
  const charId = now && date >= now.date ? dinnerOn(date, time) : undefined
  return charId === undefined ? undefined : { title: `Dinner with ${nameOf(charId)}’s family`, text: `${nameOf(charId)}’s family wants to meet you.`, with: [charId] }
}
export function dinnerRow({ date, time }: { date: number; time: number }): RelaxRow[] {
  const charId = dinnerOn(date, time)
  if (charId === undefined) return []
  return [{ label: `Go to dinner with ${nameOf(charId)}’s family`, due: 'DINNER', opens: true,
    onPick: () => {
      startStagedScene(id, [charId], `I go to dinner to meet ${nameOf(charId)}'s family.`, () => { stage.set({ item: null, dinner: { who: charId, notes: [] } }) },
        () => { const now = clock(); return !!now && dinnerOn(now.date, now.time) === charId })
        .catch(error => console.warn('[private-affairs] going to dinner failed:', error))
    }
  }]
}

/** The dinner is on the calendar already, so nothing said of it becomes a plan as well. */
export function noPlan(charKeys: readonly string[]): string[] {
  const now = clock()
  const state = relationships.read()
  const who = now ? Object.keys(state.families).filter(charId => { const npc = character(charId); const { kind, on, result } = state.families[charId]; return kind !== 'furious' && on !== undefined && !result && on >= now.date && !!npc && charKeys.includes(charKeyOf(npc.firstName, npc.lastName)) }) : []
  return who.map(charId => `PLANS never counts the dinner with ${nameOf(charId)}'s family on ${longDate(state.families[charId].on!, now!.season)}: it is on the calendar already.`)
}

const topic = /\b(?:famil(?:y|ies)|parents?|father|mother|dad|mom|mum|dinner|folks|home)\b/i
/** What a scene or a text with her is told of them, once the talk comes near. */
export function familyLines({ charId, firstName: name }: Character, date: number, text: string): string[] {
  const state = relationships.read()
  const family = familyOf(charId, state)
  if (!family || family.kind === 'nothing' || !open(charId, state) || atDinner()) return []
  const { who, kind, on, result, moved } = family
  const due = on !== undefined && !result && on >= date
  if (!due && !topic.test(text)) return []
  if (kind === 'furious') {
    if (result === 'took') return []
    return [`${name}'s family: ${who} ${result === 'cut' ? 'They have cut her off for good, as she would not go home with them and leave the reader. She has nobody to go back to.'
      : due ? `They know about the baby.${family.by ? ` ${wayKnown(charId, date, state)}.` : ''} They come on ${longDate(on, clock()?.season ?? 'spring')}, late in the evening, to take her home for good, and refuse to meet or speak to the reader. They have not arrived. Only after all evening activities can they come. No call, escape, pickup or final decision in this scene or chat. She is an adult and nobody can make her go. ${stays(charId, date, state) ? 'She means to tell them no, for the reader and the baby, though they will cut her off for it.' : 'As things stand she will go with them. Make clear she needs a promise to be there for good. Only a promise she believes changes that.'}`
        : 'They do not know about the baby, and she is afraid of what they will do when they find out.'}`]
  }
  const how = family.by ? ` ${wayKnown(charId, date, state)}.` : ''
  const stands = kind === 'broken' ? family.told ? 'Where any of them are left, she has told them about the baby, and they want nothing to do with it.' : 'They do not know about the baby.'
    : result === 'won' ? 'The reader has had dinner with them, and they like the reader and are on the side of the two.'
      : result ? `${result === 'never' ? 'The reader never came to the dinner they had asked them to' : 'The reader has had dinner with them, and it went badly'}. They would rather have her home.`
        : due ? `They know about the baby.${how} They expect the reader for dinner on ${longDate(on, clock()?.season ?? 'spring')}, in the evening, ${place(charId, state)}. ${moved ? 'It has been moved once already, and they will not move it again.' : 'If the reader cannot come she gets them to agree to the Saturday after, once.'} No other day or hour can be had`
          + '. The dinner is not played here.' : knows(charId, date, state) ? 'They know about the baby.' : `They do not know about the baby. ${kind === 'strict' ? 'She dreads the day they find out.' : 'She means to tell them before long.'}`
  return [`${name}'s family: ${who} ${stands}`]
}

// ---- the dinner

const answerField = 'privateAffairsAtTable'
const wants: Record<TableQuestion, string> = {
  plan: 'what the reader means to do now that there is a child', care: 'how the reader will look after the two of them, money and time and all', her: 'what she is to the reader'
}
const longest = 9
const close = (charId: string, date: number) => {
  const info = characterInfo(charId)
  const npc = character(charId)
  return !!info && !!npc && (info.flags.isLover || ['trusted', 'devoted'].includes(dispositionOf(affectionFor(info, date, npc))))
}
const said = ({ notes }: Dinner): Partial<Record<TableQuestion, Manner>> => Object.fromEntries(notes.flatMap(({ answers }) => answers.map(({ question, manner }) => [question, manner])))
const ready = (dinner: Dinner) => tableQuestions.every(one => said(dinner)[one]) || turnsIn() >= longest
/** Whether they have come to like the reader: a warm family needs one good answer, a strict one all three, and somebody close to the reader speaks up once. */
export function won(dinner: Dinner, date: number, state: State = relationships.read()): boolean {
  const answers = said(dinner)
  const good = tableQuestions.filter(one => answers[one] === 'good').length
  const rude = dinner.notes.filter(note => note.rude).length
  return good + (good < 3 && close(dinner.who, date) ? 1 : 0) - rude >= (familyOf(dinner.who, state)?.kind === 'strict' ? 3 : 1)
}

/** Has the scene writer play the dinner: getting there, the talk at the table and how it ends. */
export function dinnerRequest(request: StructuredRequest, date: number): StructuredRequest {
  const dinner = atDinner()
  const state = relationships.read()
  const family = dinner && familyOf(dinner.who, state)
  const schema = request.schema.schema as { properties?: Record<string, any>; required?: string[] }
  const { lines, ...others } = schema.properties ?? {}
  if (!dinner || !family || !lines?.items?.properties?.speaker) return request
  const name = nameOf(dinner.who)
  const names = voices(dinner.who, family)
  const closing = !('end_scene' in others)
  const opening = !closing && !('summary' in others)
  const decide = !opening && !closing && ready(dinner)
  const good = won(dinner, date, state)
  const baby = babyOf(dinner.who, state)
  const along = daysAlong(state, dinner.who, date)
  const lover = characterInfo(dinner.who)?.flags.isLover
  const fields: Record<string, unknown> = {}
  const turn = [
    'THE DINNER',
    `This scene is a dinner on Saturday evening, ${place(dinner.who, state)}, where ${name}'s family meets the reader for the first and only time. ${family.who} They are ${family.kind === 'strict' ? 'hard to please: they have plans for her that the reader is no part of, they weigh every word, and nothing vague gets past them' : 'good to her and curious about the reader: too many questions, too much on every plate, and a warning or two that is meant'}. Play them as this family and no other would be.`,
    `${listed(names)} ${names.length > 1 ? 'speak for the family and are' : 'speaks for the family and is'} given as "speaker" ${names.map(one => `"${one}"`).join(' or ')}, word for word. They are never drawn. Anybody else at or around the table stays in the narration. ${name} sits beside the reader and speaks for herself.`,
    `HOW THEY HEARD: ${wayKnown(dinner.who, date, state)}. Where the two have texted or spoken about it already, it was as she said then.`,
    `WHAT THEY KNOW: ${baby ? `${name} has ${childAs(baby, date - baby.on)} with the reader${baby.adopted ? '' : ', who is there too'}` : `${name} is pregnant by the reader${along === undefined ? '' : `, in week ${Math.floor(along / 7) + 1}`}`}. ${lover ? 'The two are a couple.' : 'The two are no couple, and that sits badly with them.'}${has(state.vows, dinner.who) ? ' She has told them that the reader promised to be there for good.' : ''} They know of nobody else the reader sees, and ${name} does not bring it up. ${has(state.away, dinner.who) ? state.away[dinner.who].moved ? `They know that ${name} gave up her place on campus for it.` : `They know that ${name} was expelled over it.` : 'They have heard of no hearing or letter from the university.'}`,
    `Everybody is an adult, ${name} included: her family can push, but decides nothing for her. However dark the mood, nobody is hurt or threatened with it. Nobody from campus is run into, and nothing here is sexual.`,
    'THIS PART OF IT'
  ]
  if (opening) turn.push(`Bring the reader to the table and have ${name} introduce them. It is awkward in a way that fits this family. End on something for the reader to answer, before any of the hard questions.`)
  else if (closing) turn.push(`The evening is over. ${good ? 'They have come to like the reader.' : 'They have not come to like the reader, and would rather have her home with them.'} Nothing here takes that back.`)
  else if (decide) {
    turn.push(`They have heard enough. They first answer what the reader has just said, then let the reader know what they make of them, each in their own way: ${good ? `the reader has won them over${family.kind === 'strict' ? ', grudgingly, and they say what it was that did it' : ''}` : `the reader has not won them over. They say why, and to ${name} that there is a room for her at home. She does not answer that tonight`}. Nothing said in this reply changes it. Then the evening ends, and end_scene is true.`)
  } else {
    const answers = said(dinner)
    const left = tableQuestions.filter(one => !answers[one])
    fields[answerField] = { type: 'object', additionalProperties: false, required: ['answers', 'rude'], properties: {
      answers: { type: 'array', items: { type: 'object', additionalProperties: false, required: ['question', 'answer'], properties: { question: { type: 'string', enum: tableQuestions }, answer: { type: 'string', enum: manners } } } }, rude: { type: 'boolean' } } }
    turn.push(
      `They still want to know ${left.map(one => wants[one]).join('; ')}. They come to these as the talk leads there, one at a time and in their own words, with food, silence and small talk in between, and press the point once where an answer is vague. ${close(dinner.who, date) ? `Where the reader stumbles, ${name} may speak up for them.` : `${name} watches how the reader does and does not come to their rescue.`} Stop as soon as the reader has something to answer. Nobody says yet what they make of the reader, and nobody leaves.`,
      `For ${answerField}, judge only what the reader's action has just said, as this family would. answers has one entry for each of these it settles: ${tableQuestions.map(one => `${one} (${wants[one]})`).join(', ')}. good: a real answer that would count for something with them. weak: still vague or hollow after they have pressed the point, or one they would think little of. dodged: the reader refuses or changes the subject. Leave out what was not talked about or is still being asked. rude is true only if the reader has insulted them or her, or made a scene.`
    )
  }
  const at = request.user.lastIndexOf('YOUR TURN')
  const block = `${turn.join('\n')}\n\n`
  const user = at >= 0 ? request.user.slice(0, at) + block + request.user.slice(at) : `${request.user}\n\n${block}`
  const { end_scene: _end, ...on } = others
  const rest = opening || (!closing && !decide) ? on : others
  return { ...request, user: !closing && !decide ? keepSceneOpen(user) : user,
    schema: { ...request.schema, schema: { ...request.schema.schema, required: [...(schema.required ?? []).filter(key => key in rest || key === 'lines'), ...Object.keys(fields)],
      properties: { lines: { ...lines, items: { ...lines.items, properties: { ...lines.items.properties, speaker: { ...lines.items.properties.speaker, enum: [...lines.items.properties.speaker.enum, ...names] } } } }, ...rest, ...fields } } } }
}
/** Keeps what a reply made of the reader. */
export function tableLanded({ reply, at }: SceneReplyLanded) {
  const now = stage.read()
  if (!now.dinner) return
  const raw = (reply as Record<string, unknown>)[answerField] as { answers?: unknown; rude?: unknown } | null | undefined
  if (!raw || typeof raw !== 'object') return
  const answers = (Array.isArray(raw.answers) ? raw.answers : []).flatMap(one => tableQuestions.includes(one?.question) && manners.includes(one.answer) ? [{ question: one.question as TableQuestion, manner: one.answer as Manner }] : [])
  if (answers.length || raw.rude === true) stage.set({ ...now, dinner: { ...now.dinner, notes: [...now.dinner.notes, { at, answers, ...(raw.rude === true ? { rude: true as const } : {}) }] } })
}
/** A reply taken back made nothing of anything. */
export function cutTable({ length }: { length: number }) {
  const now = stage.read()
  if (now.dinner?.notes.some(({ at }) => at >= length)) stage.set({ ...now, dinner: { ...now.dinner, notes: now.dinner.notes.filter(({ at }) => at < length) } })
}

/** Somebody at the table is no more than a name and the shape of a person. */
const face = `data:image/svg+xml,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" fill="#f2e9da"/><circle cx="32" cy="24" r="12" fill="#9b2d52"/><path d="M8 64c0-16 10-24 24-24s24 8 24 24z" fill="#9b2d52"/></svg>')}`
/** Who else may speak in the scene being played, or in one read again. */
export function tableVoices(cast: readonly string[]): { name: string; face: string }[] {
  const { families } = relationships.read()
  return cast.flatMap(charId => families[charId]?.heads.length ? voices(charId, families[charId]).map(name => ({ name, face })) : [])
}

// ---- what comes of it

/** After every slot: how the dinner went, or that nobody came. */
export function settleFamily({ before }: Pick<SlotSettled, 'before'>) {
  const { date, time } = before
  const dinner = atDinner()
  for (const charId of Object.keys(relationships.read().families)) {
    const state = relationships.read()
    const { on, no, result, moved } = state.families[charId]
    if (state.families[charId].kind === 'furious') {
      settleFetching(charId, date, time)
      continue
    }
    if (result || on === undefined) continue
    if (dinner?.who === charId) {
      finish(charId, won(dinner, date, state) ? 'won' : 'lost', date)
      continue
    }
    const over = on < date || (on === date && time === 1)
    // Called off in time it is a week later, once, and an illness costs nothing.
    const ill = on === date && time === 1 && readerSick(date, 1)
    if ((no && !moved && !over) || ill) {
      const next = evening(charId, on + 1, state)
      const { no: _no, on: _on, ...rest } = state.families[charId]
      relationships.set({ ...state, families: { ...state.families, [charId]: { ...rest, ...(next === undefined ? {} : { on: next }), ...(ill ? {} : { moved: true as const }) } } })
    } else if (over) {
      if (open(charId, state)) finish(charId, 'never', date)
      else put(charId, { on: undefined })
    }
  }
}
const change = (charId: string, leaving: Parameters<typeof leaveCampus>[2]): boolean => {
  const done = leaveCampus(id, charId, leaving)
  if (!done.ok) console.warn('[private-affairs] being fetched home failed:', done.error.message)
  return done.ok
}
const atHome = 'living at home with her family, who hardly let her out of their sight'
/** The evening they come for her, and a promise that reaches her at home after all. */
function settleFetching(charId: string, date: number, time: number) {
  const state = relationships.read()
  const { on, result } = state.families[charId]
  if (result === 'took') {
    if (!has(state.vows, charId) || !open(charId, state) || !change(charId, { now: 'living in a small place of her own up the tram line, having walked out on her family', quiet: false })) return
    put(charId, { result: 'cut', told: undefined })
    return addMemory(id, charId, { date, type: 'loved', desc: 'the reader promised to be there, and she walked out on her family for it' })
  }
  if (result || on === undefined || on > date || (on === date && time !== 1)) return
  if (!open(charId, state)) return put(charId, { on: undefined })
  const away = has(state.away, charId) ? state.away[charId] : undefined
  // Whoever is packing already or has the baby that night is left alone for the week.
  if ((away && !away.stand) || atHospital(charId, on, state)) return put(charId, { on: fetching(charId, on + 1, state) })
  const parting = state.partings[charId]
  if (!parting && stays(charId, date, state)) {
    put(charId, { result: 'cut' })
    return addMemory(id, charId, { date, type: 'loved', desc: 'she chose the reader over her family, who cut her off for it' })
  }
  const now = parting?.how === 'adoption' ? parting.now : atHome
  if (!change(charId, { ...(away ? {} : { how: 'was taken out of Venus University by her family' }), now, here: null })) return
  const { [charId]: _checks, ...checks } = state.checks
  const settled = parting && parting.until === undefined
  relationships.set({ ...state, checks, families: { ...state.families, [charId]: { ...state.families[charId], result: 'took' } },
    away: { ...state.away, [charId]: away ?? { last: date, stand: 'seen', moved: 'home' } },
    partings: { ...state.partings, [charId]: settled ? { ...parting, how: parting.how === 'adoption' ? 'adoption' : 'family', now } : { how: 'family', now, on: date, until: date + 10, why: 'family' } } })
  if (settled) part(charId)
  else addMemory(id, charId, { date, type: 'disliked', desc: 'her family came to take her home, and the reader had promised her nothing' })
}
function finish(charId: string, result: NonNullable<Family['result']>, date: number) {
  put(charId, { result })
  addMemory(id, charId, { date, ...(result === 'won' ? { type: 'loved' as const, desc: 'the reader sat through dinner with her family and won them over' }
    : result === 'lost' ? { type: 'disliked' as const, desc: 'dinner with her family went badly, and they did not take to the reader' }
      : { type: 'hated' as const, desc: 'the reader never came to the dinner with her family, and left her to explain it' }) })
  const state = relationships.read()
  // Somebody the reader has been good to stands up to them.
  if (result === 'won' || close(charId, date) || state.partings[charId]) return
  relationships.set({ ...state, partings: { ...state.partings, [charId]: { how: 'family', now: 'living back home with her family', on: date, until: date + 10, why: 'family' } } })
}

const status = (text: string, polarity?: 'positive' | 'negative'): SceneLine => ({ speaker: '', text, status: { marks: [], ...(polarity ? { polarity } : {}) } })
export function familyReport({ before }: SlotReport): SceneLine[] {
  if (before.replaying || before.createdScene) return []
  const { date, time } = before
  const dinner = atDinner()
  const lines: SceneLine[] = []
  if (dinner) lines.push(won(dinner, date) ? status(`You won ${nameOf(dinner.who)}’s family over.`, 'positive') : status(`${nameOf(dinner.who)}’s family didn’t take to you.`, 'negative'))
  const state = relationships.read()
  const fetched = time !== 1 ? [] : Object.keys(state.families).filter(charId => coming(charId, state) && state.families[charId].on === date && open(charId, state) && !(has(state.away, charId) && !state.away[charId].stand) && !atHospital(charId, date, state))
  // What she told them she writes herself.
  lines.push(...fetched.map(charId => status(`${nameOf(charId)}’s family came for her tonight.`)))
  const missed = dinnerOn(date, time)
  if (!dinner && missed !== undefined && !readerSick(date, 1)) lines.push(status(`${nameOf(missed)}’s family waited for you. You never came.`, 'negative'))
  return lines
}
/** Whom it is dinner with, and with whose family, at the table. */
export const atTable: ModHooks['sceneStaging'] = () => { const dinner = atDinner(); return dinner ? { voices: tableVoices([dinner.who]) } : null }

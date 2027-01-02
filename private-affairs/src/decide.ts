import { awayLine } from './away'
import { botSays, character, characterInfo, clock, gameFacts } from '@vx/modkit/renderer'
import { affectionFor, charKeyOf, dispositionOf, seededRand, type Character, type StructuredRequest } from '@vx/modkit/shared'
import { daysAlong, reader } from './conception'
import { expecting, readyToTell } from './expecting'
import { birthCosts, hospital } from './hospital'
import { id } from './mod'
import { gist, latest, lettersOf, mayRegisterLate, weekdays } from './letters'
import { heardOf, isOut, overheardLine } from './rumors'
import { unhurried } from './pace'
import { relationships, type Decision, type Effects, type State, type What } from './preferences'

export const decideField = 'privateAffairsDecides'
/** The weekday she has named for ending it. */
export const goesField = 'privateAffairsGoes'
/** Whether the reader has gone there with her. */
export const wentField = 'privateAffairsWent'
export const newsField = 'privateAffairsToldDecision'
export const readerField = 'privateAffairsReaderTold'
export const overField = 'privateAffairsReaderToldOver'

const lastRegister = 8
const lastEnd = 10
/** How long she waits for the reader to talk it through before settling it alone. */
const patience = 10
// A check-up every two weeks. The second one missed is let stand for a week.
export const checkEvery = 14
const lapsesAfter = 2 * checkEvery + 7

export const pregnantTopic = /\b(?:pregnan\w*|knock(?:s|ed|ing)?\s+\w*\s*up|late period|missed (?:her|my|your|a) period|period(?:['’]s| is) late|(?:hav(?:e|ing)|carry(?:ing)?|expecting) (?:a|my|your|his|our|this) (?:baby|child|kid)|preg(?:go|gers)|abortion)\b/i
// Asked again after she settled on hiding it, only where registering or ending it is named.
const changeTopic = /\b(?:regist\w*|dean\w*|hearing|student health|abortion|terminat\w*|end(?:ing)? (?:it|the pregnancy)|chang\w* (?:your|my|her) mind)\b/i
const decideTopic = /\b(?:regist\w*|dean\w*|hearing|student health|clinic|decid\w*|decision|hid(?:e|ing|den)|secret|keep(?:ing)? it|end(?:ing)? it|terminat\w*|baby|what (?:do|will|should|are) (?:we|you))\b/i
const readerTopic = /\b(?:expecting|two (?:pink )?lines|positive|you(?:['’]re| are) (?:the|going to be a) (?:father|dad)|be a (?:father|dad)|be parents|it['’]s yours)\b/i
// What somebody who knew of it may be told in few words.
const overTopic = /\b(?:ended it|not (?:having|keeping) (?:it|the baby)|t(?:ook|aken) care of it|it['’]s (?:over|done)|went through with it|appointment|procedure|clinic)\b/i

export const mayBeAboutReader = (text: string) => pregnantTopic.test(text) || readerTopic.test(text)

const week = (along: number) => Math.floor(along / 7) + 1
const has = (record: object, key: string) => Object.hasOwn(record, key)

/** What is still open to somebody this far along. */
export function openTo(along: number, late = false): What[] {
  return [...(week(along) <= lastRegister || late ? ['register'] as const : []), 'hide', ...(week(along) <= lastEnd ? ['end'] as const : [])]
}

/** Whether the reader may still register, or has only just found out. */
export function mayRegister(along: number, learned?: number): boolean {
  return week(along) <= lastRegister || (learned !== undefined && along - learned < 7)
}
export const mayEnd = (along: number) => week(along) <= lastEnd

/** How long somebody is quieter after ending a pregnancy, and the reader rests. */
const quietFor = 14
const restFor = 3

/** Days since somebody ended a pregnancy, for as long as it still tells on them. */
export function sinceEnding(who: string, date: number, state: State = relationships.read()): number | undefined {
  const on = has(state.endings, who) ? state.endings[who].on : undefined
  return on !== undefined && date >= on && date - on < quietFor ? date - on : undefined
}

export const resting = (date: number, state: State): boolean => (sinceEnding(reader, date, state) ?? restFor) < restFor

const quiet = (days: number) => days < quietFor / 2 ? 'is quieter than usual and tires easily' : 'is still a little quieter than usual, and more herself by the day'
const fair = 'Never judge or punish anybody for it in the telling, and never bring in a baby.'

/** What a text of hers sent unasked is told in those two weeks. */
export function quietLine(npc: Character, date: number): string | undefined {
  const days = sinceEnding(npc.charId, date)
  return days === undefined ? undefined : `${npc.firstName} ${quiet(days)}. She does not say why, so do not suggest a cause.`
}

/** Whether something she settled has not reached the reader, who knows she was pregnant. */
export function hasNews(charId: string, state: State = relationships.read()): boolean {
  if (has(state.endings, charId)) return state.endings[charId].knew && !state.endings[charId].known
  // What she meant to do about registering is nothing to tell once she has been expelled for it.
  if (has(state.away, charId) && state.decisions[charId]?.what !== 'end') return false
  return has(state.told, charId) && has(state.decisions, charId) && !state.decisions[charId].known
}

export const settledOn: Record<What, string> = {
  register: 'register the pregnancy with Student Health, which the university allows',
  hide: 'keep the pregnancy without registering it, and tell the university nothing',
  end: 'end the pregnancy at Student Health'
}

/** What she has to say, as it reads after her name. */
export function newsOf(charId: string, state: State = relationships.read()): string {
  const on = has(state.endings, charId) ? state.endings[charId].on : undefined
  return has(state.endings, charId) ? `telling the reader that she has ended the pregnancy${on === undefined || on < 0 ? '' : `, at Student Health on ${weekdays[on % 7]} morning`}`
    : `telling the reader that she has decided to ${settledOn[state.decisions[charId].what]}`
}

const notGoodbye = 'Never as a goodbye or once the scene is closing: then it waits for another time'
const source = (dm: boolean) => dm ? 'RECENT MESSAGES' : 'SCENE SO FAR'

/** What the Dean's office has written of `carrier`'s pregnancy by today, and whether that has opened registering again. */
function letterOf(carrier: string): string | undefined {
  const now = clock()
  // The reader's own says only what they have opened.
  const letter = !now ? undefined : carrier !== reader ? latest(carrier, now.date) : lettersOf(now.date).findLast(one => one.carrier === reader && one.letter.read)?.letter
  return now && letter && gist(carrier, letter, now.date, now.season)
}
function lateFor(carrier: string): boolean {
  const now = clock()
  return !!now && mayRegisterLate(carrier, now.date)
}

// She goes by the reader's word alone, as she cannot know what they have.
const money = `Having a baby at ${hospital} costs about $${birthCosts.toLocaleString('en-US')}, more than she can easily pay alone. She knows that and may wonder aloud how the two of them would manage. She does not know what money the reader has, only what they tell her, and neither narration nor she says how much it is. A plan, a job, a joke or silence each tell her something, beside how the reader has treated her, and none of them settles it by itself. `

/** How far along she is on the day she ends it. */
const goesOn = ({ along, goes }: Decision) => goes ?? along + 1
/** When that is, seen from a day on which she is `along`. */
function goesWhen(decision: Decision, along: number): string {
  const days = goesOn(decision) - along
  const now = clock()
  return days <= 0 ? 'this morning' : days === 1 || !now ? 'tomorrow morning' : `on ${weekdays[(now.date + days) % 7]} morning`
}
const appointment = (name: string) => `If this scene has the reader at Student Health with her, it is for that. They come in together, she gives her name at the front desk and they wait until she is called. Whether the reader goes in with her or waits outside is up to the two of them. What is done there is never shown or described: a line of narration passes over it, and the scene goes on after, with ${name} tired and the two of them on their way. ${unhurried} ${fair}`

/** Where her decision stands, for a scene or text in which the reader knows she is pregnant. */
export function decisionLine(npc: Character, along: number, where: 'scene' | 'group' | 'dm'): string {
  const { charId } = npc
  const state = relationships.read()
  // Registering is nothing to somebody the university has done with.
  if (has(state.away, charId)) return awayLine(npc, clock()?.date ?? 0, state) ?? ''
  const written = letterOf(charId)
  const bounds = (state.decisions[charId]?.what === 'hide' && where !== 'group' ? 'While enrolled, prenatal check-ups are at Student Health after registration. No private clinic appointments. ' : '') + (written ? `The Office of the Dean of Students has written to her: ${written}. ${where === 'group' ? 'She says nothing of that here. ' : ''}Do not bring in a birth, or a hearing taking place.`
    : 'Do not bring in a birth or the university finding out.')
  const decision = has(state.decisions, charId) ? state.decisions[charId] : undefined
  if (!decision) {
    const open = openTo(along, lateFor(charId))
    return `She has not decided what to do. ${where === 'group' ? '' : `If they talk it through she may decide to ${open.map(what => settledOn[what]).join(', or to ')}. It is hers to decide, ${written ? '' : 'she needs no hurry, '}and the reader cannot decide it for her. ${open.includes('end') ? `${money}Ending it takes one morning at Student Health, on any day she likes, with the reader there or without. ` : ''}`}${bounds}`
  }
  if (!decision.known) {
    return `She has decided to ${settledOn[decision.what]}. The reader does not know that yet${where === 'group' ? ', and she says nothing of it here' : `, unless ${source(where === 'dm')} shows it, and she says so once there is a moment for it. ${notGoodbye}`}. ${bounds}`
  }
  const ends = decision.what === 'end'
  return `She has decided to ${settledOn[decision.what]}${ends ? `, and goes ${goesWhen(decision, along)}` : ''}. ${ends && where === 'scene' && along >= goesOn(decision) ? `${appointment(npc.firstName)} ` : ''}${bounds}`
}

/** What is said of a pregnancy of hers that is over, or undefined without one. */
export function endingLine(npc: Character, date: number, text: string, where: 'scene' | 'group' | 'dm'): string | undefined {
  const { charId, firstName: name } = npc
  const { endings } = relationships.read()
  if (!has(endings, charId)) return undefined
  const { how, knew, known, date: day } = endings[charId]
  const raised = pregnantTopic.test(text)
  if (how === 'over') return !raised ? undefined : knew
    ? `${name}'s pregnancy is behind them since the break. If it comes up, she says as little as she can. Never explain what happened, and never bring in a baby.`
    : `${name} was pregnant until the break. The reader never knew, and she does not say so. She is not pregnant now.`
  const days = sinceEnding(charId, date)
  const mood = days === undefined ? '' : ` She ${quiet(days)}. ${fair}`
  if (knew && !known && where !== 'group') {
    return `${name} ended her pregnancy on ${day}. The reader knew of the pregnancy but not of this, unless ${source(where === 'dm')} shows it, and she says so once there is a moment for it. ${notGoodbye}.${mood}`
  }
  if (!raised) {
    if (days === undefined || !known || where === 'group') return quietLine(npc, date)
    return `${name} ended her pregnancy on ${day}, and the reader knows.${mood} She does not bring it up herself, and talks of it only as far as the reader does. Whether the reader stood by her or pushed her is what stays with her.`
  }
  return `${name} ended her pregnancy on ${day}. ${known ? 'The reader knows, and nobody else here does.' : knew ? 'The reader knew of the pregnancy but not of this, and she says nothing of it here.' : 'The reader never knew she was pregnant, and she does not say so.'} She is not pregnant now.${mood}`
}

/** The reader's own pregnancy, as somebody they talk to may know it. */
export function readerLines(npc: Character, date: number, text: string, where: 'scene' | 'group' | 'dm', shown = false): string[] {
  const state = relationships.read()
  const { charId, firstName: name } = npc
  const raised = shown || pregnantTopic.test(text) || readerTopic.test(text)
  const confided = has(state.confided, charId)
  const along = state.known ? daysAlong(state, reader, date) : undefined
  if (along === undefined) {
    const over = has(state.endings, reader) ? state.endings[reader] : undefined
    if (over && raised && !confided && !has(state.heard, charId) && heardOf(charId, reader, state)) {
      return [`${name} had heard that the reader was pregnant. It is over since, which ${name} does not know unless ${source(where === 'dm')} shows the reader saying so. Never give it away or explain what happened, and never bring in a baby.`]
    }
    if (!over || !(raised || (where !== 'group' && sinceEnding(reader, date, state) !== undefined))) return []
    if (has(state.heard, charId)) {
      return [`The reader was pregnant and is not any more${over.date ? `, since ${over.date}` : ''}. ${name} has heard so from the reader.${over.by === charId ? ` ${name} was the father.` : ''} ${where === 'group' ? 'Anybody else here knows only if the reader has told them. ' : ''}${name} has feelings of their own about it, and lets the reader decide how much to talk of it. ${fair}`]
    }
    return confided
      ? [`The reader told ${name} of being pregnant, and is not any more. ${name} does not know that unless ${source(where === 'dm')} shows the reader saying so. ${where === 'group' ? 'Anybody else here knows of neither unless the reader has told them. ' : ''}Never give it away or explain what happened, and never bring in a baby.`] : []
  }
  const overheard = overheardLine(npc, date, raised, where, shown)
  if (overheard !== undefined) return overheard ? [overheard] : []
  if (!raised && (!confided || where === 'group')) return []
  const by = state.pregnancies[reader].by === charId ? `${name} is the father.` : `${name} is not the father, ${state.rumors[reader]?.who[charId]?.father ? `and knows that ${character(state.pregnancies[reader].by)?.firstName ?? 'somebody else'} is` : 'and knows who is only if the reader has said'}.`
  return [confided
    ? `The reader is pregnant, in week ${week(along)}, and has told ${name}. ${by} ${where === 'group' ? 'Anybody else here knows only if the reader has told them, or as said below. ' : ''}${isOut(reader, state) ? 'Word of it has got around campus. ' : ''}What to do about it is the reader's own decision, whatever ${name} feels or hopes. ${letterOf(reader) ? `The Office of the Dean of Students has written to the reader: ${letterOf(reader)!.replace('her record', 'the reader’s record')}. ${name} knows of that only if the reader has said so or shown the letter. Do not bring in a birth, or a hearing taking place,` : 'Do not bring in a birth or the university finding out,'} nor an end to the pregnancy unless the reader does.`
    : `The reader is pregnant, in week ${week(along)}. ${name} does not know, unless ${source(where === 'dm')} shows the reader saying so${shown ? ' or the letter shown now does' : ''}, and reacts to it only once the reader does. ${by}`]
}

/** What the reader has to tell of their own: that there is a pregnancy, or that it is over. */
function ownNews(state: State) {
  return state.known && has(state.pregnancies, reader) ? { field: readerField, effect: 'readerTold', known: state.confided, what: 'that the reader is pregnant' } as const
    : has(state.endings, reader) && state.endings[reader].knew ? { field: overField, effect: 'readerOver', known: state.heard, what: 'that the reader was pregnant and is not any more' } as const : undefined
}

/** Whether `text` may hold the reader telling that. */
function mayTell(text: string, confided: boolean, state: State): boolean {
  return pregnantTopic.test(text) || readerTopic.test(text) || (confided && has(state.endings, reader) && overTopic.test(text))
}

/** Asks at the end of a scene with several who among them heard the reader say it. */
export function askGroup(request: StructuredRequest, cast: readonly Character[], text: string): StructuredRequest {
  const state = relationships.read()
  const news = ownNews(state)
  if (!news) return request
  const open = cast.filter(npc => !has(news.known, npc.charId)).map(npc => charKeyOf(npc.firstName, npc.lastName))
  const { properties, required } = request.schema.schema
  if (!open.length || !mayTell(text, cast.some(npc => has(state.confided, npc.charId)), state)
    || !properties || typeof properties !== 'object' || !Array.isArray(required)) return request
  return {
    ...request,
    user: `${request.user}\nFor ${news.field}, list everybody the reader has told, in SCENE SO FAR, ${news.what}, those standing by as it was said among them. A guess, a joke or anybody else's pregnancy does not count. Otherwise return [].`,
    schema: { ...request.schema, schema: {
      ...request.schema.schema, properties: { ...properties, [news.field]: { type: 'array', items: { type: 'string', enum: open } } }, required: [...required, news.field]
    } }
  }
}

/** Whom of `cast` a scene with several says the reader told, and what of. */
export function groupTold(cast: readonly Character[], response: object): { npc: Character; effects: Pick<Effects, 'readerTold' | 'readerOver'> }[] {
  const news = ownNews(relationships.read())
  const told: unknown = news && news.field in response ? (response as Record<string, unknown>)[news.field] : undefined
  if (!news || !Array.isArray(told)) return []
  return cast.filter(npc => told.includes(charKeyOf(npc.firstName, npc.lastName)) && !has(news.known, npc.charId))
    .map(npc => ({ npc, effects: { [news.effect]: true } }))
}

/** Which of these a reply is asked for. A scene is asked at its end, when she may have told him in it. */
export function askDecisions(request: StructuredRequest, npc: Character, date: number, text: string, dm?: { slot: number }): StructuredRequest {
  const state = relationships.read()
  const { charId, firstName: name } = npc
  const raised = pregnantTopic.test(text)
  const at = expecting(charId, date, state)
  const where = dm ? 'RECENT MESSAGES or the new reply' : 'SCENE SO FAR'
  const fields: Record<string, unknown> = {}
  const rules: string[] = []
  const fresh = dm && state.fresh[charId]?.slot === dm.slot ? state.fresh[charId].kind : undefined
  if (hasNews(charId, state) || fresh === 'news') {
    fields[newsField] = { type: 'boolean' }
    rules.push(`For ${newsField}, return true only if, in ${where}, ${name} has told the reader what she decided about the pregnancy. Otherwise return false.`)
  } else if (at && !has(state.away, charId) && (at.stage === 'told' || (!dm && at.stage === 'knows'))) {
    const decision = has(state.decisions, charId) ? state.decisions[charId] : undefined
    const open = !decision ? raised || decideTopic.test(text) : decision.what === 'hide' ? changeTopic.test(text) : false
    const ways = openTo(at.along, lateFor(charId))
    if (open || fresh === 'decided') {
      fields[decideField] = { type: 'string', enum: ['none', ...ways] }
      if (ways.includes('end')) {
        fields[goesField] = { type: 'string', enum: ['none', ...weekdays] }
        rules.push(`For ${goesField}, return the weekday on which ${name} has said, in ${where}, that she will go to Student Health to end the pregnancy, on her own or with the reader. Return none where she has named no day or is not ending it.`)
      }
      rules.push(`For ${decideField}, return what ${name} herself has clearly made up her mind to do about her pregnancy in ${where}: ${ways.map(what => `${what} (${settledOn[what]})`).join(', ')}. Return none while she is unsure, has only been asked or advised, or the reader says it for her.`)
    }
  }
  const settled = has(state.decisions, charId) ? state.decisions[charId] : undefined
  if (!dm && at && settled?.what === 'end' && at.along >= goesOn(settled)) {
    fields[wentField] = { type: 'boolean' }
    rules.push(`For ${wentField}, return true only if, in ${where}, the reader has been at Student Health with ${name} for ending her pregnancy. Otherwise return false.`)
  }
  const own = ownNews(state)
  if (own && !has(own.known, charId) && mayTell(text, has(state.confided, charId), state)) {
    fields[own.field] = { type: 'boolean' }
    rules.push(`For ${own.field}, return true only if, in ${where}, the reader has told ${name} ${own.what}. A guess, a joke or anybody else's pregnancy does not count. Otherwise return false.`)
  }
  const { properties, required } = request.schema.schema
  if (!rules.length || !properties || typeof properties !== 'object' || !Array.isArray(required)) return request
  return {
    ...request,
    user: [request.user, ...rules].join('\n'),
    schema: { ...request.schema, schema: {
      ...request.schema.schema, properties: { ...properties, ...fields }, required: [...required, ...Object.keys(fields)]
    } }
  }
}

/** What a reply settles. `told` says she tells him of the pregnancy in the same breath. */
export function decisionSaid(npc: Character, response: object, date: number, told = false): Pick<Effects, 'decision' | 'goes' | 'news' | 'readerTold' | 'readerOver'> {
  const state = relationships.read()
  const at = expecting(npc.charId, date, state)
  const what = decideField in response ? response[decideField] : undefined
  const settled = has(state.decisions, npc.charId) ? state.decisions[npc.charId].what : undefined
  const own = ownNews(state)
  const open = at && (at.stage === 'told' || told) ? openTo(at.along, lateFor(npc.charId)).filter(one => one !== settled) : []
  const day = what === 'end' && goesField in response ? (weekdays as unknown[]).indexOf(response[goesField]) : -1
  // The next one of that name, as today's is under way.
  const goes = at && day >= 0 ? at.along + ((day - date % 7 + 7) % 7 || 7) : undefined
  return {
    ...(open.includes(what as What) ? { decision: what as What, ...(goes !== undefined && mayEnd(goes) ? { goes } : {}) } : {}),
    ...(newsField in response && response[newsField] === true && hasNews(npc.charId, state) ? { news: true } : {}),
    ...(own && (response as Record<string, unknown>)[own.field] === true && !has(own.known, npc.charId) ? { [own.effect]: true } : {})
  }
}

export function applyDecisions(charId: string, { decision, goes, news, readerTold, readerOver }: Pick<Effects, 'decision' | 'goes' | 'news' | 'readerTold' | 'readerOver'>, date: string, today: number) {
  const state = relationships.read()
  let next = state
  const along = daysAlong(state, charId, today)
  const before = has(state.decisions, charId) ? state.decisions[charId] : undefined
  if (decision && along !== undefined && has(state.told, charId) && (!before || before.what === 'hide')) {
    next = { ...next, decisions: { ...next.decisions, [charId]: { what: decision, along, known: true, ...(goes === undefined ? {} : { goes }) } } }
  }
  if (news) {
    if (has(next.endings, charId)) next = { ...next, endings: { ...next.endings, [charId]: { ...next.endings[charId], known: true } } }
    else if (before) next = { ...next, decisions: { ...next.decisions, [charId]: { ...before, known: true } } }
  }
  if (readerTold && (state.known || has(state.endings, reader)) && !has(state.confided, charId)) next = { ...next, confided: { ...next.confided, [charId]: date } }
  if (readerOver && has(state.endings, reader)) next = { ...next, heard: { ...next.heard, [charId]: true } }
  if (next !== state) relationships.set(next)
}

const without = <T>(all: Record<string, T>, key: string): Record<string, T> => {
  const { [key]: _gone, ...rest } = all
  return rest
}

/** Takes a pregnancy that has ended off the save, and keeps that it did. */
export function finish(carrier: string, date: string, on: number) {
  const state = relationships.read()
  if (!has(state.pregnancies, carrier)) return
  const own = carrier === reader
  const decision = has(state.decisions, carrier) ? state.decisions[carrier] : undefined
  relationships.set({
    ...state,
    pregnancies: without(state.pregnancies, carrier), told: without(state.told, carrier), toldAt: without(state.toldAt, carrier),
    decisions: without(state.decisions, carrier), checkups: without(state.checkups, carrier), visits: without(state.visits, carrier), checks: without(state.checks, carrier), fresh: without(state.fresh, carrier),
    ...(has(state.rumors, carrier) ? { rumors: { ...state.rumors, [carrier]: { ...state.rumors[carrier], over: true } } } : {}),
    endings: { ...state.endings, [carrier]: { how: 'ended', date, knew: own || has(state.told, carrier), known: own, on, ...(own ? { by: state.pregnancies[reader].by } : {}),
      // She says herself when it is done, and until then it looks to the reader as it did.
      ...(!own && has(state.told, carrier) ? { before: {
        since: state.pregnancies[carrier].since, paused: state.pregnancies[carrier].paused, told: state.told[carrier], ...(decision?.known ? { what: decision.what } : decision?.was ? { what: decision.was } : {})
      } } : {}) } },
    ...(own ? { heard: {}, known: undefined, learned: undefined, appointment: undefined, asking: undefined } : {})
  })
}

/** What she settles on by herself, warmer towards registering the closer she is to the reader. */
function decideAlone(npc: Character, date: number, along: number, mark: string): What {
  const info = characterInfo(npc.charId)
  const feels = info && dispositionOf(affectionFor(info, date, npc))
  const [register, hide] = info?.flags.isLover || feels === 'devoted' || feels === 'trusted' ? [0.6, 0.85] : feels === 'friendly' ? [0.4, 0.8] : [0.25, 0.75]
  const roll = seededRand(`${id}:decide:v1:${gameFacts().playthroughId}:${npc.charId}:${mark}`)()
  const what = roll < register ? 'register' : roll < hide ? 'hide' : 'end'
  return openTo(along).includes(what) ? what : 'hide'
}

/** What a day brings to pregnancies already known: her decision made alone, or carried out. */
export function settleDecisions(date: number, label: string, ledger: object | null = null) {
  for (const charId of Object.keys(relationships.read().pregnancies)) {
    const npc = charId === reader ? undefined : character(charId)
    const state = relationships.read()
    const at = npc && expecting(charId, date, state)
    if (!npc || !at || (at.stage !== 'told' && at.stage !== 'knows')) continue
    const decision = has(state.decisions, charId) ? state.decisions[charId] : undefined
    if (has(state.away, charId) && !decision) continue
    if (decision) {
      if (decision.what === 'end' && at.along >= goesOn(decision)) {
        finish(charId, label, date)
        // Nobody has to be told of what they were there for.
        if (ledger && (ledger as Record<string, unknown>)[wentField] === true) applyDecisions(charId, { news: true }, label, date)
      }
      continue
    }
    if (at.stage === 'told' && !has(state.toldAt, charId)) {
      relationships.set({ ...state, toldAt: { ...state.toldAt, [charId]: at.along } })
      continue
    }
    const from = at.stage === 'told' ? state.toldAt[charId] : at.since + 4
    if (at.along < from + patience) continue
    const { gaveContactInfo, blocked } = characterInfo(charId)?.flags ?? {}
    // She gives him a week more where she could still reach him.
    if (at.stage === 'knows' && at.along < from + patience + 7 && gaveContactInfo && !blocked && readyToTell(npc, characterInfo(charId), date, state)) continue
    const own = state.pregnancies[charId]
    relationships.set({ ...state, decisions: { ...state.decisions,
      [charId]: { what: decideAlone(npc, date, at.along, own.mark ?? String(own.since)), along: at.along, known: false } } })
  }
}

/** Days since the reader's last check-up, while registered. */
export function sinceCheckup(state: State, date: number): number | undefined {
  const own = has(state.decisions, reader) ? state.decisions[reader] : undefined
  const along = daysAlong(state, reader, date)
  return own?.what === 'register' && along !== undefined ? along - (own.seen ?? own.along) : undefined
}

export function checkupDue(state: State, date: number): boolean {
  return (sinceCheckup(state, date) ?? 0) >= checkEvery
}

/** Reminds a registered reader of a check-up each evening one falls due, and lets a neglected registration go. */
export function keepRegister(date: number, time: number) {
  const state = relationships.read()
  const along = state.known ? daysAlong(state, reader, date) : undefined
  if (along !== undefined && state.learned === undefined) relationships.set({ ...state, learned: along })
  if (state.appointment && along !== undefined && !mayEnd(along + (time === 1 ? 1 : 0))) {
    relationships.set({ ...relationships.read(), appointment: undefined })
    botSays(id, ['You’re past week 10 now, so we had to cancel your appointment. We’re still here if you want to talk about what comes next.'])
  }
  const since = sinceCheckup(state, date + 1)
  if (time !== 1 || since === undefined || along === undefined) return
  const own: Decision = state.decisions[reader]
  const nagged = own.nagged ?? 0
  const nag = (count: number, line: string) => {
    if (botSays(id, [line])) relationships.set({ ...relationships.read(), decisions: { ...relationships.read().decisions, [reader]: { ...own, nagged: count } } })
  }
  if (since >= lapsesAfter) {
    relationships.set({ ...relationships.read(), decisions: without(state.decisions, reader) })
    botSays(id, [`You have missed two check-ups, so we had to close your registration.${mayRegister(along) ? ` You can register again until week ${lastRegister}.` : ''}`])
  } else if (since >= 2 * checkEvery && nagged < 2) {
    nag(2, 'You missed your check-up. Please come in one morning this week, or we will have to close your registration.')
  } else if (since >= checkEvery && nagged < 1) {
    nag(1, 'Your check-up is due. Come by any morning, it won’t take long.')
  }
}

/** Asks once how the reader is, the evening the rest is over. */
export function checkIn(date: number, time: number) {
  const state = relationships.read()
  const days = sinceEnding(reader, date, state)
  if (time !== 1 || days === undefined || days < restFor - 1 || state.endings[reader].asked) return
  if (botSays(id, ['Hi, it’s Student Health. We just wanted to ask how you’re doing after your visit.', 'It’s normal to feel tired or low for a while. We’re here if you want to talk about it.'])) {
    relationships.set({ ...state, endings: { ...state.endings, [reader]: { ...state.endings[reader], asked: true } } })
  }
}

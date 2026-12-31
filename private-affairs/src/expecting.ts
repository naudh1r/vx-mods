import { awayNews, awayNote, finishWith, greeted, greetings, partingWith } from './away'
import { charCommitment, character, characterInfo, clock, conversation, formatNumericGameDate, gameFacts, rosterIds, scene, type ModHooks } from '@vx/modkit/renderer'
import { affectionFor, dispositionOf, seededRand, type Character, type CharInfo, type StructuredRequest } from '@vx/modkit/shared'
import { saidSex, sexAdded, sexLine, sexText, untold } from './sex'
import { birthFields, birthRules, birthTexts, saidBirth } from './birth'
import { checkUpTexts } from './checkups'
import { daysAlong, slotOf } from './conception'
import { cycleLength, cycleSeen, cycleTopic, indexOf, npcCycle, npcDelayOf, type OwnCycle } from './cycle'
import { applyDecisions, decisionLine, endingLine, hasNews, newsField, newsOf, quietLine, pregnantTopic as topic, settledOn } from './decide'
import { confronted, confrontsOver } from './fallout'
import { goesOnWithout, kinFieldOf, kinNews, kinSaid, lifeRule, lifeSchema, open as isOpen, type KinTopic } from './kin'
import { carriesAnothers, coupleText, knowsOfTheirs, toldByText } from './couples'
import { asksFor, asksOut, askedOut } from './saturdays'
import { id } from './mod'
import { cycleNews, cycleTurn, tellCycle } from './pillReasons'
import { confronts, isOut, markSeen, sharedWith, talkedOver } from './rumors'
import { relationships, type Effects, type State } from './preferences'

export const toldField = 'privateAffairsToldPregnant'
export const checkField = 'privateAffairsGetsChecked'

const checkTopic = /\b(?:check(?:ed|[ -]?ups?)?|tests?|clinic|doctor|nurse|student health|health cent(?:er|re))\b/i

const roll = (what: string, charId: string, mark: string) =>
  seededRand(`${id}:${what}:v1:${gameFacts().playthroughId}:${charId}:${mark}`)()
const span = (from: number, to: number, at: number) => from + Math.floor(at * (to - from + 1))

// The earliest a blood test finds one.
const findable = 10

type Stage = 'unaware' | 'worried' | 'knows' | 'told'
export interface Expecting {
  stage: Stage
  along: number
  week: number
  /** Days her period is overdue; under one, not yet. */
  late: number
  /** The day along she found out on. */
  since: number
}

/** Where a character's pregnancy stands on `date`, or undefined without one. It follows from the save alone. */
export function expecting(charId: string, date: number, state: State = relationships.read()): Expecting | undefined {
  const along = daysAlong(state, charId, date)
  if (along === undefined) return undefined
  const own = state.pregnancies[charId]
  const mark = own.mark ?? String(own.since)
  const start = own.day ?? indexOf(own.since, characterInfo(charId)?.moodCycleOffset ?? 0)
  const late = along - (cycleLength - start)
  const worried = Math.max(cycleLength - start + span(3, 7, roll('worry', charId, mark)), findable + 1)
  const asked = Object.hasOwn(state.checkups, charId) ? state.checkups[charId] + 1 : Infinity
  const since = Math.max(findable, Math.min(worried + span(1, 2, roll('check', charId, mark)), asked))
  return {
    along, late, since, week: Math.floor(along / 7) + 1,
    stage: Object.hasOwn(state.told, charId) ? 'told' : along >= since ? 'knows' : along >= worried ? 'worried' : 'unaware'
  }
}

/** How likely she is to tell the reader, and how many days she takes over it. */
function openness(npc: Character, info: CharInfo, date: number): readonly [number, number, number] | undefined {
  if (info.flags.isLover) return [0.95, 1, 3]
  const feels = dispositionOf(affectionFor(info, date, npc))
  if (feels === 'devoted' || feels === 'trusted') return [0.85, 2, 7]
  return feels === 'friendly' ? [0.5, 3, 7] : undefined
}

/** Whether any message that says it is still in her thread. */
export function stillSaid(charId: string, ids: readonly string[]): boolean {
  return !ids.length || !!conversation(charId)?.messages.some(message => ids.includes(message.id))
}

/** Whether she has told him in a reply he cannot read yet. */
function awaitsReading(charId: string, state: State): boolean {
  const held = Object.hasOwn(state.held, charId) ? state.held[charId] : undefined
  return held?.effects.told === true && stillSaid(charId, held.ids)
}

/** Whether she knows, means to tell the reader and has taken her time over it. */
export function readyToTell(npc: Character, info: CharInfo | undefined, date: number, state: State = relationships.read()): boolean {
  const at = expecting(npc.charId, date, state)
  const open = info && openness(npc, info, date)
  if (at?.stage !== 'knows' || awaitsReading(npc.charId, state)) return false
  // She has moved away over it, and no longer keeps that to herself.
  if (Object.hasOwn(state.away, npc.charId) && state.away[npc.charId].moved) return true
  if (!open) return false
  const own = state.pregnancies[npc.charId]
  const mark = own.mark ?? String(own.since)
  return roll('tell', npc.charId, mark) < open[0]
    && at.along >= at.since + span(open[1], open[2], roll('wait', npc.charId, mark))
}

/**
 * Her cycle as it shows from outside. Anybody runs a few days late now and then, so a pregnancy she has not told of is at first only one more late period.
 */
export function shownCycle(npc: Character, info: CharInfo | undefined, date: number, state: State = relationships.read()): OwnCycle | undefined {
  const cycle = npcCycle(npc, info, date)
  const run = gameFacts().playthroughId
  if (!cycle || !run) return cycle
  const delay = (start: number) => npcDelayOf(run, npc.charId, state.term, start)
  const at = expecting(npc.charId, date, state)
  if (!at && carriesAnothers(npc.charId, state)) {
    const { on } = state.couples[npc.charId]
    const start = indexOf(on, info?.moodCycleOffset ?? 0)
    return cycleSeen(start + date - on + 1, on < 0 ? 0 : delay(on - start))
  }
  if (!at) return cycleSeen(cycle.day, delay(date - cycle.day + 1))
  const { since } = state.pregnancies[npc.charId]
  const day = cycleLength + at.late + 1
  return cycleSeen(day, since < 0 ? 0 : delay(since - (day - at.along - 1)))
}

/** What a scene or a text of hers is told: only what she knows herself, and who else does. */
export function expectingLines(npc: Character, info: CharInfo | undefined, date: number, text: string, where: 'scene' | 'group' | 'dm', cast: readonly string[] = []): string[] {
  // Another's child has lines of its own.
  if (!info?.flags.hadSex || !npcCycle(npc, info, date) || knowsOfTheirs(npc.charId, date)) return []
  const name = npc.firstName
  const at = expecting(npc.charId, date)
  const over = !at || at.stage === 'unaware' ? endingLine(npc, date, text, where) : undefined
  if (over) return [over]
  // Nobody in a group is told what she keeps to herself, unless somebody brings it up.
  if (where === 'group' && at?.stage !== 'told' && !topic.test(text)) return []
  if (!at || at.stage === 'unaware') {
    const late = shownCycle(npc, info, date)?.late ?? 0
    if (!topic.test(text) && !(late > 0 && cycleTopic.test(text))) return []
    return [late > 0
      ? `${name}'s period is ${days(late)} late. She puts it down to stress and has not had it checked. Do not decide whether she is pregnant.`
      : `As far as ${name} knows, she is not pregnant. Never make her pregnant, late or unsure of it.`]
  }
  if (at.stage === 'worried') {
    return [`${name}'s period is ${days(at.late)} late. She quietly worries that she might be pregnant and has not had it checked. `
      + (where === 'group' ? 'She says nothing of it here. ' : 'She does not bring it up, but may admit it if the reader asks what is wrong. ')
      + 'Do not decide whether she is pregnant.']
  }
  const fact = `${name} is pregnant, in week ${at.week}, and the reader is the father.`
  const unless = `unless ${where === 'dm' ? 'RECENT MESSAGES' : 'SCENE SO FAR'} already ${where === 'dm' ? 'show' : 'shows'} her telling the reader`
  const here = where === 'group' ? sharedWith(npc.charId, cast) : ''
  const confidants = sharedWith(npc.charId)
  const around = isOut(npc.charId) ? ' Word of it has got around campus.' : ''
  if (at.stage === 'told') {
    return [`${fact} The reader knows. ${where === 'group' ? `${here ? `So does ${here}. Nobody else here does` : 'Nobody else here does'}, and neither of them mentions it aloud.` : confidants ? `Besides the reader she has told only ${confidants}.` : 'She has told nobody else.'}${around} `
      + decisionLine(npc, at.along, where) + (where === 'group' || relationships.read().decisions[npc.charId]?.what === 'end' ? '' : sexLine(npc.charId))]
  }
  if (where !== 'group' && readyToTell(npc, info, date)) {
    return [`${fact} Student Health confirmed it. ${written(npc.charId) ? 'The reader has a letter from the Dean that names them as the father of her child, though she has not said a word of it yet' : `The reader does not know yet, ${unless}`}. She has made up her mind to tell the reader, and does it once, ${where === 'dm' ? 'in this chat' : 'in this scene'}, in her own way, when there is a moment for it. Never as a goodbye or once the scene is closing: then it waits for another time.${decided(npc.charId)}`]
  }
  if (where === 'group') {
    return [`${name} is pregnant and keeps it to herself. The reader does not know, and ${here ? `${here} knows, but nobody else here` : 'neither does anybody else here'}. If the talk turns to it she deflects, and nothing here shows or hints at it.`]
  }
  return [`${fact} Student Health confirmed it. ${written(npc.charId) ? '' : `The reader does not know, ${unless}. `}She keeps it to herself. ${written(npc.charId) ? 'The reader has a letter from the Dean, though, that names them as the father of her child. If they bring it up she cannot deny it, and says in her own way why she never told them.' : 'If the reader asks her directly, she admits it, dodges or denies it, whichever fits her.'}${decided(npc.charId)}`]
}

/** Whether the reader has read of it in a letter before she said a word. */
const written = (charId: string) => !!relationships.read().cases[charId]?.letters.some(({ reader, read }) => reader && read)

// Settled alone, it is part of what she has to tell.
function decided(charId: string): string {
  const { decisions } = relationships.read()
  return Object.hasOwn(decisions, charId) ? ` She has already decided to ${settledOn[decisions[charId].what]}.` : ''
}

const days = (count: number) => `${count} ${count === 1 ? 'day' : 'days'}`

const rules = {
  [toldField]: (name: string, source: string) =>
    `For ${toldField}, return true only if, in ${source}, ${name} has told the reader that she is pregnant. Hints, worry, a late period and the reader's own guess do not count. Otherwise return false.`,
  [checkField]: (name: string, source: string) =>
    `For ${checkField}, return true only if, in ${source}, ${name} agrees to get checked for a pregnancy or to take a pregnancy test. Any other test, exam or appointment does not count. Otherwise return false.`
}

/** Asks whether she told the reader, or agreed to get checked, on a reply where that could happen. */
export function askExpecting(request: StructuredRequest, npc: Character, info: CharInfo | undefined, date: number, text: string, dm?: { slot: number }): StructuredRequest {
  const at = info?.flags.hadSex ? expecting(npc.charId, date) : undefined
  const name = !at ? undefined
    : at.stage === 'knows' ? toldField
    : at.stage === 'told' ? (dm && relationships.read().fresh[npc.charId]?.slot === dm.slot && !relationships.read().fresh[npc.charId].kind ? toldField : undefined)
    : checkTopic.test(text) ? checkField : undefined
  const { properties, required } = request.schema.schema
  if (!name || !properties || typeof properties !== 'object' || name in properties || !Array.isArray(required)) return request
  return {
    ...request,
    user: `${request.user}\n${rules[name](npc.firstName, dm ? 'RECENT MESSAGES or her new reply' : 'SCENE SO FAR')}`,
    schema: { ...request.schema, schema: {
      ...request.schema.schema, properties: { ...properties, [name]: { type: 'boolean' } }, required: [...required, name]
    } }
  }
}

/** What a reply says of her pregnancy. `told: false` is a reply that does not tell him. */
export function expectingSaid(npc: Character, response: object, date: number): { told?: boolean; check?: number } {
  const at = expecting(npc.charId, date)
  if (!at) return {}
  const told = toldField in response && typeof response[toldField] === 'boolean' ? response[toldField] : undefined
  if (at.stage === 'knows' || at.stage === 'told') return told === undefined ? {} : { told }
  return checkField in response && response[checkField] === true ? { check: at.along } : {}
}

/** Files that she told him, on what date, or that she is getting checked. */
export function applyExpecting(charId: string, { told, check }: Pick<Effects, 'told' | 'check'>, date: string, today: number) {
  const state = relationships.read()
  if (!Object.hasOwn(state.pregnancies, charId)) return
  if (told && !Object.hasOwn(state.told, charId)) {
    const { [charId]: _over, ...endings } = state.endings
    relationships.set({ ...state, endings, told: { ...state.told, [charId]: date }, toldAt: { ...state.toldAt, [charId]: daysAlong(state, charId, today)! } })
  } else if (check !== undefined && !Object.hasOwn(state.checkups, charId)) {
    relationships.set({ ...state, checkups: { ...state.checkups, [charId]: check } })
  }
}

// A text of hers that left it unsaid is let stand for two days.
const quietSlots = 4
let texting: { charId: string; kind: 'told' | 'news' | 'heard' | 'blames' | 'last' | 'pills' | 'couple' | 'kin'; carrier?: string; topic?: KinTopic } | undefined
/** Who asks to meet in the opening being written: for Saturday. */
let asking: readonly string[] = []
/** Who texts about a check-up in it. */
let about: readonly { charId: string; about: string }[] = []
/** Who says in it whether it is a boy or a girl. */
let sexes: readonly string[] = []
/** And who about a baby. */
let births: ReturnType<typeof birthTexts> = []
/** Who may ask to meet in the opening being written. */
export const asksNow = () => texting?.topic === 'dinner' ? [...asking, texting.charId] : asking
/** Who has something to say in it that waits for no class or shift to be over. */
const pressing = new Set<string>()
/** The class or shift she has in a half-day, as a sentence about her names it. */
export function busyWith(charId: string, date: number, time: number): string | undefined {
  const held = charCommitment(charId, date, time as 0 | 1)
  return held ? held.kind === 'class' ? `her ${held.name} class` : `her shift at ${held.employer}` : undefined
}
/** Whoever texts first through a class or a shift can be answered there too, for as long as that half-day lasts. */
export const textWhileBusy: ModHooks['textWhileBusy'] = ({ charId }) => {
  const now = clock()
  return pressing.has(charId) || (!!now && !!conversation(charId)?.messages.some(message => message.reachOut && message.sender === 'contact' && message.date === now.date && message.time === now.time))
}

/** Whoever is picked next starts afresh. */
export const forgetTexting = () => { pressing.clear(); texting = undefined; asking = []; about = []; births = []; sexes = [] }

// Every girl texting first answers the same fields, so hers carries her own name.
const ownField = (charId: string, field = toldField) => `${field}_${charId.replace(/\W/g, '')}`
const newsRule = (npc: Character) =>
  `For ${ownField(npc.charId, newsField)}, return true only if, in her texts, ${npc.firstName} has told the reader what she decided about the pregnancy. Otherwise return false.`

const heardField = 'privateAffairsHeardOf'
const blamesField = 'privateAffairsBlames'
const lastField = 'privateAffairsLastWord'
const pillsField = 'privateAffairsPillNews'
const coupleField = 'privateAffairsCoupleNews'
const sexField = 'privateAffairsSaidWhich'
const fieldOf = (kind: NonNullable<typeof texting>['kind']) => kind === 'couple' ? coupleField : kind === 'pills' ? pillsField : kind === 'last' ? lastField : kind === 'told' ? toldField : kind === 'news' ? newsField : kind === 'blames' ? blamesField : heardField
/** Which pregnancy a text was about rides in the field's name, as she may have another to bring up by the time it lands. */
const heardOver = (charId: string, carrier: string) => `${ownField(charId, heardField)}_about_${carrier.replace(/\W/g, '')}`

/** Whoever has a check-up to speak of and everybody who asks about Saturday text at once; without either, one at most has something to say. */
const pickTexts = (ctx: Parameters<NonNullable<ModHooks['reachOut']>>[0]): readonly { charId: string; about: string }[] => {
  const { date, time, ledger } = ctx
  pressing.clear()
  const canText = (charId: string) => {
    pressing.add(charId)
    if (ctx.canText(charId)) return true
    pressing.delete(charId)
    return false
  }
  births = birthTexts(date, time, ledger).filter(({ charId }) => canText(charId))
  const learned = untold(date, time, ledger).filter(canText)
  const checks = checkUpTexts(date, time, ledger).map(one => learned.includes(one.charId) ? { ...one, about: `${one.about}. ${sexAdded(one.charId)}` } : one)
  about = [...births, ...checks, ...learned.map(charId => ({ charId, about: sexText(charId) })), ...greetings(date, relationships.read())].filter(({ charId }, i, all) => canText(charId) && all.findIndex(one => one.charId === charId) === i).slice(0, Math.max(3, births.length))
  sexes = learned.filter(charId => about.some(one => one.charId === charId && !births.some(birth => birth.charId === charId)))
  const first = saysFirst(ctx, canText)
  // Anything else can wait for another evening, a check-up cannot.
  const one = about.length ? undefined : first
  if (about.length) texting = undefined
  const out = asksOut(date, time, ledger).filter(charId => canText(charId) && !readyToTell(character(charId)!, characterInfo(charId), date, relationships.read()))
  // What one of them has to say of the pregnancy itself comes before any plans.
  const news = one && texting?.charId === one.charId && (texting.kind === 'news' || texting.kind === 'told') && Object.hasOwn(relationships.read().away, one.charId) ? one : undefined
  const asks = out.filter(charId => charId !== news?.charId).map(charId => ({ charId, about: asksFor(charId, date) }))
  asking = asks.map(({ charId }) => charId)
  if (!asks.length) return about.length ? about : [one ?? theirNews(ctx) ?? pillNews(ctx) ?? []].flat()
  if (!news) texting = undefined
  return [...(news ? [news] : []), ...about, ...asks]
}
export const reachOut: ModHooks['reachOut'] = ctx => {
  const picked = pickTexts(ctx)
  // Of everybody asked after, only those who do write keep their thread open.
  for (const charId of pressing) if (!picked.some(one => one.charId === charId)) pressing.delete(charId)
  return picked.map(({ charId, about }) => {
    const busy = busyWith(charId, ctx.date, ctx.time)
    return { charId, about: busy ? `${about}. She is at ${busy} right now and writes all the same, in a few words` : about }
  })
}

/** Then one of two others who are expecting, with what they want the reader to know. */
function theirNews({ date, time, canText }: Parameters<NonNullable<ModHooks['reachOut']>>[0]): { charId: string; about: string } | undefined {
  const found = coupleText(date, time, canText)
  if (found) texting = { charId: found.charId, kind: 'couple' }
  return found
}

/** On an evening nobody has anything weightier, whoever has started or stopped the pill with her new cycle says so. */
function pillNews({ date, time, canText }: Parameters<NonNullable<ModHooks['reachOut']>>[0]): { charId: string; about: string } | undefined {
  if (time !== 1) return undefined
  for (const charId of rosterIds()) {
    const npc = character(charId)
    const change = npc && cycleTurn(npc, characterInfo(charId), date)
    if (!change || !canText(charId)) continue
    texting = { charId, kind: 'pills' }
    return { charId, about: cycleNews(change) }
  }
  return undefined
}

/** Whoever is ready to tell the reader and has not found the moment texts first. */
function saysFirst({ date, time, ledger, canText }: Parameters<NonNullable<ModHooks['reachOut']>>[0], presses: (charId: string) => boolean): { charId: string; about: string } | undefined {
  texting = undefined
  // The scene just finished may have told him, and has not settled yet.
  if (ledger && [toldField, newsField].some(field => (ledger as unknown as Record<string, unknown>)[field] === true)) return undefined
  const state = relationships.read()
  for (const charId of rosterIds({ alumni: true })) {
    const npc = character(charId)
    const news = hasNews(charId, state)
    if (!npc || partingWith(charId) || !(news || readyToTell(npc, characterInfo(charId), date, state))) continue
    if ((Object.hasOwn(state.texted, charId) && slotOf(date, time) - state.texted[charId] < quietSlots) || !presses(charId)) continue
    texting = { charId, kind: news ? 'news' : 'told' }
    return { charId, about: news ? newsOf(charId, state) : `telling the reader that she found out she is pregnant, in week ${expecting(charId, date, state)!.week}, and that the reader is the father${state.away[charId]?.moved ? `. Over the break she ${state.away[charId].moved === 'graduated' ? 'moved' : 'gave up campus because of it and moved'} to a small town up the tram line` : ''}` }
  }
  for (const charId of Object.keys(state.away)) {
    const about = awayNews(charId, date, state)
    if (!about || !canText(charId) || (Object.hasOwn(state.texted, charId) && slotOf(date, time) - state.texted[charId] < 2)) continue
    if (state.away[charId].word !== undefined) texting = { charId, kind: 'last' }
    return { charId, about }
  }
  for (const charId of new Set([...Object.keys(state.away), ...Object.keys(state.pregnancies), ...Object.keys(state.babies)])) {
    const news = kinNews(charId, date, state)
    if (!news || !canText(charId) || scene()?.cast?.includes(charId) || (Object.hasOwn(state.texted, charId) && slotOf(date, time) - state.texted[charId] < 2)) continue
    texting = { charId, kind: 'kin', topic: news.topic }
    return { charId, about: news.about }
  }
  for (const charId of rosterIds()) {
    const about = confrontsOver(charId, state)
    // Seen this very slot, she had her chance to say it to the reader's face.
    if (!about || !canText(charId) || scene()?.cast?.includes(charId) || (Object.hasOwn(state.texted, charId) && slotOf(date, time) - state.texted[charId] < quietSlots)) continue
    texting = { charId, kind: 'blames' }
    return { charId, about }
  }
  // Then whoever took hearing it from somebody else hard, unless it has just been talked of.
  if (talkedOver(ledger)) return undefined
  for (const charId of rosterIds()) {
    const heard = confronts(charId, state)
    if (!heard || !canText(charId) || (Object.hasOwn(state.texted, charId) && slotOf(date, time) - state.texted[charId] < quietSlots)) continue
    texting = { charId, kind: 'heard', carrier: heard.carrier }
    return { charId, about: heard.about }
  }
  return undefined
}

export const afterReachOut: ModHooks['afterReachOut'] = ({ charId, reply }) => {
  const now = clock()
  if (!now) return
  saidBirth(charId, reply)
  saidSex(charId, reply[ownField(charId, sexField)], reply.texts)
  const wait = () => {
    const state = relationships.read()
    relationships.set({ ...state, texted: { ...state.texted, [charId]: slotOf(now.date, now.time) } })
  }
  if (kinSaid(charId, reply, now.date)) return wait()
  const over = Object.keys(relationships.read().rumors).find(carrier => heardOver(charId, carrier) in reply)
  if (over) {
    if (reply[heardOver(charId, over)] === true) markSeen(charId, over)
    return wait()
  }
  const news = reply[ownField(charId, newsField)]
  if (typeof news === 'boolean' && hasNews(charId)) {
    if (news) applyDecisions(charId, { news: true }, '', now.date)
    return wait()
  }
  const blames = reply[ownField(charId, blamesField)]
  if (typeof blames === 'boolean') {
    if (blames) confronted(charId)
    return wait()
  }
  const npc = character(charId)
  if (npc && typeof reply[ownField(charId, pillsField)] === 'boolean') {
    if (reply[ownField(charId, pillsField)] === true) tellCycle(npc, characterInfo(charId), now.date)
    return
  }
  if (typeof reply[ownField(charId, coupleField)] === 'boolean') {
    if (reply[ownField(charId, coupleField)] === true) toldByText(charId, now.date)
    return wait()
  }
  if (typeof reply[ownField(charId, lastField)] === 'boolean') {
    if (reply[ownField(charId, lastField)] === true) {
      finishWith(charId)
      goesOnWithout(charId, reply, now.date)
    }
    return wait()
  }
  if (askedOut(charId, now.date, now.time)) return wait()
  if (awayNews(charId, now.date, relationships.read())) {
    greeted(charId, now.date)
    wait()
  }
  if (expecting(charId, now.date)?.stage !== 'knows') return
  // The opening may come off a save, so its own words say whether she was asked to tell him.
  const said = reply[ownField(charId)]
  if (typeof said !== 'boolean') return
  if (said) applyExpecting(charId, { told: true }, formatNumericGameDate(now.date, now.season), now.date)
  wait()
}

const textingField = () => texting && (texting.topic ? kinFieldOf(texting.charId, texting.topic) : texting.carrier ? heardOver(texting.charId, texting.carrier) : ownField(texting.charId, fieldOf(texting.kind)))

/** Whether whoever texts says what becomes of her without the reader. */
const ownsLife = () => texting?.topic === 'leaves' || (texting?.kind === 'last' && isOpen(texting.charId))
const ownLife = (): Record<string, object> => texting && ownsLife() ? lifeSchema(texting.charId, clock()?.date ?? 0) : {}

export const reachOutPrompt: NonNullable<NonNullable<ModHooks['prompts']>['slot-reach-outs']> = {
  lines({ character: npc, info, date }) {
    const birth = births.find(({ charId }) => charId === npc.charId)
    if (birth) return birthRules(birth)
    if (npc.charId === texting?.charId && (texting.kind === 'kin' || texting.kind === 'last')) return [`  For ${textingField()}, return true only if ${npc.firstName} has brought that up in these texts. Otherwise return false. No photo comes with them${texting.topic === 'dinner' ? '' : ', and she names no day for a visit'}.`,
      ...(ownsLife() ? [lifeRule(npc.charId, date)] : [])]
    // Where she lives now, and why, is what she is writing about.
    if (npc.charId !== texting?.charId && relationships.read().away[npc.charId]?.moved && about.some(({ charId }) => charId === npc.charId)) return [`  ${npc.firstName} names no day for a visit in these texts.`]
    if (npc.charId !== texting?.charId && Object.hasOwn(relationships.read().away, npc.charId)) return [...awayNote(npc, date),
      ...(asking.includes(npc.charId) ? [`  Unlike anybody else texting, ${npc.firstName} does ask the reader to meet, for tomorrow, and her last text leaves the choice of morning or evening to them. She sends it as three separate texts in "texts", not one or two: one short sentence in each, never two sentences in one. Nothing is settled yet.`]
        : [`  ${npc.firstName} says nothing of when the reader is coming to see her next.`])]
    if (npc.charId === texting?.charId && (texting.kind === 'pills' || texting.kind === 'couple')) return [`  For ${textingField()}, return true only if, in her texts, ${npc.firstName} has told the reader that. Otherwise return false.`]
    if (npc.charId === texting?.charId) return texting.kind === 'blames' ? [`  For ${textingField()}, return true only if ${npc.firstName} has brought that up in these texts. Otherwise return false.`] : texting.kind === 'heard' ? [`  For ${textingField()}, return true only if, in these texts, ${npc.firstName} has let the reader know what ${npc.firstName} heard. Otherwise return false.`] : texting.kind === 'news' ? [`  ${newsRule(npc)}`] : [`  ${rules[toldField](npc.firstName, 'her texts').replace(toldField, ownField(npc.charId))}`, `  Only ${npc.firstName}'s own texts say this. Nothing else in this reply mentions or hints at it.`]
    if (about.some(({ charId }) => charId === npc.charId)) return [`  The reader knows ${npc.firstName} is pregnant and has the check-ups on their calendar. Their time is not hers to move, and she makes no other plan in these texts.`]
    // Anybody else texting is told where she stands, so she neither gives it away nor denies it.
    const stage = expecting(npc.charId, date)?.stage
    if (stage === 'knows') return [`  ${npc.firstName} has something private on her mind that she is not ready to put in a text. If the reader asked about it, she says they should talk later.`]
    if (stage === 'told' || hasNews(npc.charId)) return [`  The reader knows ${npc.firstName} is pregnant. These texts settle nothing about it: if it comes up, she says they should talk later.`]
    const low = quietLine(npc, date)
    return stage && !(low && stage === 'unaware') ? expectingLines(npc, info, date, '', 'dm').map(line => `  ${line}`) : low ? [`  ${low}`] : []
  },
  fields: () => ({ ...(births.some(({ names }) => names) ? birthFields : {}),
    ...Object.fromEntries(sexes.map(charId => [ownField(charId, sexField), { type: 'boolean', description: `true only in ${character(charId)?.firstName}'s own entry, where her texts tell the reader whether the baby is a boy or a girl.` }])),
    ...(texting ? { [textingField()!]: { type: 'boolean', description: 'false for anybody whose entry has no rule for it.' } } : {}), ...ownLife() }),
  required: () => [...(births.some(({ names }) => names) ? Object.keys(birthFields) : []), ...sexes.map(charId => ownField(charId, sexField)), ...(texting ? [textingField()!] : []), ...Object.keys(ownLife())]
}

/** Her period days pass without one while she is pregnant, or while it keeps her waiting. */
export const noPeriod: ModHooks['noPeriod'] = ({ charId, date }) => {
  if (Object.hasOwn(relationships.read().pregnancies, charId) || carriesAnothers(charId)) return true
  const npc = character(charId)
  // A game from before the hook passed the day asks about today.
  const day = date ?? clock()?.date
  return !!npc && day !== undefined && shownCycle(npc, characterInfo(charId), day)?.late !== undefined
}

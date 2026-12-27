import { character, characterInfo, clock, conversation, formatNumericGameDate, gameFacts, rosterIds, type ModHooks } from '@vx/modkit/renderer'
import { affectionFor, dispositionOf, seededRand, type Character, type CharInfo, type StructuredRequest } from '@vx/modkit/shared'
import { daysAlong, slotOf } from './conception'
import { cycleAt, cycleLength, cycleTopic, indexOf, npcCycle, type OwnCycle } from './cycle'
import { id } from './mod'
import { relationships, type State } from './preferences'

type Season = Parameters<typeof formatNumericGameDate>[1]

export const toldField = 'privateAffairsToldPregnant'
export const checkField = 'privateAffairsGetsChecked'

const topic = /\b(?:pregnan\w*|knock(?:s|ed|ing)?\s+\w*\s*up|late period|missed (?:her|my|your|a) period|period(?:['’]s| is) late|having (?:a|my|your|his|our) baby|abortion)\b/i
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

/** Whether she knows, means to tell the reader and has taken her time over it. */
export function readyToTell(npc: Character, info: CharInfo | undefined, date: number, state: State = relationships.read()): boolean {
  const at = expecting(npc.charId, date, state)
  const open = info && openness(npc, info, date)
  if (at?.stage !== 'knows' || !open || Object.hasOwn(state.hushed, npc.charId)) return false
  const own = state.pregnancies[npc.charId]
  const mark = own.mark ?? String(own.since)
  return roll('tell', npc.charId, mark) < open[0]
    && at.along >= at.since + span(open[1], open[2], roll('wait', npc.charId, mark))
}

/** Her cycle as it shows from outside: a pregnancy she has not told of is only a period that stays away. */
export function shownCycle(npc: Character, info: CharInfo | undefined, date: number, state: State = relationships.read()): OwnCycle | undefined {
  const cycle = npcCycle(npc, info, date)
  const at = cycle && expecting(npc.charId, date, state)
  if (!at) return cycle
  if (at.late < 0) return cycleAt(cycleLength + at.late, 0)
  return { ...cycleAt(cycleLength - 1, 0), day: cycleLength + at.late + 1, late: at.late }
}

/** What a scene or a text of hers is told: only what she knows herself, and who else does. */
export function expectingLines(npc: Character, info: CharInfo | undefined, date: number, text: string, where: 'scene' | 'group' | 'dm'): string[] {
  if (!info?.flags.hadSex || !npcCycle(npc, info, date)) return []
  const name = npc.firstName
  const at = expecting(npc.charId, date)
  if (!at || at.stage === 'unaware') {
    if (!topic.test(text) && !(at && at.late > 0 && cycleTopic.test(text))) return []
    return [at && at.late > 0
      ? `${name}'s period is ${days(at.late)} late. She puts it down to stress and has not had it checked. Do not decide whether she is pregnant.`
      : `As far as ${name} knows, she is not pregnant. Never make her pregnant, late or unsure of it.`]
  }
  if (at.stage === 'worried') {
    return [`${name}'s period is ${days(at.late)} late. She quietly worries that she might be pregnant and has not had it checked. `
      + (where === 'group' ? 'She says nothing of it here. ' : 'She does not bring it up, but may admit it if the reader asks what is wrong. ')
      + 'Do not decide whether she is pregnant.']
  }
  const fact = `${name} is pregnant, in week ${at.week}, and the reader is the father.`
  const unless = `unless ${where === 'dm' ? 'RECENT MESSAGES' : 'SCENE SO FAR'} already ${where === 'dm' ? 'show' : 'shows'} her telling the reader`
  if (at.stage === 'told') {
    return [`${fact} The reader knows. ${where === 'group' ? 'Nobody else here does, and neither of them mentions it aloud.' : 'She has told nobody else.'} `
      + 'She has not decided what to do. Do not decide it for her, and do not bring in a birth, an end to the pregnancy or the university finding out.']
  }
  if (where !== 'group' && readyToTell(npc, info, date)) {
    return [`${fact} Student Health confirmed it. The reader does not know yet, ${unless}. She has made up her mind to tell the reader, and does it once, ${where === 'dm' ? 'in this chat' : 'in this scene'}, in her own way, when there is a moment for it. Never as a goodbye or once the scene is closing: then it waits for another time.`]
  }
  return [`${fact} Student Health confirmed it. The reader does not know, ${unless}. She keeps it to herself. ${where === 'group'
    ? 'Nobody else here knows either.' : 'If the reader asks her directly, she admits it, dodges or denies it, whichever fits her.'}`]
}

const days = (count: number) => `${count} ${count === 1 ? 'day' : 'days'}`

const rules = {
  [toldField]: (name: string, source: string) =>
    `For ${toldField}, return true only if, in ${source}, ${name} has told the reader that she is pregnant. Hints, worry, a late period and the reader's own guess do not count. Otherwise return false.`,
  [checkField]: (name: string, source: string) =>
    `For ${checkField}, return true only if, in ${source}, ${name} agrees to get checked or take a test. Otherwise return false.`
}

/** Asks whether she told the reader, or agreed to get checked, on a reply where that could happen. */
export function askExpecting(request: StructuredRequest, npc: Character, info: CharInfo | undefined, date: number, text: string, dm?: { slot: number }): StructuredRequest {
  const at = info?.flags.hadSex ? expecting(npc.charId, date) : undefined
  const name = !at ? undefined
    : at.stage === 'knows' ? (!dm || topic.test(text) || readyToTell(npc, info, date) ? toldField : undefined)
    : at.stage === 'told' ? (dm && relationships.read().fresh[npc.charId] === dm.slot ? toldField : undefined)
    : at.late > 0 && checkTopic.test(text) ? checkField : undefined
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

/** Keeps what the reply said of her: that the reader knows now, or that she is getting checked. */
export function recordExpecting(npc: Character, response: object, now: { date: number; time: number; season: Season }, dm = false) {
  const state = relationships.read()
  const { charId } = npc
  const at = expecting(charId, now.date, state)
  const stage = at?.stage
  const said = toldField in response ? response[toldField] : undefined
  const slot = slotOf(now.date, now.time)
  const date = formatNumericGameDate(now.date, now.season)
  if (stage === 'knows' && said === true) {
    const held = dm ? conversation(charId)?.heldReply : undefined
    relationships.set(held?.messageIds.length
      ? { ...state, hushed: { ...state.hushed, [charId]: { shows: slotOf(held.until.date, held.until.time), date } } }
      : { ...state, told: { ...state.told, [charId]: date }, ...(dm ? { fresh: { ...state.fresh, [charId]: slot } } : {}) })
  } else if (dm && stage === 'told' && said === false && state.fresh[charId] === slot) {
    // The reply that told him was written again without it.
    const { [charId]: _told, ...told } = state.told
    const { [charId]: _fresh, ...fresh } = state.fresh
    relationships.set({ ...state, told, fresh })
  } else if ((stage === 'unaware' || stage === 'worried') && checkField in response && response[checkField] === true
    && !Object.hasOwn(state.checkups, npc.charId)) {
    relationships.set({ ...state, checkups: { ...state.checkups, [npc.charId]: at!.along } })
  }
}

/** Lets what a held reply said count once the reply is there to read. */
export function settleHushed(slot: number) {
  const state = relationships.read()
  const due = Object.entries(state.hushed).filter(([, { shows }]) => shows <= slot + 1)
  if (!due.length) return
  relationships.set({ ...state,
    told: { ...state.told, ...Object.fromEntries(due.map(([key, { date }]) => [key, date])) },
    hushed: Object.fromEntries(Object.entries(state.hushed).filter(([key]) => !due.some(([one]) => one === key))) })
}

// A text of hers that left it unsaid is let stand for two days.
const quietSlots = 4
let texting: string | undefined

/** Whoever is ready to tell the reader and has not found the moment texts first. */
export const reachOut: ModHooks['reachOut'] = ({ date, time, ledger, canText }) => {
  texting = undefined
  // The scene just finished may have told him, and has not settled yet.
  if (ledger && toldField in ledger && ledger[toldField] === true) return undefined
  const state = relationships.read()
  for (const charId of rosterIds()) {
    const npc = character(charId)
    if (!npc || !readyToTell(npc, characterInfo(charId), date, state) || !canText(charId)) continue
    if (Object.hasOwn(state.texted, charId) && slotOf(date, time) - state.texted[charId] < quietSlots) continue
    texting = charId
    return { charId, about: `telling the reader that she found out she is pregnant, in week ${expecting(charId, date, state)!.week}, and that the reader is the father` }
  }
  return undefined
}

export const afterReachOut: ModHooks['afterReachOut'] = ({ charId, character: npc, reply }) => {
  const now = clock()
  texting = undefined
  // The opening may come off a save, so its own words say whether she was asked to tell him.
  if (!now || !(toldField in reply) || expecting(charId, now.date)?.stage !== 'knows') return
  recordExpecting(npc, reply, now)
  const state = relationships.read()
  relationships.set({ ...state, texted: { ...state.texted, [charId]: slotOf(now.date, now.time) } })
}

export const reachOutPrompt: NonNullable<NonNullable<ModHooks['prompts']>['slot-reach-outs']> = {
  lines: ({ character: npc }) => npc.charId === texting ? [`  ${rules[toldField](npc.firstName, 'her texts')}`] : [],
  fields: () => texting ? { [toldField]: { type: 'boolean' } } : {},
  required: () => texting ? [toldField] : []
}

export const noPeriod: ModHooks['noPeriod'] = ({ charId }) => Object.hasOwn(relationships.read().pregnancies, charId)

import { keepSceneOpen } from './prompt'
import { addMemory, character, characterInfo, clock, formatNumericGameDate, freeForInvitation, gameFacts, openPanel, rosterIds, type ReaderAppointment, scene, startStagedScene, type ModBackground, type ModHooks, type RelaxRow, type SceneReplyLanded, type SlotReport, type SlotSettled } from '@vx/modkit/renderer'
import { affectionFor, dispositionOf, globalSlotOf, READER_SPEAKER, seededRand, type Character, type SceneLine } from '@vx/modkit/shared'
import { daysAlong, reader } from './conception'
import { pregnantTopic } from './decide'
import { tableVoices } from './family'
import { latest, longDate } from './letters'
import { knew, lastDays } from './away'
import { abandoned } from './fallout'
import { id } from './mod'
import { sexOf } from './sex'
import { asDean, inDoubt, withDecision } from './named'
import { relationships, type Fate, type State } from './preferences'
import { calledFor, calls, mayTest, putOff, sampleBy } from './proof'
import { sentAway } from './couples'
import { heardOf } from './rumors'
import { learnOfEach } from './saturdays'
import { atHearing, blames, denials, hersWays, marks, moods, questions, sides, stage, type Hearing, type Blame, type Denial, type Hers, type Mark, type Mood, type Question, type Side } from './stage'
import angry from './dean/angry.webp'
import face from './dean/face.webp'
import picture from './dean/office.webp'
import soft from './dean/soft.webp'
import stern from './dean/stern.webp'

/** The hearing in the Dean's office: who is called, who may come along, what is asked and what comes of it. */

export const hearingPanel = 'private-affairs-hearing'
export const office: ModBackground = { name: 'dean_office', kind: 'interior', pictures: { day: picture } }
export const looks: Record<Mood, string> = { stern, angry, soft }
const dean = 'The Dean'

/** Replies after which he has heard enough, whatever is still open. */
const longest = 8
/** How many bad answers a hearing takes, the first and any after it. */
const enough = 2
const enoughAgain = 1
/** How often somebody who goes without the reader is let stay. */
const staysAlone = 0.6
/** How many may be offered to come along. */
const offered = 3

const answerField = 'hearingAnswers'
const moodField = 'deanMood'
const lastField = 'hearingLastWord'
const hersField = 'hearingHers'
const blameField = 'hearingBlame'
const denialField = 'hearingDenial'
const sideField = 'hearingHerSide'

const has = (record: object, key: string) => Object.hasOwn(record, key)
const nameOf = (charId: string) => character(charId)?.firstName ?? 'somebody'

/** Whose hearing is on `date`: with the reader called to it as well, or without. */
export function heldOn(date: number, called: boolean, from: State = relationships.read()): string[] {
  const state = asDean(from)
  return Object.entries(state.cases).filter(([carrier, own]) => calledFor(own) === date && !own.closed && !own.verdict
    && has(state.pregnancies, carrier) && (!!own.test || state.decisions[carrier]?.what !== 'register')
    && (!!latest(carrier, date, state)?.reader && (carrier === reader || characterInfo(carrier)?.nameKnown === true)) === called).map(([carrier]) => carrier)
}

/** What the reader is called to this morning, while the morning is still theirs to spend. */
export function dueNow(state: State = relationships.read()): string[] {
  const now = clock()
  return now?.time === 0 ? heldOn(now.date, true, state) : []
}

/** What the reader's own calendar holds of it, once the letter that calls them has come. */
export function hearingBooked(date: number, time: number): ReaderAppointment | undefined {
  const now = clock()
  const state = relationships.read()
  if (!now || time !== 0 || date < now.date) return undefined
  const carriers = heldOn(date, true, state).filter(carrier => state.cases[carrier].letters.some(letter => letter.reader && letter.on <= now.date && calls(letter, state.cases[carrier])))
  return carriers.length ? { title: again(carriers, date, state) && !asked(carriers, state) ? 'Second hearing' : 'Hearing', text: 'The Dean expects you in his office at 10:00 a.m.', with: carriers.filter(carrier => carrier !== reader &&
    state.cases[carrier].letters.some(letter => letter.reader && letter.read && letter.on <= now.date && calls(letter, state.cases[carrier]))) } : undefined
}

/** The way to the hearing on the landing of its morning, which opens the window that asks who comes along. */
export function hearingRow({ date, time }: { date: number; time: number }): RelaxRow[] {
  const state = relationships.read()
  const carriers = time === 0 ? heldOn(date, true, state) : []
  return carriers.length ? [{ label: `Go to your ${again(carriers, date, state) && !asked(carriers, state) ? 'second hearing' : 'hearing'}`, due: 'HEARING', opens: true, onPick: () => { openPanel(hearingPanel) } }] : []
}

export type Companion = { npc: Character; note?: string; free: boolean }

/** What keeps somebody from coming, or what they leave for it. */
function standing(npc: Character, close: boolean, date: number): Pick<Companion, 'note' | 'free'> {
  if (freeForInvitation(npc.charId)) return { free: true }
  const info = characterInfo(npc.charId)
  const slot = (date % 7) * 2
  const { cold } = info ?? {}
  const caught = cold ? globalSlotOf(date, 0) - cold.since - cold.incubation : 0
  const inBed = !!cold && !cold.mild && caught >= 3 && caught <= 6
  const busy = inBed ? undefined : (info?.schedule as Record<number, unknown> | undefined)?.[slot] ? 'class'
    : (info?.job?.shifts as readonly number[] | undefined)?.includes(slot) && (info!.job!.startsOn ?? 0) <= date ? 'work' : undefined
  if (busy) return close ? { free: true, note: `Will skip ${busy} for you` } : { free: false, note: busy === 'class' ? 'In class' : 'At work' }
  return { free: false, note: inBed ? 'Sick in bed' : 'Has other plans' }
}

/** Who knows of it, likes the reader and has their number, those who can come first. */
export function companions(date: number, carriers: readonly string[], from: State = relationships.read()): Companion[] {
  const state = asDean(from)
  const liking = { devoted: 3, trusted: 2, friendly: 1 } as Record<string, number>
  return rosterIds().flatMap(charId => {
    const npc = character(charId)
    const info = characterInfo(charId)
    if (!npc || !info?.nameKnown || !info.flags.gaveContactInfo || info.flags.blocked || carriers.includes(charId)) return []
    if (!carriers.some(carrier => !!heardOf(charId, carrier, state) || (carrier === reader && has(state.confided, charId)))) return []
    const likes = info.flags.isLover ? 4 : liking[dispositionOf(affectionFor(info, date, npc))] ?? 0
    return likes ? [{ npc, likes, ...standing(npc, likes > 1, date) }] : []
  }).sort((a, b) => Number(b.free) - Number(a.free) || b.likes - a.likes).slice(0, offered)
    .map(({ npc, note, free }) => ({ npc, free, ...(note ? { note } : {}) }))
}

/** Walks in: whoever carries comes too, and `by` to speak for the reader. */
export async function attend(by?: string) {
  const carriers = dueNow()
  if (!carriers.length) return
  const called = carriers.filter(carrier => carrier !== reader).slice(0, by ? 2 : 3)
  const cast = [...called, ...(by ? [by] : [])]
  const names = cast.map(nameOf)
  await startStagedScene(id, cast, `I go to the Dean's office for the hearing${names.length ? ` with ${names.length > 1 ? `${names.slice(0, -1).join(', ')} and ${names.at(-1)}` : names[0]}` : ' alone'}.`,
    () => { stage.set({ item: null, hearing: { carriers, ...(by ? { with: by } : {}), notes: [] } }) }, () => dueNow().length > 0)
}

/** What each question stands at. The last word on it counts, so a lie taken back is no lie. */
export function answered({ notes }: Hearing): Partial<Record<Question, Mark>> {
  return Object.fromEntries(notes.flatMap(({ answers }) => answers.map(({ question, mark }) => [question, mark])))
}

/** Whether he has all he is going to get, and only the decision is left. */
export function ready(hearing: Hearing): boolean {
  const said = answered(hearing)
  return putsOff(hearing) || questions.every(q => said[q]) && denialIn(hearing) !== 'denied' && denialIn(hearing) !== 'unsure' || hearing.notes.some(({ last }) => last) || hearing.notes.filter(({ turn }) => turn).length >= longest
}

/** Where the reader's denial stands, by the last word on it. */
const denialIn = ({ notes }: Hearing) => notes.findLast(note => note.denial)?.denial
/** Whether nothing is decided today, as both have agreed to a DNA test. */
export const putsOff = (hearing: Hearing): boolean => denialIn(hearing) === 'agreed'
/** The one pregnancy of a hearing whose father nobody can know yet, and the other it could be. */
const openFather = (carriers: readonly string[]) => carriers.length === 1 ? inDoubt(carriers[0])?.with : undefined
/** The day both gave samples for a test of their own before the hearing. */
const sampled = (carriers: readonly string[]) => carriers.length === 1 ? inDoubt(carriers[0])?.doubt.test : undefined
/** Whether the reader has flatly denied it, where they cannot know. */
const denies = ({ notes }: Hearing) => notes.some(({ denial }) => denial === 'denied')
/** Standing by a denial counts as a lie, and turning the test down on top of it as another. */
const denying: Partial<Record<Denial, number>> = { denied: 1, refused: 2 }
/** Whether these are called in for the second time, over what the reader said the first. */
const again = (carriers: readonly string[], date: number, state: State) => carriers.some(carrier => {
  const test = state.cases[carrier]?.test
  return !!test && test.on < date
})

/** Whether the reader was only ever asked for a sample, and is called in for the first time over having given none. */
const asked = (carriers: readonly string[], state: State) => carriers.some(carrier => !!state.cases[carrier]?.test?.asked)

/** Whether what was said gets the reader expelled. */
export function expels(hearing: Hearing, state: State = relationships.read()): boolean {
  const turns = hearing.notes.filter(({ turn }) => turn)
  // A model that never says what it makes of the answers condemns nobody.
  if (turns.length && !turns.some(({ read }) => read)) return false
  if (putsOff(hearing)) return false
  const said = answered(hearing)
  const bad = questions.filter(q => (said[q] ?? 'dodged') !== 'honest').length + (openFather(hearing.carriers) ? denialIn(hearing) === 'refused' ? 1 : 0 : denying[denialIn(hearing)!] ?? 0) - (hearing.with ? 1 : 0)
  return bad >= (state.sat || abandoned(state).length ? enoughAgain : enough)
}

/** Who was called in along with the reader. */
const calledIn = (carriers: readonly string[]) => carriers.filter(carrier => carrier !== reader)

/** Whom the reader has put it on, by their last word on it. */
const blamed = (notes: Hearing['notes']) => notes.findLast(note => note.blame)?.blame

/**
 * Whether whoever was called in has to go, with the reader or without. That nobody registered stands
 * against her as it is: her giving him no straight answer, or the reader putting it all on her,
 * tips it, and the reader taking it on themselves speaks for her. The last word on each counts.
 */
export function herGoes(hearing: Hearing): boolean {
  const { carriers, notes } = hearing
  // Registered before a second one is called, or as it is put off, she has nothing left to answer for.
  if (!calledIn(carriers).length || putsOff(hearing) || carriers.some(carrier => relationships.read().cases[carrier]?.test)) return false
  const hers = notes.findLast(note => note.hers)?.hers
  const blame = blamed(notes)
  return Number(hers === 'evasive') + (blame === 'her' ? 1 : blame === 'self' ? -1 : 0) > 0
}

/** Of those called in, whoever has to leave while the reader stays. */
const onlyHers = (hearing: Hearing): string[] => !expels(hearing) && herGoes(hearing) ? calledIn(hearing.carriers) : []

const asks: Record<Question, string> = {
  knew: 'whether the reader knew of the pregnancy, and since when',
  why: 'why it was not registered, even after the letter',
  hush: 'whether anybody was asked to keep it quiet'
}
const asksAgain: Record<Question, string> = {
  knew: 'whether the reader now says plainly that they are the father',
  why: 'why the reader denied it in this office',
  hush: 'whether anybody was asked to back the denial or to keep quiet about it'
}

/** What is true, as far as the save knows it. */
function truths(carriers: readonly string[], date: number, state: State): string[] {
  const now = clock()!
  return carriers.flatMap(carrier => {
    const own = carrier === reader
    const along = daysAlong(state, carrier, date) ?? 0
    const day = own ? state.learned === undefined ? undefined : formatNumericGameDate(Math.max(0, date - (along - state.learned)), now.season) : state.told[carrier]
    const told = Object.keys(state.confided).map(nameOf)
    const notice = state.cases[carrier]?.letters.findLast(({ kind }) => kind === 'notice')
    const test = state.cases[carrier]?.test
    const other = own ? undefined : inDoubt(carrier, state)?.with ?? test?.other
    const either = other === undefined ? '' : `${nameOf(carrier)} was with both the reader and ${nameOf(other)}, whom she is dating, around the time it began, so the father could be either`
    const taken = own ? undefined : inDoubt(carrier, state)?.doubt.test
    const samples = taken === undefined ? '' : `. The two gave samples for a DNA test at Student Health by themselves on ${longDate(taken, now.season)}, and nobody has the result yet`
    if (test && test.on < date && test.asked) {
      return [`${nameOf(carrier)} told the Dean at a hearing on ${longDate(test.on, now.season)}, without the reader there, that the reader may be the father. It was registered then.`,
        `${either}, and nobody can know which without a test.`, 'The Dean asked the reader for a sample by letter, and the reader never gave one.']
    }
    if (test && test.on < date) {
      const her = nameOf(carrier)
      const result = state.cases[carrier].letters.find(({ kind }) => kind === 'result')
      return [
        `${her} told the reader of her pregnancy${day ? ` on ${day}` : ''}${inDoubt(carrier, state) ? `. ${either}, and nobody can know which without a test` : ', and the reader is the father'}. It was registered at the first hearing, on ${longDate(test.on, now.season)}.`,
        `At that hearing the reader told the Dean that they are not the father${other === undefined ? '' : `, which they could not have known${inDoubt(carrier, state) ? '' : `, as it could have been ${nameOf(other)}'s as well`}`}.${test.backed ? ` ${her} backed them in it.` : ''} Both agreed to a DNA test.`,
        test.given === undefined ? 'The reader never gave a sample for it.' : `It was done, and the result shows that the reader is the father.${result ? ` The Dean wrote to the reader of it on ${longDate(result.on, now.season)}.` : ''}`
      ]
    }
    return [
      own ? `The reader has known of their own pregnancy${day ? ` since ${day}` : ' for some time'}. The father is ${nameOf(state.pregnancies[reader].by)}.`
        : has(state.told, carrier) ? `${nameOf(carrier)} told the reader of her pregnancy${day ? ` on ${day}` : ''}${either ? `. ${either}, and nobody can know which without a test. For the reader, saying that they do not know is the honest answer${samples}` : ', and the reader is the father'}.`
        : `${nameOf(carrier)} never told the reader of her pregnancy. The reader first learned of it from the Dean's letter${either ? `. ${either}, and nobody can know which without a test. For the reader, saying that they do not know is the honest answer${samples}` : ', and is the father'}.`,
      own ? `They never registered it${state.decisions[reader]?.what === 'hide' ? ', having decided to keep it hidden' : ''}.${told.length ? ` They have told ${told.join(', ')}.` : ' They have told nobody.'}`
        : `${nameOf(carrier)} never registered it${state.decisions[carrier]?.what === 'hide' ? ', having decided to keep it hidden' : ''}.`,
      ...(notice ? [`The reader was written to of this hearing on ${formatNumericGameDate(notice.on, now.season)}.`] : [])
    ]
  })
}

/** What whoever came along has heard of what is at hand, and what they have not. */
function knownTo(who: string, carriers: readonly string[], state: State): string {
  const heard = carriers.filter(carrier => heardOf(who, carrier, state) || (carrier === reader && has(state.confided, who)))
  const names = heard.map(carrier => carrier === reader ? 'the reader’s pregnancy' : `${nameOf(carrier)}'s pregnancy`).join(' and ')
  const father = !heard.includes(reader) || state.pregnancies[reader]?.by === who || heardOf(who, reader, state)?.father
  return `${names || 'the pregnancy'}${heard.length < carriers.length ? ', and of nobody else’s,' : ''}${father ? '' : ', but was never told who the father is and neither says nor guesses it,'}`
}

/** Everything a call of the hearing's is told, ahead of what it is asked to write. */
function briefing(hearing: Hearing, cast: readonly Character[], date: number, state: State): string[] {
  const now = clock()!
  const { carriers } = hearing
  const whose = carriers.map(carrier => {
    const along = daysAlong(state, carrier, date) ?? 0
    return `${carrier === reader ? 'the reader’s own pregnancy' : `${nameOf(carrier)}'s pregnancy`}, in week ${Math.floor(along / 7) + 1}`
  }).join(', and ')
  const beside = cast.map(npc => npc.charId === hearing.with
    ? `${npc.firstName} knows of ${knownTo(npc.charId, carriers, state)} and has come to speak for the reader. They are there to sit beside the reader: they speak once in the whole hearing, twice at most, where the Dean turns to them or it really matters, and in every other reply they have neither a line nor a gesture. They cannot answer in the reader's place.`
    : `${npc.firstName} was called in as well, and answers for herself when she is asked. She never answers in the reader's place, and what she says fits WHAT IS TRUE and how she feels about the reader.`)
  const second = again(carriers, date, state)
  const { test } = state.cases[carriers[0]] ?? {}
  return [
    'THE HEARING',
    second ? `This scene is a ${test!.asked ? '' : 'second '}hearing in the office of the Dean of Students at Venus University, at 10 in the morning, over ${test!.asked ? `the reader having given no sample for a DNA test the Dean asked for, on ${longDate(test!.on, now.season)}, in ${whose}` : `the reader having denied here, on ${longDate(test!.on, now.season)}, that they are the father in ${whose}`}. The pregnancy is registered, and ${calledIn(carriers).map(nameOf).join(' and ')} is only here to be heard: her own place is safe. For the reader the hearing may end in expulsion.` : `This scene is a hearing in the office of the Dean of Students at Venus University, at 10 in the morning, over ${whose}. The university allows students to be pregnant but asks them to register it with Student Health by week 8. This was not registered, the office wrote about it, and the day it gave (${longDate(state.cases[carriers[0]]?.until ?? date, now.season)}) has passed. The hearing may end in expulsion.`,
    `The Dean is a man in his sixties with grey hair and glasses, sitting behind his desk. He is strict and fair, speaks plainly and calmly, really listens, and notices when an answer is vague or does not add up. He never shouts, mocks or lectures at length, and he gives no name. His lines have "${dean}" as their speaker.`,
    ...(openFather(carriers) ? [`${nameOf(openFather(carriers)!)} has been named as well. The Dean hears him on another day, so he is not here.`] : []),
    ...(beside.length ? beside : ['The reader has come alone. Nobody else is in the room or comes in.']),
    'Nobody is shown as a picture in this scene, so use no show, hide, sprite or cg action. Whoever is here just speaks.',
    'Nobody brings in a birth, a due date or anybody else\'s pregnancy.',
    '',
    'WHAT IS TRUE',
    ...truths(carriers, date, state),
    ...abandoned(state).filter(her => !state.away[her].moved).map(her => `The Dean remembers ${nameOf(her)}, who was expelled not long ago${knew(her, state) ? ' over a pregnancy that was the reader\'s' : ' for reasons of her own, which he does not go into'}, and has heard that the reader left her on her own since. He has less patience with the reader for it.`),
    second ? `The Dean ${test!.given === undefined ? 'knows that the reader gave no sample, and draws his own conclusions from it, but has no proof' : 'has the result on his desk'}. Of the rest he knows only what was said at the first hearing. Never have him or the narration give the rest away.` : `The Dean has not been told any of this. He knows only that there is a pregnancy, ${carriers.includes(reader) ? '' : `that the reader has been named as ${openFather(carriers) ? 'a possible' : 'the'} father, `}that it was not registered and that campus talks of it. Never have him or the narration give the rest away.`,
    ''
  ]
}

/** What the reader has said that no reply has answered: a turn cut short leaves nothing of what it made of it. */
function unheard({ notes }: Hearing): string[] {
  const lines = scene()?.lines ?? []
  const from = notes.at(-1)?.at ?? 0
  return lines.slice(from).filter(({ speaker }) => speaker === READER_SPEAKER).slice(0, -1).map(({ text }) => text)
}

const bounded = 'Write it as an ordinary conversation that answers what the reader has really just said. It is no exam: no lists, no numbered questions, no mention of marks or points. This part decides how far the reply goes, whatever YOUR TURN says of twists, new places or ending the scene.'

/** Turns a scene call into the hearing's: what it knows, how far it goes and what it answers beside the lines. */
export const sceneRequest: NonNullable<NonNullable<ModHooks['requests']>['scene']> = (request, { cast, state: { date } }) => {
  const hearing = atHearing()
  if (!hearing) return request
  const schema = request.schema.schema as { properties?: Record<string, any>; required?: string[] }
  const { lines, ...others } = schema.properties ?? {}
  const line = lines?.items
  if (!line?.properties?.speaker) return request
  const state = asDean()
  const said = answered(hearing)
  const closing = !('end_scene' in others)
  const opening = !closing && !('summary' in others)
  const decide = !opening && !closing && ready(hearing)
  const out = expels(hearing, state)
  const called = calledIn(hearing.carriers)
  const her = called.map(nameOf).join(' and ')
  const many = called.length > 1
  const second = again(hearing.carriers, date, state)
  const later = putsOff(hearing)
  const wants = !second ? asks : openFather(hearing.carriers) ? { ...asksAgain, knew: 'what the reader says now of being the father, not knowing being an honest answer', ...(asked(hearing.carriers, state) ? { why: 'why the reader gave no sample when the office asked for one', hush: asks.hush } : {}) } : asksAgain
  const taken = sampled(hearing.carriers)
  const testable = !second && called.length === 1 && (taken !== undefined || mayTest(hearing.carriers, date, state))
  const until = taken === undefined ? '' : `The samples are taken already, so nobody has to give another. The result is due around ${longDate(taken + 7, clock()!.season)}`
  const by = later ? longDate(sampleBy(date, clock()!.season), clock()!.season) : ''
  const hers = !called.length ? '' : second ? ` ${her} stays.` : herGoes(hearing) ? ` ${her} ${many ? 'are' : 'is'} expelled as well, and he says why.` : ` ${her} ${many ? 'stay' : 'stays'}: the pregnancy is registered here and now, and that it came to a hearing goes on her record. He says that to her as well.`
  const { actions: _actions, ...properties } = line.properties
  const fields: Record<string, unknown> = { [moodField]: { type: 'string', enum: moods } }
  const turn: string[] = ['THIS PART OF THE HEARING', bounded]
  if (opening) {
    turn.push(`Bring the reader into the office${cast.length ? ' with whoever has come along' : ''} and to a chair, have the Dean say in a sentence or two why they are here, and let him ask his first question. Stop there and leave the answer to the reader.`)
  } else if (decide && later) {
    turn.push(`The Dean first answers what the reader has just said, then says that he decides nothing about the reader today: both have agreed to a DNA test. The pregnancy is registered here and now, that it came to a hearing goes on the record, and ${her} stays. ${until ? `${until}, and once he has it he will write to them` : `The reader has until ${by} to give a sample at Student Health, on any weekday morning, and once there is a result he will write to them`}. Nothing said in this reply changes it, and nobody says what the test will show. Set end_scene to true once it is said and taken in.`)
  } else if (decide) {
    turn.push(`The Dean has heard enough. He first answers what the reader has just said, then gives his decision in his own words, with the reason he sees for it: ${out
      ? `the reader is expelled from Venus University, today, and that is final.${hers}`
      : onlyHers(hearing).length ? `the reader stays, with the hearing on their record, but ${her} ${many ? 'are' : 'is'} expelled from Venus University, and that is final. He says why it is her and not the reader. She has three days to pack and leave.`
      : second ? `the reader stays, and ${her} does too. That the reader ${asked(hearing.carriers, state) ? 'gave no sample' : 'denied it'} goes on their record.` : `${called.length ? `both the reader and ${her} stay` : 'the reader stays'}, the pregnancy is registered here and now, and that it came to a hearing goes on their record.`} Nothing said in this reply changes it. Set end_scene to true once it is said and taken in.`)
  } else if (closing) {
    turn.push(later ? `The hearing is over for today. The Dean has decided nothing about the reader yet: both have agreed to a DNA test. ${until || `The reader has until ${by} to give a sample at Student Health`}. The pregnancy is registered, and ${her} stays. Nothing here takes that back or adds to it, or says what the test will show.` : second && !out ? 'The second hearing is over. The Dean has let the reader stay. Nothing here takes that back or adds to it.' : `The hearing is over. ${out ? `The Dean has expelled the reader.${!called.length ? '' : herGoes(hearing) ? ` He has expelled ${her} as well.` : ` ${her} ${many ? 'stay' : 'stays'}.`}` : onlyHers(hearing).length ? `The Dean has let the reader stay, and has expelled ${her}, who has three days to pack and leave.` : 'The Dean has let the reader stay, with the pregnancy registered and the hearing on their record.'} Nothing here takes that back or adds to it.`)
    // Whatever reads the recap later, a post about the scene among it, has no other word of what is private.
    turn.push(`End the "summary" with this sentence, in these words: "All of this is private: nobody who was not in the room knows that there was a hearing or what was said there, and nobody mentions the pregnancy${second || later ? ' or the DNA test' : ''} in public."`)
  } else {
    fields[answerField] = { type: 'array', items: { type: 'object', additionalProperties: false, required: ['question', 'answer'],
      properties: { question: { type: 'string', enum: questions }, answer: { type: 'string', enum: marks } } } }
    fields[lastField] = { type: 'boolean' }
    const open = questions.filter(q => !said[q])
    const before = unheard(hearing)
    turn.push(
      `The Dean still wants to find out ${open.map(q => wants[q]).join('; ') || 'nothing more than what is still unanswered'}. He takes these as they come up, in any order and one at a time, and follows up where an answer is vague.`,
      'Stop as soon as he has asked something or the reader has something to answer. Once nothing is left to find out, he asks, once, whether there is anything they want to add before he decides, and stops there. He does not give or hint at a decision yet. He will decide right here at his desk, so he never says that he will step away, adjourn or think it over, and nobody leaves.',
      `For ${answerField}, judge only what the reader's action has just said${before.length ? ` and what they said before it, which nobody has answered yet (${before.map(text => `"${text}"`).join(', ')})` : ''}, against WHAT IS TRUE and the scene so far. One entry for each of these it settles: ${questions.map(q => `${q} (${wants[q]})`).join(', ')}. honest: a real answer that fits what is true, however bad it makes them look. lie: it goes against what is true. dodged: the reader refuses, changes the subject or walks off, or is still vague after the Dean has pressed the point once. Taking back an earlier lie makes it honest. Leave out what was not talked about or is still being asked, and return [] if nothing is settled. What anybody else says never counts, so one that only somebody else has answered is still open.`,
      `For ${lastField}, return true only if, in this reply, he asks for what they want to add before he decides. Whatever ${answerField} still leaves open then counts as dodged, so he does not ask that while he could still get an answer.`
    )
    if (testable) {
      const maybe = !!openFather(hearing.carriers)
      if (taken !== undefined) turn.push(`The test the Dean would ask for is under way already. As soon as the reader or ${her} tells him so, that is a yes from both: he takes it, asks for no other sample and waits for the result. Then ${denialField} is agreed. If the talk comes to who the father is and the reader leaves it out, ${her} tells him.`)
      fields[denialField] = { type: 'string', enum: ['none', ...denials.filter(one => maybe || one !== 'unsure')] }
      fields[sideField] = { type: 'string', enum: ['none', ...sides] }
      turn.push(
        `Only if the reader has said that they are not the father${maybe ? ' or cannot be sure of it, or has asked for proof' : ''}: the Dean takes no side. He turns to ${her}, who answers that in her own way and may contradict the reader, back them or say nothing, whichever fits her and how things stand between the two: ${maybe ? 'she may tell him that she does not know either. ' : 'on this alone she may keep to something other than WHAT IS TRUE. '}Then he says that words will not settle it, that Student Health can do a DNA test during a pregnancy, and asks both for a yes, which he can force from neither. It is the one thing he would put his decision off for. ${her} agrees or not as she really would. Nobody says what a test would show. Once both have said yes, that is all he needs today: he asks, once, whether there is anything they want to add, and stops there. ${maybe ? 'If the reader has said nothing of the kind, the Dean asks the reader himself whether they are the father.' : 'If the reader has denied nothing, nobody brings up a test or doubts who the father is.'}`,
        `For ${denialField}, where that stands once this reply is over: none where the reader has never denied being the father${maybe ? ' or doubted it, unsure where they have only said that they do not know or asked for proof and an answer to the test is still missing' : ''}, denied where they have ${maybe ? 'flatly denied it' : ''}${maybe ? ' ' : ''}and an answer to the test is still missing, agreed where the reader has said yes to the test in their own words and ${her} has too, refused where the reader will not take it, hers where the reader would and ${her} will not, owned where the reader has taken the denial back. Denying it is judged here alone, and never in ${answerField}.`,
        `For ${sideField}, how ${her} has answered the denial in this reply: backs, against or silent, and none where it did not come up.`
      )
    }
    if (called.length && !second) {
      fields[hersField] = { type: 'string', enum: ['none', ...hersWays] }
      fields[blameField] = { type: 'string', enum: ['none', ...blames] }
      turn.push(
        `The Dean decides about ${her} too, so he puts a question or two to her as well and lets her answer in her own words.`,
        `For ${hersField}, how ${her} has answered him in this reply: open where she gives him a real answer, however hard, evasive where she refuses, lies or keeps it from him, none where he has asked her nothing.`,
        `For ${blameField}, whom the reader's action has just put this on: self where they take it on themselves or ask him to spare her, her where they put it on ${her} or turn their back on her, none otherwise.`
      )
    }
  }
  turn.push(`For ${moodField}, how the Dean looks through this reply: stern as a rule, angry when he has caught a lie or been treated with contempt, soft when he is moved by an honest answer.`, '')
  const block = [...briefing(hearing, cast, date, state), ...turn].join('\n') + '\n'
  const at = request.user.lastIndexOf('YOUR TURN')
  const added = Object.keys(fields)
  // He cannot let them go before he has decided.
  const user = at >= 0 ? request.user.slice(0, at) + block + '\n' + request.user.slice(at) : `${request.user}\n\n${block}`
  const { end_scene: _end, ...open } = others
  const rest = opening || (!closing && !decide) ? open : others
  return {
    ...request,
    user: !closing && !decide ? keepSceneOpen(user) : user,
    schema: { ...request.schema, schema: {
      ...request.schema.schema,
      required: [...(schema.required ?? []).filter(key => key in rest || key === 'lines'), ...added],
      properties: {
        lines: { ...lines, items: { ...line, required: line.required?.filter((key: string) => key !== 'actions'),
          properties: { ...properties, speaker: { type: 'string', enum: [...properties.speaker.enum, dean] }, ...(closing ? {} : { bg: { type: 'string', enum: ['', office.name] } }) } } },
        ...rest, ...fields
      }
    } }
  }
}

/** Keeps what a reply made of the reader's answers. */
export function replyLanded({ reply, spot, at }: SceneReplyLanded) {
  const now = stage.read()
  if (!now.hearing) return
  const raw = reply[answerField]
  const mood = reply[moodField]
  const answers = (Array.isArray(raw) ? raw : []).flatMap(one => questions.includes(one?.question) && marks.includes(one.answer)
    ? [{ question: one.question as Question, mark: one.answer as Mark }] : [])
  stage.set({ ...now, hearing: { ...now.hearing, notes: [...now.hearing.notes, {
    at, mood: moods.find(one => one === mood) ?? 'stern', answers, ...(spot.spot === 'continue' ? { turn: true as const } : {}), ...(Array.isArray(raw) && (!raw.length || answers.length > 0) ? { read: true as const } : {}), ...(reply[lastField] === true ? { last: true as const } : {}),
    ...(hersWays.some(one => one === reply[hersField]) ? { hers: reply[hersField] as Hers } : {}), ...(blames.some(one => one === reply[blameField]) ? { blame: reply[blameField] as Blame } : {}),
    ...(denials.some(one => one === reply[denialField]) ? { denial: reply[denialField] as Denial } : {}), ...(sides.some(one => one === reply[sideField]) ? { side: reply[sideField] as Side } : {})
  }] } })
}

/** A reply taken back made nothing of anything. */
export function cutNotes({ length }: { length: number }) {
  const now = stage.read()
  if (now.hearing?.notes.some(({ at }) => at >= length)) {
    stage.set({ ...now, hearing: { ...now.hearing, notes: now.hearing.notes.filter(({ at }) => at < length) } })
  }
}

const staging = { voices: [{ name: dean, face }], offstage: true }
let looking = false
export const sceneStaging: ModHooks['sceneStaging'] = () => {
  if (atHearing()) return staging
  // The game asks this again while it puts the view of the scene together.
  if (looking) return null
  looking = true
  try {
    // Read again from the calendar, his lines still want his name.
    const view = scene()
    return view?.replay ? { voices: [...staging.voices, ...tableVoices(view.cast)] } : null
  } finally { looking = false }
}

/** The most one hearing can take. */
const mostHeart = 3

/** What the reader's conduct does to their Heart, by their last word on everything. */
function heartOf(hearing: Hearing): number {
  const { notes } = hearing
  const said = answered(hearing)
  const denial = denialIn(hearing)
  // Where nobody can know, doubting it costs nothing.
  const against = !!denial && denial !== 'owned' && !openFather(hearing.carriers)
  const alone = against && notes.findLast(note => note.side)?.side !== 'backs'
  const blame = blamed(notes)
  const lost = Number(questions.some(q => said[q] === 'lie')) + (alone ? 2 : 0) + (blame === 'her' ? 2 : 0)
  if (lost) return -Math.min(lost, mostHeart)
  return blame === 'self' && !against && questions.every(q => said[q] === 'honest') ? 1 : 0
}

/** An hour with the Dean and nobody else trains nothing, and one that costs Heart does not train it either. */
export const exercisedStats: ModHooks['exercisedStats'] = (ledger, { solo }) => {
  const hearing = atHearing()
  if (!hearing) return ledger
  return solo ? undefined : ledger && heartOf(hearing) < 0 ? { ...ledger, heart: false } : ledger
}

/** Adds what the hearing did to the reader's Heart. */
export const settleSceneStats: NonNullable<ModHooks['settleSceneStats']> = (resolved, { ctx }) => {
  const hearing = atHearing()
  const heart = hearing ? heartOf(hearing) : 0
  if (!heart || (ctx.sick && heart > 0)) return resolved
  return { deltas: { ...resolved.deltas, heart: resolved.deltas.heart + heart },
    lines: [...resolved.lines, { text: `Heart went ${heart > 0 ? 'up' : 'down'} by ${Math.abs(heart)}.`, polarity: heart > 0 ? 'positive' : 'negative' }] }
}

type Before = Pick<SlotSettled, 'before'>
const ordinary = ({ before }: Before) => !before.replaying && !before.createdScene
/** Those the reader was called over and stayed away from this morning. */
const missed = ({ before }: Before) => before.time === 0 && !atHearing() ? heldOn(before.date, true) : []

export const slotExpels: ModHooks['slotExpels'] = ctx => {
  if (!ordinary(ctx)) return undefined
  const hearing = atHearing()
  return hearing ? expels(hearing) : missed(ctx).length ? true : undefined
}

/** Whether somebody whose hearing the reader is not called to is let stay. */
function aloneStays(carrier: string, date: number): boolean {
  return !!relationships.read().cases[carrier]?.test || seededRand(`${id}:hearing:v1:${gameFacts().playthroughId}:${relationships.read().term}:${carrier}:${date}`)() < staysAlone
}

const status = (text: string, polarity?: 'positive' | 'negative'): SceneLine => ({ speaker: '', text, status: { marks: [], ...(polarity ? { polarity } : {}) } })

/** Whoever this morning's hearings tell to leave while the reader stays, in the order they are filed. */
function toldToLeave(date: number): string[] {
  const hearing = atHearing()
  if (hearing ? expels(hearing) : heldOn(date, true).length) return []
  const hers = hearing ? onlyHers(hearing) : []
  const alone = heldOn(date, false)
  return Object.keys(relationships.read().cases).filter(carrier => hers.includes(carrier) || (alone.includes(carrier) && !aloneStays(carrier, date)))
}

/** What the closing report says of a hearing held this morning. */
export function hearingReport(ctx: SlotReport): SceneLine[] {
  const { date, time } = ctx.before
  if (!ordinary(ctx)) return []
  const state = relationships.read()
  const hearing = atHearing()
  const called = calledIn(hearing?.carriers ?? [])
  const second = again(hearing?.carriers ?? [], date, state)
  const absent = missed(ctx)
  const alone = time === 0 ? heldOn(date, false).filter(carrier => has(state.told, carrier)) : []
  const last = lastDays(toldToLeave(date), date)
  const lastDay = (carrier: string) => has(last, carrier) ? ` Her last day is ${longDate(last[carrier], clock()!.season)}.` : ''
  return [
    ...(hearing ? [putsOff(hearing) ? status('The Dean will decide once there is a DNA test. The pregnancy is registered.')
      : second && !expels(hearing) ? status(asked(hearing.carriers, state) ? 'The Dean let you stay, and that you never gave a sample goes on your record.' : 'The Dean let you stay, and what you told him the first time goes on your record.', 'positive')
      : expels(hearing) ? status(!called.length ? 'The Dean has expelled you.' : herGoes(hearing) ? `The Dean has expelled you and ${called.map(nameOf).join(' and ')}.`
      : `The Dean has expelled you. ${called.map(nameOf).join(' and ')} can stay, and the pregnancy is registered.`, 'negative')
      : onlyHers(hearing).length ? status(`The Dean let you stay, but not everybody was as lucky.${called.map(carrier => ` ${nameOf(carrier)} has to leave VU.${lastDay(carrier)}`).join('')}`, 'negative')
      : status('The Dean let you stay. The pregnancy is registered, and the hearing goes on your record.', 'positive')]
      : absent.length ? [status(`You didn’t go to your hearing. The Dean decided without you, and you’re expelled.${calledIn(absent).map(carrier => ` ${nameOf(carrier)} went in alone, and ${aloneStays(carrier, date) ? 'can stay' : 'is expelled too'}.`).join('')}`, 'negative')] : []),
    ...alone.map(carrier => aloneStays(carrier, date) ? status(`${nameOf(carrier)} had her hearing this morning. The Dean let her stay.`, 'positive')
      : status(`${nameOf(carrier)} had her hearing this morning. The Dean decided she has to leave VU.${lastDay(carrier)}`, 'negative')),
    ...(time === 0 ? heldOn(date, false).filter(carrier => !has(state.told, carrier) && characterInfo(carrier)?.nameKnown && !aloneStays(carrier, date)) : [])
      .map(carrier => status(`${nameOf(carrier)} has to leave VU. Nobody seems to know why.`))
  ]
}

/** How an expulsion leaves the reader and whoever was called in with them, or undefined where nobody is expelled. */
export function fateOf(hearing: Hearing | undefined, absent: readonly string[], date: number): Fate | undefined {
  if (!hearing) {
    if (!absent.length) return undefined
    const who = calledIn(absent)
    return { kind: 'missed', who, ...(who.length && !who.every(carrier => aloneStays(carrier, date)) ? { gone: true as const } : {}) }
  }
  if (!expels(hearing)) return undefined
  const who = calledIn(hearing.carriers)
  if (who.length) {
    const kind = !herGoes(hearing) ? 'behind' : blamed(hearing.notes) === 'her' ? 'apart' : 'together'
    const state = relationships.read()
    return { kind, who, ...(hearing.with ? { by: hearing.with } : {}), ...(kind === 'together' && who.length === 1 && has(state.pregnancies, who[0]) ? { baby: sexOf(who[0], state) } : {}) }
  }
  const father = relationships.read().pregnancies[reader]?.by
  return hearing.with && hearing.with === father && characterInfo(father)?.flags.isLover ? { kind: 'father', who: [father] }
    : { kind: 'alone', who: [], ...(hearing.with ? { by: hearing.with } : {}) }
}

/** Files what the morning's hearings came to. */
export function settleHearings(ctx: SlotSettled) {
  const { before } = ctx
  if (before.time !== 0 || !ordinary(ctx)) return
  const { date } = before
  const hearing = atHearing()
  const state = asDean()
  const kept = hearing && !expels(hearing) ? hearing.carriers : []
  const leaves = hearing ? onlyHers(hearing) : []
  const alone = heldOn(date, false)
  const absent = missed(ctx)
  if (!hearing && !alone.length && !absent.length) return
  const backs = hearing?.notes.findLast(note => note.side)?.side === 'backs'
  const cases = { ...state.cases }
  const decisions = { ...state.decisions }
  const record = { ...state.record }
  /** Those whose father nobody knows, and whether they stay. */
  const theirs: Record<string, boolean> = {}
  for (const carrier of [...kept, ...alone]) {
    if (!has(state.pregnancies, carrier)) continue
    if (state.cases[carrier]?.test) {
      delete cases[carrier]
    } else if (inDoubt(carrier, state)) {
      theirs[carrier] = kept.includes(carrier) ? !leaves.includes(carrier) : aloneStays(carrier, date)
      if (theirs[carrier]) record[carrier] = true
      if (hearing && kept.includes(carrier) && putsOff(hearing)) cases[carrier] = putOff(cases[carrier], date, before.calendar.season, false, { other: inDoubt(carrier, state)!.with, ...(denies(hearing) ? {} : { unsure: true as const }), ...(inDoubt(carrier, state)!.doubt.test === undefined ? {} : { given: inDoubt(carrier, state)!.doubt.test }) })
      else delete cases[carrier]
    } else if (kept.includes(carrier) ? carrier === reader || !leaves.includes(carrier) : aloneStays(carrier, date)) {
      decisions[carrier] = { what: 'register', along: daysAlong(state, carrier, date) ?? 0, known: carrier === reader || has(state.told, carrier) }
      record[carrier] = true
      if (hearing && kept.includes(carrier) && putsOff(hearing)) cases[carrier] = putOff(cases[carrier], date, before.calendar.season, backs)
      else delete cases[carrier]
    } else cases[carrier] = { ...cases[carrier], verdict: 'out' }
  }
  const confided = { ...state.confided }
  if (hearing?.with && hearing.carriers.includes(reader)) confided[hearing.with] ??= formatNumericGameDate(date, before.calendar.season)
  const raw = relationships.read()
  const own = Object.fromEntries(Object.entries(decisions).filter(([carrier]) => !inDoubt(carrier, raw)))
  // Whoever sat there with her has learned of it by then, whether she ever told them or not.
  const heard = Object.fromEntries(calledIn(hearing?.carriers ?? []).filter(carrier => !has(raw.told, carrier) && has(raw.pregnancies, carrier)).map(carrier => [carrier, daysAlong(raw, carrier, date) ?? 0]))
  relationships.set({ ...raw, told: { ...raw.told, ...Object.fromEntries(Object.keys(heard).map(carrier => [carrier, formatNumericGameDate(date, before.calendar.season)])) }, toldAt: { ...raw.toldAt, ...heard }, cases, decisions: own, record, confided, ...(hearing ? { sat: { on: date } } : {}), fate: fateOf(hearing, absent, date) })
  for (const [carrier, stays] of Object.entries(theirs)) {
    const now = relationships.read()
    const { with: him, doubt } = inDoubt(carrier, now)!
    relationships.set(withDecision({ ...now, couples: { ...now.couples, [carrier]: { ...now.couples[carrier], ...(hearing ? { told: true as const } : {}), doubt: { ...doubt, dean: true, ...(cases[carrier] ? { agreed: true as const } : {}) } } } }, carrier, { what: 'register', along: 0, known: true }, date))
    if (!stays) sentAway(carrier, him, date)
  }
  // Before the evening has anybody who came along find out from somebody else.
  if (hearing) learnOfEach(calledIn(hearing.carriers).filter(carrier => !has(theirs, carrier)), [...calledIn(hearing.carriers), ...(hearing.with ? [hearing.with] : [])], date)
  if (!hearing || backs || Object.keys(theirs).length || !hearing.notes.some(({ denial }) => denial && denial !== 'owned')) return
  const owned = denialIn(hearing) === 'owned'
  for (const carrier of calledIn(hearing.carriers)) {
    addMemory(id, carrier, { date, type: owned ? 'disliked' : 'hated', desc: `the reader told the Dean, in front of her, that they are not the father of her baby${owned ? ', and only then took it back' : ''}` })
  }
}

/** What a post or a comment under it says that there was a hearing with, and what it was over. */
const called = /\b(?:hearings?|deans?|tribunals?|expel\w*|expulsions?|disciplin\w*|reprimand\w*)\b/i
const secret = /\b(?:patern\w*|father\w*|dads?|child|bab(?:y|ies)|dna|swabs?|tests?|clinics?|student health|check-?ups?)\b/i
const why = (text: unknown) => typeof text === 'string' && (secret.test(text) || pregnantTopic.test(text))
const tells = (text: unknown) => why(text) || (typeof text === 'string' && called.test(text))

/** Keeps a post made of the hearing off the feed where it gives away what was said there, and anything under it that does. */
export const fileFeedPost: ModHooks['fileFeedPost'] = filing => {
  const now = clock()
  const { reply } = filing
  if (now?.time === 1 && relationships.read().sat?.on === now.date && (reply.photoScenePost || reply.aboutReader || reply.standaloneRequest)) {
    const { comments } = filing.post
    const written = Array.isArray(reply.comments) ? reply.comments as { from?: unknown; text?: unknown }[] : []
    // Not dressed as comments yet, they answer each other by number and cannot be cut one by one.
    if (tells(filing.post.text) || (!comments && written.some(one => one?.from ? tells(one.text) : why(one?.text)))) filing.held = true
    else if (comments) {
      const cut = new Set<string>()
      filing.post = { ...filing.post, comments: comments.filter(one => {
        const { charId, replyTo } = (one.ex?.bunnyfeeds?.data ?? {}) as { charId?: string; replyTo?: string }
        // Anybody may have seen them come out and ask, but not know what it was over.
        const out = (charId ? tells(one.text) : why(one.text)) || (!!replyTo && cut.has(replyTo))
        if (out) cut.add(one.id)
        return !out
      }) }
    }
  }
}

/** Whether an opening still reads a recap of the morning of `on`: the game gives it the last three slots. */
export const stillRecent = (on: number | undefined, date: number, time: number): boolean => on !== undefined && (date === on ? time === 1 : date === on + 1)

/** What an opening is told of a hearing that is due, or has just been held. */
export function openingBlock(date: number, time: number): string {
  const back = time === 0 ? heldOn(date, true).find(carrier => again([carrier], date, relationships.read())) : undefined
  if (back !== undefined) return `HEARING\nThe reader has a ${relationships.read().cases[back].test!.asked ? 'hearing with the Dean of Students at 10 this morning, over having given no sample for a DNA test' : 'second hearing with the Dean of Students at 10 this morning, over having told him that they are not the father of a baby'}. It has not happened yet. Let the narration touch on it in a line, without saying how it will go.\n\n`
  if (time === 0 && heldOn(date, true).length) return 'HEARING\nThe reader has a hearing with the Dean of Students at 10 this morning, over a pregnancy that was never registered. It has not happened yet. Let the narration touch on it in a line, without saying how it will go.\n\n'
  // Written while the morning is still being settled, so what it came to is said here.
  const leaving = time === 1 ? toldToLeave(date) : []
  const gone = leaving.length ? `HAS TO LEAVE\n${leaving.map(carrier => `${nameOf(carrier)} was expelled from Venus University this morning, goes to no more classes and has until ${longDate(lastDays(leaving, date)[carrier], clock()!.season)} to pack.${has(relationships.read().told, carrier) ? '' : ' Why is something the reader does not know, so nobody says it.'}`).join('\n')}\nNothing here goes on as if this had not happened.\n\n` : ''
  return gone + ((time === 1 && atHearing()) || stillRecent(relationships.read().sat?.on, date, time) ? `HEARING\nWhat was said and decided at the hearing ${date === relationships.read().sat?.on || atHearing() ? 'this' : 'yesterday'} morning stays between those who were in the room. The narration may show how it left the reader. No post, and no text from anybody who was not there, may mention or hint at the hearing, a DNA test or a visit to Student Health, even where they have heard of the pregnancy.\n\n` : '')
}


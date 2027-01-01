import { character, characterInfo, clock, completeStructured, currentRun, isGraduationSlot, objectSchema, readerPromptText, runStale, saveChanges } from '@vx/modkit/renderer'
import { affectionFor, dispositionOf, type AppError, type StructuredRequest } from '@vx/modkit/shared'
import { accessoryNames } from './accessories'
import { daysAlong } from './conception'
import { promised, taken } from './family'
import { childAs } from './kin'
import { id } from './mod'
import { relationships, type State, type Told } from './preferences'
import { knownSex } from './sex'

/** The end of a semester for a reader with a family of their own: the tram up the line to them instead of the plane, and how it turns out. */

const has = (record: object, key: string) => Object.hasOwn(record, key)
const nameOf = (charId: string) => character(charId)?.firstName ?? 'Somebody'
export const listed = (ids: readonly string[]) => ids.length < 2 ? ids.map(nameOf).join('') : `${ids.slice(0, -1).map(nameOf).join(', ')} and ${nameOf(ids.at(-1)!)}`
const year = 365
/** How far the story skips ahead once the reader is there. */
const ahead = 3
const least = 6
const most = 16
const longest = 320

/** Whether she would share the reader, which living together with another takes from each of them. */
export const shares = (charId: string): boolean => !!characterInfo(charId)?.flags.harem
/** Who the reader has a home with: she has their child or is having it, and they have promised to be there. */
export function families(state: State = relationships.read()): string[] {
  const date = clock()?.date ?? 0
  return [...new Set([...Object.keys(state.babies), ...Object.keys(state.pregnancies)])].filter(charId => {
    const info = characterInfo(charId)
    const npc = character(charId)
    return !!info?.nameKnown && !!npc && !info.flags.blocked && (expecting(charId, state) || kidsOf(charId, state).length > 0) && promised(charId, state) && !state.partings[charId] && !taken(charId, state)
      && (info.flags.isLover || ['friendly', 'trusted', 'devoted'].includes(dispositionOf(affectionFor(info, date, npc))))
  })
}
/** The picks after one more click: two or more only where every one of them would share. */
export const picked = (picks: readonly string[], charId: string): string[] =>
  picks.includes(charId) ? picks.filter(one => one !== charId) : [charId, ...picks].every(shares) ? [...picks, charId] : [charId]
/** Whether this is the evening of the goodbyes, for a reader who has somebody to go home to. */
export const goingHome = (state: State = relationships.read()): string[] => {
  const now = clock()
  return now && isGraduationSlot(now.date, now.time) ? families(state) : []
}

const expecting = (charId: string, state: State) =>
  has(state.pregnancies, charId) && has(state.told, charId) && state.decisions[charId]?.what !== 'end'
const kidsOf = (charId: string, state: State) => (has(state.babies, charId) ? state.babies[charId] : []).filter(one => one.knows && !one.adopted)
/** What stands beside her name in the window. */
export function familyNote(charId: string, state: State, date: number): string {
  const kids = kidsOf(charId, state)
  return [...kids.map(({ name, on }) => `${name ?? 'Your baby'}, ${date - on < year ? 'still tiny' : `${Math.floor((date - on) / year)}`}`), ...(expecting(charId, state) ? [kids.length ? 'and another on the way' : 'Baby on the way'] : [])].join(', ')
}

const familyWords = { won: 'Her family has come to like the reader.', lost: 'Her family never took to the reader.', never: 'Her family never took to the reader, who once left them waiting at dinner.', cut: 'She chose the reader over her family, who have cut her off.', took: '' } as const

/** Children are in this ending, so nothing of what went on in bed is told to its writer. */
const intimate = /\b(?:\w*sex\w*|pervert\w*|lust\w*|seduc\w*|promiscu\w*|fetish\w*|masturbat\w*|porn\w*|fuck\w*|bre(?:d|eding)|naked|nude\w*|topless|virgin\w*|strip\w*|orgasm\w*|cum\w*|came inside|climax\w*|release|releas\w+ inside|blow(?:job|s|n)?|blew|oral|anal|threesome|foursome|orgy|kink\w*|spank\w*|thrust\w*|moan\w*|condoms?|rubbers?|pills?|birth control|contracept\w*|plan b|pregnancy tests?|pads?|tampons?|panty[ -]?liners?|menstrual cups?|lubricants?|lube|massage oils?|dildos?|raw|bare(?:back)?|filled her|inside (?:of )?her|from behind|ate (?:her|\w+(?: \w+)?) out|eat (?:her|\w+(?: \w+)?) out|go(?:es)? down on|went down on|suck\w*|lick\w*|swallow\w*|breasts?|ass|made love|love to her|slept with|sleep with|in bed|(?:the reader's|her|his|their) bed|intima\w+|claimed her|took (?:complete )?control|took charge|surrender\w*|submi\w+|dominat\w+|held her down|roughly|sore|lingerie|undress\w*|shower\w*|teas\w+ her (?:body|chest)|photos? from bed|stayed? the night|spend the night|shared a night|explicit\w*|erotic\w*|horny|arous\w*|hook(?:ed|ing)?[- ]?up)\b/i

const behindDoors = (text: string) => intimate.test(text) || Object.values(accessoryNames).some(pattern => pattern.test(text))

/** A text without its sentences about any of that. */
const clean = (text: string | undefined) => (text?.match(/[^.!?\n]+[.!?]*\s*/g) ?? []).filter(one => !behindDoors(one)).join('').trim()

/** What the writer is told of one of them. */
function about(charId: string, state: State, date: number): string {
  const npc = character(charId)!
  const info = characterInfo(charId)!
  const along = expecting(charId, state) ? daysAlong(state, charId, date) : undefined
  const kids = kidsOf(charId, state)
  const family = state.families[charId]
  const kept = info.memories.filter(({ desc }) => !behindDoors(desc)).slice(-8)
  const sex = along === undefined ? undefined : knownSex(charId, state)
  return [
    `${npc.firstName.toUpperCase()} ${npc.lastName}: ${[npc.personality, npc.backstory].map(clean).filter(Boolean).join(' ')}`,
    `${info.flags.isLover ? 'She and the reader are a couple.' : 'She and the reader never called it a couple, but they have promised to be there for her, and she holds them to it.'} ${has(state.away, charId) ? `She lives up the tram line${clean(info.pursuing) ? ` and is ${clean(info.pursuing)}` : ''}.` : 'She is giving up her place on campus over this break, and takes the tram with the reader tonight.'}`,
    ...kids.map(kid => `She and the reader have ${childAs(kid, date - kid.on)}${kid.name ? '' : ', who still needs a first name from you'}. In the second part ${kid.sex === 'boy' ? 'he' : kid.sex === 'girl' ? 'she' : 'the child'} is ${Math.floor((date - kid.on) / year) + ahead}.`),
    ...(along === undefined ? [] : [`She is pregnant by the reader, in week ${Math.floor(along / 7) + 1}${sex ? `, with a ${sex}` : ''}. In the second part that child is ${ahead - 1}, and has a first name you give it.`]),
    ...(family?.kind === 'broken' ? ['Her family wants nothing to do with her.'] : family?.result && familyWords[family.result] ? [familyWords[family.result]] : []),
    ...(kept.length ? [`What she remembers of the reader, the latest last: ${kept.map(one => one.desc).join('; ')}.`] : [])
  ].join('\n')
}

const field = 'lines'
export function homeRequest(who: readonly string[], state: State = relationships.read()): StructuredRequest {
  const date = clock()?.date ?? 0
  const many = who.length > 1
  const names = listed(who)
  const others = [...new Set([...Object.keys(state.babies), ...Object.keys(state.pregnancies)])].filter(charId => !who.includes(charId) && character(charId)
    && (kidsOf(charId, state).length || expecting(charId, state)))
  return {
    system: 'You write the last pages of a visual novel set at Venus University, on the edge of the city of Veridan. Everybody in it is an adult, apart from the small children, who are only ever children. Write narration in the second person and the present tense, dry and warm rather than sentimental, with small things only this story would have. The person called the reader is "you".',
    user: [
      ...(clean(readerPromptText()) ? [clean(readerPromptText()), ''] : []),
      'WHO THE READER GOES HOME TO', ...who.map(charId => about(charId, state, date)), '',
      'WHAT TO WRITE',
      `The semester is over${state.finals ? ', and the reader has just graduated' : ''}. Instead of flying home as after every other one, the reader takes the Loop tram up the line tonight, to ${names}. This is the end of the story.`,
      `For ${field}, write eleven to fifteen lines, one entry each, one or two short sentences apiece, in two parts.`,
      `First, four or five lines about tonight: leaving campus with a suitcase, the tram, and who is at the stop or at the door.`,
      `Then one line that skips ${ahead === 3 ? 'three' : ahead} years, and the rest is one ordinary day of that life: ${state.finals ? 'what the reader does for a living by then' : 'what became of the reader\'s degree and what they do for a living, in one dry line'}, where they all live, what goes wrong before breakfast, and what each child is like at the age given above.`,
      many ? `${names} live with the reader under one roof, and each of them agreed to that with open eyes. Show how it really works between them, from who they are: who runs it, who argues, who gets the bathroom first. ${who.length > 3 ? 'Let two or three of them speak and have a moment, and give everybody else a line.' : 'Each of them speaks and has a moment of her own.'}`
        : `${names} speaks, and is who she is above: not softened, and not a different person for having a child.`,
      'Pick up two or three things that were really said or done from what she remembers, without listing them. What went wrong between them may still be teased about. Money is tight but it goes round, and nothing is won or inherited.',
      ...(others.length ? [`The reader also has a child with ${listed(others)}, who ${others.length > 1 ? 'are' : 'is'} no part of this home. One honest line may touch on that, and no more.`] : []),
      'Whoever else the reader has been seeing, that has run its course by then, and it does not come up.',
      'Nothing sexual, not even as a hint or a joke, no birth, no wedding unless it fits them, no headings or dates, and nobody is called the reader. Spoken words stand in double quotes inside the line. End on a small, quiet moment with all of them in it.'
    ].join('\n'),
    schema: objectSchema('behindDoorsaffairs_home', [field], { [field]: { type: 'array', items: { type: 'string' } } })
  }
}

/** The lines of a reply that can be played, or nothing where it is no ending. */
export function homeLines(reply: unknown): string[] | undefined {
  const raw = reply && typeof reply === 'object' ? (reply as Record<string, unknown>)[field] : undefined
  const lines = (Array.isArray(raw) ? raw : []).flatMap(one => typeof one === 'string' && one.trim() && one.trim().length <= longest ? [one.trim()] : [])
  return lines.length >= least ? lines.slice(0, most) : undefined
}
const same = (one: readonly string[], other: readonly string[]) => one.length === other.length && one.every(charId => other.includes(charId))

/** Puts it on the save, and hands back why it could not. The next save takes it along either way. */
async function keep(run: object): Promise<AppError | undefined> {
  const saved = await saveChanges(id, { run })
  return saved.ok || runStale(run) ? undefined : saved.error
}
/** Settles whom the reader goes home to, and has it written the first time. What went wrong is handed back. */
export async function goHomeTo(who: readonly string[]): Promise<AppError | undefined> {
  const run = currentRun()
  const { home } = relationships.read()
  const written = home ? [{ who: home.who, lines: home.lines }, ...home.kept ?? []] : []
  let lines = written.find(one => same(one.who, who))?.lines
  if (!lines) {
    const reply = await completeStructured<unknown>(id, homeRequest(who), { group: 'home' })
    if (runStale(run)) return undefined
    if (!reply.ok) return reply.error
    lines = homeLines(reply.data)
    if (!lines) return { code: 'HOME_EMPTY', message: 'The ending came back without a story in it. Please try again.' }
  }
  const kept = written.filter(one => !same(one.who, who))
  relationships.set({ ...relationships.read(), home: { who: [...who], lines, ...(kept.length ? { kept } : {}) } })
  return keep(run)
}
/** Flies home after all. What was written is kept, should the reader think again. */
export async function flyHome(): Promise<AppError | undefined> {
  const { home } = relationships.read()
  if (!home) return undefined
  relationships.set({ ...relationships.read(), home: { ...home, off: true } })
  return keep(currentRun())
}

/** What has been picked, while it still holds: all of them would have the reader, and share where there are more. */
export function settledHome(state: State = relationships.read()): Told | undefined {
  const { home } = state
  if (!home || home.off) return undefined
  const all = families(state)
  return home.who.every(charId => all.includes(charId)) && (home.who.length === 1 || home.who.every(shares)) ? home : undefined
}

/** The winning ending's words for a reader who goes home to them. */
export function homeWords() {
  const { finals } = relationships.read()
  const home = settledHome()
  if (!home) return undefined
  const names = listed(home.who)
  return { lines: home.lines, title: 'Home', message: finals ? [`Your university life is over, and you went home to ${names}. Congratulations on graduating from Venus University!`]
    : [`You went home to ${names}. That’s one way your story can end.`, 'You can also continue your game into the next semester. None of this has happened yet then, and you’ll keep all of your money, stats, and relationships.'] }
}

import { validStock, type Stock } from './stock'
import { giftsOf, type Gift } from './accessories'
import { indexOf, playerOffset } from './cycle'
import { readerGenderOf, seededRand, type Character } from '@vx/modkit/shared'
import { gameFacts, recordField, saveField } from '@vx/modkit/renderer'
import { id } from './mod'

export const labels = {
  condoms: 'Condoms only',
  pills: 'Prefers pills',
  unprotected: 'Prefers unprotected',
  flexible: 'Flexible'
} as const
export type Preference = keyof typeof labels

export function valid(value: unknown): value is Preference {
  return typeof value === 'string' && Object.hasOwn(labels, value)
}

// Freeze these ranges and the seed for characters created before the mod was enabled.
export function draw(roll: number): Preference {
  if (roll < 0.30) return 'condoms'
  if (roll < 0.55) return 'pills'
  if (roll < 0.75) return 'unprotected'
  return 'flexible'
}

export function fallback(charId: string): Preference {
  return draw(seededRand(id + ':baseline:v1:' + charId)())
}

const profile = recordField<{ preference?: Preference }>(id, {
  empty: {},
  normalize(value) {
    if (value && typeof value === 'object' && 'preference' in value && valid(value.preference)) {
      return { preference: value.preference }
    }
    return {}
  }
})

export function baseline(character: Character): Preference {
  return profile.read(character).preference ?? fallback(character.charId)
}

export function writeBaseline(value: unknown): Partial<Character> {
  if (!valid(value)) return {}
  return profile.with({ ex: {} }, { preference: value })
}

// A disclosure can reveal a default without freezing it as a relationship override.
export const condomLabels = {
  classic: 'Classic condom · Your supply', premium: 'Premium condom · Your supply',
  partner: 'Condom · Partner’s supply', unknown_source: 'Condom used · Supplier unknown',
  none: 'No condom used', unclear: 'Condom use unconfirmed'
}

export type Outcome = {
  /** `other` is what older saves have for anal and oral alike. */
  kind: 'vaginal' | 'anal' | 'other' | 'oral' | 'nonpenetrative' | 'unclear'
  condom: keyof typeof condomLabels
  percent: number | null
  /** The scene never mentioned protection, so the reader's own setting decided. */
  assumed?: true
  /** It broke, so the percent is what going without one carries. */
  broke?: true
  /** One was worn and came off before the end. */
  removed?: true
  /** How it ended without one, where the scene says. */
  finish?: 'inside' | 'out'
}

const elseLabels = { anal: 'Anal only', oral: 'Oral only', nonpenetrative: 'Only touching' }
/** What somebody's page says of the last time. */
export function lastTime({ kind, condom, broke, removed, finish, assumed }: Outcome): string {
  const worn = condom !== 'none' && condom !== 'unclear'
  return [
    ...(kind === 'anal' || kind === 'oral' || kind === 'nonpenetrative' ? [elseLabels[kind]] : []),
    ...(broke ? ['Condom broke'] : removed ? ['Condom taken off'] : worn || (kind !== 'oral' && kind !== 'nonpenetrative') ? [condomLabels[condom]] : []),
    ...(finish ? [finish === 'out' ? 'Pulled out' : 'Finished inside'] : []),
    ...(assumed ? ['Your default'] : [])
  ].join(' · ')
}

export const habits = {
  ask: 'Decide each time',
  condoms: 'Always use condoms',
  without: 'Prefer without'
} as const
export type Habit = keyof typeof habits

function isHabit(value: unknown): value is Habit {
  return typeof value === 'string' && Object.hasOwn(habits, value)
}

function outcome(v: unknown): v is Outcome {
  if (!v || typeof v !== 'object') return false
  const { kind, condom, percent, finish } = v as Outcome
  return ['vaginal', 'anal', 'other', 'oral', 'nonpenetrative', 'unclear'].includes(kind)
    && typeof condom === 'string' && Object.hasOwn(condomLabels, condom) && (finish === undefined || finish === 'inside' || finish === 'out')
    && (percent === null || (Number.isInteger(percent) && percent >= 0 && percent <= 100))
}

/** An encounter still waiting for its one roll. `slot` counts half-days; `cut` is what a dose took off, `out` that he pulled out. */
export type Chance = { slot: number; carrier: string; by: string; percent: number; cut?: number; out?: true }
/** `day` is the cycle day it began on and `mark` what its rolls are drawn from; both outlast a new semester. `seen` is who has learned whether it is a boy or a girl: she alone, or the reader too. */
export type Pregnancy = { since: number; paused: number; by: string; day?: number; mark?: string; seen?: 'hers' | 'both' }
export type Notice = 'positive' | 'negative' | 'dose'

function chance(v: unknown): v is Chance {
  if (!v || typeof v !== 'object') return false
  const { slot, carrier, by, percent, cut, out } = v as Chance
  return Number.isSafeInteger(slot) && typeof carrier === 'string' && !!carrier && typeof by === 'string'
    && Number.isInteger(percent) && percent > 0 && percent <= 100 && flag(out) && (cut === undefined || (cut >= 0 && cut <= 1))
}

function pregnancy(v: unknown): v is Pregnancy {
  if (!v || typeof v !== 'object') return false
  const { since, paused, by, day, mark, seen } = v as Pregnancy
  return Number.isSafeInteger(since) && Number.isSafeInteger(paused) && paused >= 0 && typeof by === 'string'
    && (day === undefined || Number.isInteger(day)) && (mark === undefined || typeof mark === 'string') && (seen === undefined || seen === 'hers' || seen === 'both')
}

export type State = {
  term: number
  chances: Chance[]
  pregnancies: Record<string, Pregnancy>
  /** Who has told the reader she is pregnant, and on what date. */
  told: Record<string, string>
  /** What a reply he cannot read yet says, and the half-day it shows from. */
  held: Record<string, Held>
  /** How far along she was when she told him. */
  toldAt: Record<string, number>
  /** What somebody means to do about a pregnancy, the reader's own registration among them. */
  decisions: Record<string, Decision>
  /** A pregnancy that is over, until the next one. */
  endings: Record<string, Ending>
  /** Whom the reader has told of a pregnancy of their own, and on what date. */
  confided: Record<string, string>
  /** Who has heard from the reader that it is over. */
  heard: Record<string, true>
  /** Who on campus has heard of whose pregnancy, by whoever carries it. */
  rumors: Record<string, Rumor>
  /** The Dean's office's open cases, by whoever carries. */
  cases: Record<string, Case>
  /** Pregnancies between two others, by whoever carries. */
  couples: Record<string, Couple>
  /** The last day somebody had a real chance of a child by the reader, and by another. */
  near: Record<string, Near>
  /** To whom the reader has promised to be there for good, how those they have not go on, and the semester somebody last asked in. */
  vows: Record<string, Vow>
  partings: Record<string, Parting>
  asks: Record<string, number>
  /** The families of whoever has the reader's child. */
  families: Record<string, Family>
  /** Who has shared a partner with the reader on a night the two of them had together. */
  partners: Record<string, true>
  /** Whose child a test has found to be the reader's after all, and who else it could have been, until a report says so. */
  dnaOnFile: Record<string, true>
  results: { her: string; him: string; mark: string; mine: boolean; informed: boolean; term: number; date: string; tested: string }[]
  fathers: [string, string][]
  /** The babies the reader has, by their mother, the latest last. */
  babies: Record<string, Baby[]>
  /** Who has registered only after a letter, for good. */
  record: Record<string, true>
  /** Who lives out of town, expelled while the reader stayed or moved there to have the baby. */
  away: Record<string, Away>
  /** Who holds it against the reader to have left one of them alone. */
  blamed: Record<string, Blames>
  /** How the playthrough ends once this slot is over, never on a save that goes on. */
  fate?: Fate
  /** Whom the reader goes home to as this semester ends and how that is told, `off` where they fly home after all. */
  home?: Home
  /** This is the semester the reader graduates in. */
  finals?: true
  /** The reader has been at a hearing before, and the day of it while its semester lasts. */
  sat?: { on?: number }
  /** That the reader has owned up to the Dean by letter, until the slot has paid the Heart for it. */
  honest?: true
  /** How far along the reader was on finding out. */
  learned?: number
  /** A visit booked to end the reader's pregnancy. */
  appointment?: true
  /** What Student Health waits on a yes for. */
  asking?: 'register' | 'end'
  /** What this morning's visit is for, where it is no ordinary one. */
  visitFor?: 'end' | 'checkup'
  /** Whose pregnancy the break ended, until a report says so. */
  closing: string[]
  /** The DM that told him: its half-day and the message it answers, for a rewrite to take back. */
  fresh: Record<string, Fresh>
  /** What the latest DM let him know for good, as it stood before, for a rewrite to take back. */
  rewrites: Record<string, Rewrite>
  /** How many days along she was when she agreed to get checked. */
  checkups: Record<string, number>
  /** How many days along she was at her latest check-up. */
  visits: Record<string, number>
  /** Where the check-ups the reader is expected at stand with each of them. */
  checks: Record<string, Checks>
  /** The half-day of her latest text meant to tell him. */
  texted: Record<string, number>
  test?: { date: number; positive: boolean }
  known?: true
  dose?: number
  notice?: Notice
  /** The day of the reader's own last risk, whatever came of it. */
  risk?: number
  /** The half-day of a clinic visit whose result is still owed. */
  visit?: number
  /** The day the reader last saw the doctor at Student Health for feeling unwell. */
  seenOn?: number
  /** The half-days the reader's latest cold shows through. */
  cold?: [number, number]
  habit: Habit
  classic: number
  premium: number
  stock: Record<string, Stock>
  nightSlot?: string
  gifts: Gift[]
  outcomes: Record<string, Outcome>
  slot?: string
  until?: number
  reminded?: number
  pills: Record<string, boolean>
  sharedPills: Record<string, true>
  /** By who takes them, the reader as `@reader`: the day a start begins to protect or a stop to leave them unprotected. */
  pillsFrom: Record<string, number>
  /** The day she last spoke of starting, stopping or why, and what she gave as the reason. */
  pillsSaid: Record<string, number>
  pillsWhy: Record<string, string>
  offset?: number
  sharedCycles: Record<string, true>
  overrides: Record<string, Preference>
  disclosed: Record<string, Preference>
  last: Record<string, string>
}

/**
 * Counted in days along: the `next` check-up, the latest one the reader `missed`, and the one after
 * which it was `over`. `strikes` is how many missed ones stand against them.
 */
export type Checks = { next?: number; missed?: number; over?: number; strikes?: number }
function checksOf(v: unknown): v is Checks {
  if (!v || typeof v !== 'object') return false
  const { next, missed, over, strikes } = v as Checks
  return [next, missed, over, strikes].every(optional)
}

/**
 * A baby born `on` a day. `came` is how the reader was there for it: over a break they were, and `away` is that nobody
 * asked them to be. `open` is the last half-day they can still come to the hospital, `ill` that a cold kept them,
 * `knows` that they know of it and `said` that its mother has texted them about it. `kept` is that the reader has settled on its name.
 */
export type Baby = { on: number; came: 'there' | 'break' | 'late' | 'missed' | 'never' | 'away'; name?: string; sex?: 'boy' | 'girl'; open?: number; ill?: true; knows?: true; said?: true; kept?: true; look?: BabyLook
  /** Which first times there have been, seen by the reader or told of, how often the reader has come out since, and when last. */
  firsts?: Partial<Record<First, 'seen' | 'told'>>; visits?: number; seen?: number
  /** It has gone to another family. */
  adopted?: true }
export type First = 'smile' | 'crawl' | 'step' | 'word'
/** The colours of the baby's hair and eyes, in words. */
export type BabyLook = { hair: string; eyes: string }
function validBaby(one: unknown): one is Baby {
  const { on, came, name, sex, open, ill, knows, said, kept, look, firsts, visits, seen, adopted } = (one ?? {}) as Baby
  return Number.isSafeInteger(on) && ['there', 'break', 'late', 'missed', 'never', 'away'].includes(came) && (name === undefined || typeof name === 'string')
    && (sex === undefined || sex === 'boy' || sex === 'girl') && [open, visits, seen].every(optional) && [ill, knows, said, kept, adopted].every(flag)
    && (firsts === undefined || (!!firsts && typeof firsts === 'object' && Object.values(firsts).every(how => how === 'seen' || how === 'told')))
    && (look === undefined || (typeof look?.hair === 'string' && typeof look.eyes === 'string'))
}

export type What = 'register' | 'hide' | 'end'
/** `along` counts the days of the pregnancy, `goes` those on the day she ends it where she has named one; `was` is what the reader still takes it to be; `seen` and `nagged` keep the reader's own check-ups. */
export type Decision = { what: What; along: number; known: boolean; was?: What; goes?: number; seen?: number; nagged?: number }
/**
 * `knew` is whether the reader knew of the pregnancy, `known` whether they know it is over. Until
 * they do, `before` is what they still take for true. `on` is the day it ended, and of the reader's
 * own `by` is the father and `asked` that Student Health has checked in since.
 */
export type Ending = { how: 'ended' | 'over'; date: string; knew: boolean; known: boolean; on?: number; by?: string; asked?: true; before?: { since: number; paused: number; told: string; what?: What } }
/** What the latest DM settled, `was` being the decision it replaced. Without a `kind` it told him she is pregnant. */
export type Fresh = { slot: number; to: string; kind?: 'decided' | 'news'; was?: Decision }

/** Of one contact, what stood before the DM that answered `to`; a part left out was not there. */
export type Rewrite = { to: string; pills?: boolean; pillsFrom?: number; pillsSaid?: number; pillsWhy?: string; sharedPills?: true; sharedCycles?: true; overrides?: Preference; disclosed?: Preference; checkups?: number; blamed?: Blames; vows?: Vow; partings?: Parting; families?: Family
  /** The couple a reply settled something of, as it was before and as it was left. */
  couple?: { her: string; was: Couple; left: Couple } }
function rewrite(v: unknown): v is Rewrite {
  if (!v || typeof v !== 'object') return false
  const { to, pills, pillsFrom, pillsSaid, pillsWhy, sharedPills, sharedCycles, overrides, disclosed, checkups, blamed, vows, partings, families, couple: theirs } = v as Rewrite
  return typeof to === 'string' && (pills === undefined || typeof pills === 'boolean') && [sharedPills, sharedCycles].every(one => one === undefined || one === true)
    && [overrides, disclosed].every(one => one === undefined || valid(one)) && [checkups, pillsFrom, pillsSaid].every(one => one === undefined || Number.isSafeInteger(one)) && (pillsWhy === undefined || typeof pillsWhy === 'string') && (blamed === undefined || blames(blamed)) && (vows === undefined || isVow(vows)) && (partings === undefined || parting(partings)) && (families === undefined || familyOf(families))
    && (theirs === undefined || (typeof theirs?.her === 'string' && couple(theirs.was) && couple(theirs.left)))
}

const isWhat = (v: unknown): v is What => v === 'register' || v === 'hide' || v === 'end'
const optional = (v: unknown) => v === undefined || Number.isSafeInteger(v)

function decision(v: unknown): v is Decision {
  if (!v || typeof v !== 'object') return false
  const { what, along, known, seen, nagged, was, goes } = v as Decision
  return isWhat(what) && (was === undefined || isWhat(was)) && Number.isSafeInteger(along) && typeof known === 'boolean' && optional(seen) && optional(nagged) && optional(goes)
}

function ending(v: unknown): v is Ending {
  if (!v || typeof v !== 'object') return false
  const { how, date, knew, known, before, on, by, asked } = v as Ending
  return (how === 'ended' || how === 'over') && typeof date === 'string' && typeof knew === 'boolean' && typeof known === 'boolean'
    && optional(on) && (by === undefined || typeof by === 'string') && (asked === undefined || asked === true)
    && (before === undefined || (!!before && Number.isSafeInteger(before.since) && Number.isSafeInteger(before.paused)
      && typeof before.told === 'string' && (before.what === undefined || isWhat(before.what))))
}

/** What one character knows of a pregnancy, and since when. `from` is who said so, `@reader` the reader; without it they saw. */
export type Knower = { on: number; said: number; from?: string; father?: true; quiet?: true; hurt?: true; seen?: true }
/** Who has heard. `friend` is that she has had her chance to tell the closest, `out` the day everybody seemed to know, `named` that somebody she was dating has made it known that it is the reader's. */
export type Rumor = { who: Record<string, Knower>; friend?: true; out?: number; aired?: true; over?: true; named?: true }
/** One letter from the Dean's office and the day it comes; `reader` where the reader is sent one too, `seen` whom they have shown it to. */
export type Letter = { kind: 'warning' | 'notice' | 'test' | 'result' | 'thanks' | 'found'; on: number; reader?: true; read?: true; seen?: string[] }
/**
 * What the office is about over one pregnancy. `late` is that registering by `until` would be past the
 * week for it, `answered` that she has had her say to the first letter alone. A case that is `closed`
 * stands only while its letters going would tell the reader something nobody has. `verdict` is that
 * a hearing has decided she has to leave, and `test` the DNA test it was put off for.
 */
export type Case = { letters: Letter[]; until: number; late?: true; hearing?: number; answered?: true; closed?: true; verdict?: 'out'; test?: Test }
/**
 * A DNA test, agreed to `on` the day the reader denied being the father. A sample is taken until `by`; `given` is the day the
 * reader gave theirs, `refused` that they would not or let the time pass, `told` that they have owned up
 * since and `backed` that she had backed the denial. `hearing` is the day of the second hearing.
 */
export type Test = { on: number; by: number; given?: number; refused?: true; told?: true; backed?: true; hearing?: number
  /** Another it could have been, that the reader never flatly denied it, that he was only asked for a sample, and what it showed. */
  other?: string; unsure?: true; asked?: true; found?: 'reader' | 'other' }
/**
 * How an expulsion over a hearing left things: with whom the reader goes or whom they leave, `apart`
 * being both expelled with the reader having put it on her, who had
 * come to speak for them, `with` being the reader giving up their seat for somebody expelled, and on a missed one whether somebody called in as well was expelled too. `baby` is what the reader and whoever they leave with have some months later.
 */
export type Fate = { kind: 'together' | 'apart' | 'behind' | 'missed' | 'alone' | 'father' | 'with'; who: string[]; by?: string; gone?: true; baby?: 'boy' | 'girl' }
/**
 * Somebody expelled while the reader stayed. `last` is their last day at VU, `stand` how the reader has
 * left it with them, `missed` being that they never said goodbye
 * and `seen` that they spent that evening together and promised nothing. `misses` counts the Saturdays in a
 * row the reader has stayed away, `left` is the day the reader left them on their own, and `word` until
 * when their last text about it may still come.
 */
/**
 * How somebody goes on without the reader: with somebody new, with her family or, the child adopted, on her own.
 * `now` is what she does then, `until` the day it is done where she has only said that she means to, `done` that
 * it is, and `wrote` that she has sent word once more since.
 */
/** A promise, `new` until the half-day it was made in is over. */
export type Vow = true | 'new'
const isVow = (v: unknown): v is Vow => v === true || v === 'new'
export type Parting = { how: 'someone' | 'family' | 'adoption'; target?: string | number; now: string; on: number; until?: number; done?: true; wrote?: true
  /** Where it is her family who want her home, and that she has said so. */
  why?: 'family'; said?: true }
/** Who may speak for a family. */
export const heads = ['father', 'mother', 'grandfather', 'grandmother', 'brother', 'sister', 'uncle', 'aunt', 'guardian'] as const
/**
 * The people who raised somebody, as her backstory has them, since the day it was asked. `on` is the evening they
 * expect the reader, `no` that the reader has called it off, `moved` that it has been put off once, `told` that
 * she has written of them and `result` what came of it.
 */
/** An ending written for going home to somebody. */
export type Told = { who: string[]; lines: string[] }
/** The one picked, and any others written this semester, which have been paid for. */
export type Home = Told & { off?: true; kept?: Told[] }
const told = <T extends Told>(v: T | undefined): v is T => !!v && typeof v === 'object' && [v.who, v.lines].every(all => Array.isArray(all) && all.length > 0 && all.every(one => typeof one === 'string'))
/** How her family came to know: from her, afraid and alone with it or ready to, or by something that gave her away. */
export const waysOut = ['scared', 'ready', 'born', 'moved', 'expelled', 'talk', 'showing', 'slip'] as const
export type WayOut = (typeof waysOut)[number]
export type Family = { by?: WayOut; kind: 'nothing' | 'warm' | 'strict' | 'broken' | 'furious'; who: string; heads: (typeof heads)[number][]; since: number; on?: number; no?: true; moved?: true; told?: true; result?: 'won' | 'lost' | 'never' | 'cut' | 'took' }
function familyOf(v: unknown): v is Family {
  if (!v || typeof v !== 'object') return false
  const { by, kind, who, heads: speak, since, on, no, moved, told, result } = v as Family
  return ['nothing', 'warm', 'strict', 'broken', 'furious'].includes(kind) && typeof who === 'string' && Array.isArray(speak) && speak.every(one => heads.includes(one)) && Number.isSafeInteger(since)
    && optional(on) && [no, moved, told].every(flag) && (by === undefined || waysOut.includes(by)) && (result === undefined || ['won', 'lost', 'never', 'cut', 'took'].includes(result))
}
function parting(v: unknown): v is Parting {
  if (!v || typeof v !== 'object') return false
  const { how, now, on, until, done, wrote, why, said, target } = v as Parting
  return (optional(target) || typeof target === 'string') && ['someone', 'family', 'adoption'].includes(how) && typeof now === 'string' && !!now && Number.isSafeInteger(on) && optional(until) && [done, wrote, said].every(flag) && (why === undefined || why === 'family')
}
/** `parted` is that the two have settled it between them. */
export type Away = { last: number; stand?: 'heart' | 'over' | 'missed' | 'seen' | 'parted'; misses?: number; left?: number; word?: number
  /** The Saturdays she last asked about, last spent with the reader, was last stood up on and last had a check-up on. */
  asked?: number; met?: number; stood?: number; check?: number
  /** She was not expelled but moved out over a break to have the baby, because she had graduated as well, or when her family fetched her home. */
  moved?: 'out' | 'graduated' | 'home' }
/** What somebody holds against the reader: whom they left, the day it was heard, whether from a friend, and how far it has been talked of. */
export type Blames = { about: string; on: number; friend?: true; close?: true; asked?: true; talked?: true }
export type How = 'father' | 'secret' | 'knew'

const flag = (v: unknown) => v === undefined || v === true
function knower(v: unknown): v is Knower {
  if (!v || typeof v !== 'object') return false
  const { on, said, from, father, quiet, hurt, seen } = v as Knower
  return Number.isSafeInteger(on) && Number.isSafeInteger(said) && (from === undefined || typeof from === 'string') && [father, quiet, hurt, seen].every(flag)
}
function rumor(v: unknown): v is Rumor {
  if (!v || typeof v !== 'object') return false
  const { who, friend, out, aired, over, named } = v as Rumor
  return !!who && typeof who === 'object' && Object.values(who).every(knower) && optional(out) && [friend, aired, over, named].every(flag)
}

function letter(v: unknown): v is Letter {
  if (!v || typeof v !== 'object') return false
  const { kind, on, reader, read, seen } = v as Letter
  return ['warning', 'notice', 'test', 'result', 'thanks', 'found'].includes(kind) && Number.isSafeInteger(on) && flag(reader) && flag(read)
    && (seen === undefined || (Array.isArray(seen) && seen.every(one => typeof one === 'string')))
}
function dnaTest(v: unknown): v is Test {
  if (!v || typeof v !== 'object') return false
  const { on, by, given, refused, told, backed, hearing, other, unsure, asked, found } = v as Test
  return Number.isSafeInteger(on) && Number.isSafeInteger(by) && optional(given) && optional(hearing) && [refused, told, backed, unsure, asked].every(flag) && (other === undefined || typeof other === 'string') && (found === undefined || found === 'reader' || found === 'other')
}
function openCase(v: unknown): v is Case {
  if (!v || typeof v !== 'object') return false
  const { letters, until, hearing, answered, late, closed, verdict, test } = v as Case
  return Array.isArray(letters) && letters.length > 0 && letters.every(letter) && Number.isSafeInteger(until) && optional(hearing) && [answered, late, closed].every(flag) && (verdict === undefined || verdict === 'out')
    && (test === undefined ? letters.every(({ kind }) => kind === 'warning' || kind === 'notice') : dnaTest(test) && (test.hearing !== undefined || letters.every(({ kind }) => kind !== 'result')))
    && (hearing !== undefined || letters.every(({ kind }) => kind !== 'notice'))
}

function awayFrom(v: unknown): v is Away {
  if (!v || typeof v !== 'object') return false
  const { last, stand, misses, left, word, asked, met, stood, check, moved } = v as Away
  return Number.isSafeInteger(last) && [misses, left, word, asked, met, stood, check].every(optional) && (stand === undefined || ['money', 'heart', 'over', 'missed', 'seen', 'parted'].includes(stand)) && (moved === undefined || moved === 'out' || moved === 'graduated' || moved === 'home')
}
/** Saves from before Saturdays promised money, had them come by, or never said since when they were left. */
const sinceSaturdays = ({ stand, last, misses, left, word, ...days }: Away): Away => ({ ...days, last, ...(stand ? { stand: (stand as string) === 'money' ? 'heart' : stand } : {}),
  ...(misses === undefined ? {} : { misses }), ...(left !== undefined ? { left } : stand === 'over' || stand === 'missed' ? { left: last } : {}), ...(word === undefined ? {} : { word }) })
function blames(v: unknown): v is Blames {
  if (!v || typeof v !== 'object') return false
  const { about, on, friend, close, asked, talked } = v as Blames
  return typeof about === 'string' && Number.isSafeInteger(on) && [friend, close, asked, talked].every(flag)
}

/**
 * A pregnancy the reader has no part in, by whoever carries it. `on` is the day it began and `mark` what its
 * rolls are drawn from. `told` is that one of the two has let the reader know, `say` that they have more to
 * tell, `fling` that the two were not dating, `out` the day campus learned of it and `news` what the next report has to say.
 */
export type Couple = { with: string; on: number; mark: string; fling?: true; disclosedOn?: number; told?: true; say?: true; what?: What; since?: number; out?: number; hearing?: number
  verdict?: 'warned' | 'him' | 'her' | 'both'; over?: { how: 'ended' | 'born'; on: number }; news?: typeof coupleNews[number]
  /** The reader could be the father as well: whether they are, whether a test has been agreed to, the day the samples were taken, whether he knows, that he has yet to take it to heart, that she has told the reader of the result, the day he makes it known, whether campus names the reader as well, and that the Dean has dealt with it. */
  doubt?: { offer?: number; solo?: true; independent?: true; mine?: true; agreed?: true; test?: number; he?: true; sore?: true; said?: true; loud?: number; named?: true; dean?: true }
  /** The day he answers for it alone, once the reader is out of it. */
  trial?: number }
const coupleNews = ['out', 'registered', 'warned', 'him', 'her', 'both', 'born', 'doubted', 'held', 'mine', 'his', 'cleared'] as const
function couple(v: unknown): v is Couple {
  if (!v || typeof v !== 'object') return false
  const { with: him, on, mark, fling, told, say, what, since, out, hearing, verdict, over, news, doubt, trial } = v as Couple
  return typeof him === 'string' && !!him && Number.isSafeInteger(on) && typeof mark === 'string' && [fling, told, say].every(flag) && [since, out, hearing].every(optional)
    && (what === undefined ? since === undefined : isWhat(what) && since !== undefined) && (verdict === undefined || (hearing !== undefined && ['warned', 'him', 'her', 'both'].includes(verdict)))
    && (over === undefined || (!!over && typeof over === 'object' && ['ended', 'born'].includes(over.how) && Number.isSafeInteger(over.on)))
    && (news === undefined || coupleNews.includes(news))
    && (doubt === undefined || (!!doubt && typeof doubt === 'object' && [doubt.mine, doubt.agreed, doubt.he, doubt.sore, doubt.said, doubt.named, doubt.dean].every(flag) && [doubt.test, doubt.loud].every(optional)))
    && optional(trial)
}

export type Near = { mine?: number; his?: number; with?: string; fling?: true }
const nearOf = (v: unknown): v is Near => !!v && typeof v === 'object' && [(v as Near).mine, (v as Near).his].every(optional) && flag((v as Near).fling) && ((v as Near).with === undefined || typeof (v as Near).with === 'string')

/** The pregnancy of another couple a reply was about. */
export type Of = { her: string; mark: string }
const ofCouple = (v: unknown): v is Of | undefined => v === undefined || (!!v && typeof v === 'object' && typeof (v as Of).her === 'string' && typeof (v as Of).mark === 'string')
/** What a reply let him know, to be filed once he can read it. */
export type Effects = { cycle?: true; pills?: boolean; pillsWhy?: string; choice?: Preference; told?: true; check?: number
  decision?: What; goes?: number; news?: true; readerTold?: true; readerOver?: true; others?: string[]; how?: How[]; fathers?: string[]; talked?: true; couple?: 'told' | What; dna?: true; he?: true; of?: Of; vow?: 'in' | Pick<Parting, 'how' | 'now' | 'target'>; family?: Pick<Family, 'kind' | 'who' | 'heads'>; noDinner?: true }
/** `ids` are the messages that say it: with all of them gone it was never said. */
export type Held = { ids: string[]; shows: number; date: string; effects: Effects }

function heldReply(v: unknown): v is Held {
  if (!v || typeof v !== 'object') return false
  const { ids, shows, date, effects } = v as Held
  if (!Array.isArray(ids) || !ids.every(one => typeof one === 'string') || !Number.isSafeInteger(shows)
    || typeof date !== 'string' || !effects || typeof effects !== 'object') return false
  const { cycle, pills, pillsWhy, choice, told, check, decision, goes, news, readerTold, readerOver, others, how, fathers, talked, couple: theirs, dna, he, of, vow, family, noDinner } = effects
  return (cycle === undefined || cycle === true) && (pills === undefined || typeof pills === 'boolean') && (pillsWhy === undefined || typeof pillsWhy === 'string')
    && (choice === undefined || valid(choice)) && (told === undefined || told === true)
    && (check === undefined || Number.isSafeInteger(check)) && (decision === undefined || isWhat(decision)) && optional(goes)
    && (news === undefined || news === true) && (readerTold === undefined || readerTold === true)
    && (readerOver === undefined || readerOver === true)
    && [talked, dna, he, noDinner].every(flag) && (family === undefined || familyOf({ ...(family as object), since: 0 })) && ofCouple(of) && (vow === undefined || vow === 'in' || parting({ ...(vow as object), on: 0 })) && (theirs === undefined || theirs === 'told' || isWhat(theirs)) && (others === undefined || (Array.isArray(others) && others.every(one => typeof one === 'string'))) && (how === undefined || Array.isArray(how)) && (fathers === undefined || (Array.isArray(fathers) && fathers.every(one => typeof one === 'string')))
}

/** Saves from before every effect waited kept only that she told him. */
function oldHushed(raw: unknown): Record<string, Held> {
  const rows = entries(raw, (v): v is { shows: number; date: string } => !!v && typeof v === 'object'
    && Number.isSafeInteger((v as Held).shows) && typeof (v as Held).date === 'string')
  return Object.fromEntries(Object.entries(rows).map(([key, { shows, date }]) => [key, { ids: [], shows, date, effects: { told: true } }]))
}

function entries<T>(raw: unknown, check: (v: unknown) => v is T): Record<string, T> {
  const out: Record<string, T> = {}
  if (raw && typeof raw === 'object' && !Array.isArray(raw)) {
    for (const [key, value] of Object.entries(raw)) {
      if (key && key !== '__proto__' && check(value)) out[key] = value
    }
  }
  return out
}

// The game's own last day of a semester, counted from day 0.
export const semesterDays = 123

// Two months in by the last day, the reader's own pregnancy does not come back with the next semester.
const longestCarried = 56

/** Lays to rest what the break ends: only that it is over, and never how. */
function overBreak(state: State): State {
  const over = Object.entries(state.pregnancies).filter(([key, { since, paused }]) => key === '@reader' && semesterDays - since - paused >= longestCarried)
  if (!over.length) return state
  const gone = new Set(over.map(([key]) => key))
  const left = <T,>(all: Record<string, T>) => Object.fromEntries(Object.entries(all).filter(([key]) => !gone.has(key)))
  const knew = (key: string) => key === '@reader' ? state.known === true : Object.hasOwn(state.told, key)
  const own = gone.has('@reader')
  // One the reader never knew of leaves the last one standing.
  const last = own && !knew('@reader') ? state.endings['@reader'] : undefined
  return {
    ...state,
    pregnancies: left(state.pregnancies), told: left(state.told), toldAt: left(state.toldAt), decisions: left(state.decisions), checkups: left(state.checkups), visits: left(state.visits), checks: left(state.checks), rumors: left(state.rumors),
    endings: { ...state.endings, ...Object.fromEntries(over.map(([key]) => [key, { how: 'over' as const, date: '', knew: knew(key), known: true, ...(key === '@reader' ? { by: state.pregnancies[key].by } : {}) }])), ...(last ? { '@reader': last } : {}) },
    closing: [...state.closing, ...[...gone].filter(knew)],
    ...(own ? { ...(last ? {} : { heard: {} }), known: undefined, learned: undefined, appointment: undefined } : {})
  }
}

/** What finding out does: the last one, and who knew of it, no longer count. Until then nothing may show there is another. */
export function foundOut(state: State): Pick<State, 'known' | 'confided' | 'heard' | 'endings' | 'rumors'> {
  const { '@reader': _over, ...endings } = state.endings
  const { '@reader': _heard, ...rumors } = state.rumors
  return { known: true, confided: {}, heard: {}, endings, rumors }
}

export const relationships = saveField<State>(id, {
  empty: { term: 0, chances: [], pregnancies: {}, told: {}, toldAt: {}, decisions: {}, endings: {}, confided: {}, heard: {}, rumors: {}, cases: {}, couples: {}, near: {}, vows: {}, partings: {}, asks: {}, families: {}, partners: {}, dnaOnFile: {}, results: [], fathers: [], babies: {}, record: {}, away: {}, blamed: {}, closing: [], held: {}, fresh: {}, rewrites: {}, checkups: {}, visits: {}, checks: {}, texted: {}, habit: 'ask', classic: 0, premium: 0, stock: {}, gifts: [], outcomes: {}, pills: {}, sharedPills: {}, pillsFrom: {}, pillsSaid: {}, pillsWhy: {}, sharedCycles: {}, overrides: {}, disclosed: {}, last: {} },
  normalize(value) {
    const data = value && typeof value === 'object' ? value as Partial<State> & { hushed?: unknown } : {}
    const pregnancies = entries(data.pregnancies, pregnancy)
    const carries = Object.hasOwn(pregnancies, '@reader')
    // What is known of a pregnancy means nothing without it.
    const ofPregnant = <T,>(all: Record<string, T>) => Object.fromEntries(Object.entries(all).filter(([key]) => Object.hasOwn(pregnancies, key)))
    const babies: Record<string, Baby[]> = {}
    for (const [key, children] of Object.entries(entries(data.babies, Array.isArray))) {
      const valid = children.filter(validBaby)
      if (valid.length) babies[key] = valid
    }
    const ofChild = <T,>(all: Record<string, T>) => Object.fromEntries(Object.entries(all).filter(([key]) => Object.hasOwn(pregnancies, key) || Object.hasOwn(babies, key)))
    return {
      term: Number.isSafeInteger(data.term) ? data.term! : 0,
      chances: Array.isArray(data.chances) ? data.chances.filter(chance) : [],
      pregnancies,
      told: ofPregnant(entries(data.told, (v): v is string => typeof v === 'string')),
      held: { ...oldHushed(data.hushed), ...entries(data.held, heldReply) },
      fresh: ofPregnant(entries(data.fresh, (v): v is State['fresh'][string] => !!v && typeof v === 'object' && Number.isSafeInteger((v as { slot: unknown }).slot) && typeof (v as { to: unknown }).to === 'string')),
      rewrites: entries(data.rewrites, rewrite),
      checkups: ofPregnant(entries(data.checkups, (v): v is number => Number.isSafeInteger(v))),
      visits: ofPregnant(entries(data.visits, (v): v is number => Number.isSafeInteger(v))),
      checks: ofPregnant(entries(data.checks, checksOf)),
      texted: entries(data.texted, (v): v is number => Number.isSafeInteger(v)),
      toldAt: ofPregnant(entries(data.toldAt, (v): v is number => Number.isSafeInteger(v))),
      decisions: ofPregnant(entries(data.decisions, decision)),
      endings: entries(data.endings, ending),
      confided: entries(data.confided, (v): v is string => typeof v === 'string'),
      heard: entries(data.heard, (v): v is true => v === true),
      rumors: entries(data.rumors, rumor),
      cases: Object.fromEntries(Object.entries(entries(data.cases, openCase)).filter(([key, one]) => one.closed || Object.hasOwn(pregnancies, key) || Object.hasOwn(entries(data.couples, couple), key))),
      couples: Object.fromEntries(Object.entries(entries(data.couples, couple)).map(([key, raw]) => {
        const { disclosedOn, doubt, ...rest } = raw
        const own: Couple = { ...rest }
        if (raw.told && Number.isSafeInteger(disclosedOn)) own.disclosedOn = disclosedOn
        if (doubt) {
          const { offer, independent, solo, ...kept } = doubt
          own.doubt = kept
          if (Number.isSafeInteger(offer)) own.doubt.offer = offer
          if (independent === true && doubt.test !== undefined) own.doubt.independent = true
          if (solo === true && doubt.test !== undefined) own.doubt.solo = true
        }
        return [key, own]
      })),
      near: entries(data.near, nearOf),
      vows: ofChild(entries(data.vows, isVow)),
      partings: Object.fromEntries(Object.entries(entries(data.partings, parting)).filter(([key]) => Object.hasOwn(pregnancies, key) || Object.hasOwn(entries(data.away, awayFrom), key))),
      families: ofChild(entries(data.families, familyOf)),
      asks: entries(data.asks, (v): v is number => Number.isSafeInteger(v)),
      partners: entries(data.partners, (v): v is true => v === true),
      dnaOnFile: data.dnaOnFile === undefined && Object.values(entries(data.cases, openCase)).some(c => c.test?.given !== undefined)
        ? { '@reader': true } : entries(data.dnaOnFile, (v): v is true => v === true),
      results: Array.isArray(data.results) ? data.results.filter(r => r && typeof r === 'object' &&
        [r.her, r.him, r.mark, r.date, r.tested].every(s => typeof s === 'string' && s.length > 0) &&
        typeof r.mine === 'boolean' && typeof r.informed === 'boolean' && Number.isSafeInteger(r.term)) : [],
      fathers: Array.isArray(data.fathers) ? data.fathers.filter(one => Array.isArray(one) && one.length === 2 && one.every(v => typeof v === 'string')) : [],
      babies,
      record: entries(data.record, (v): v is true => v === true),
      away: Object.fromEntries(Object.entries(entries(data.away, awayFrom)).map(([key, one]) => [key, sinceSaturdays(one)])),
      blamed: entries(data.blamed, blames),
      sat: data.sat && typeof data.sat === 'object' ? { ...(Number.isSafeInteger(data.sat.on) ? { on: data.sat.on } : {}) } : undefined,
      honest: data.honest === true ? true : undefined,
      learned: Number.isSafeInteger(data.learned) && carries ? data.learned : undefined,
      appointment: data.appointment === true && carries ? true : undefined,
      asking: (data.asking === 'register' || data.asking === 'end') && carries ? data.asking : undefined,
      visitFor: data.visitFor === 'end' || data.visitFor === 'checkup' ? data.visitFor : undefined,
      closing: Array.isArray(data.closing) ? data.closing.filter((v): v is string => typeof v === 'string') : [],
      test: data.test && Number.isSafeInteger(data.test.date) && typeof data.test.positive === 'boolean'
        ? { date: data.test.date, positive: data.test.positive } : undefined,
      known: data.known === true && Object.hasOwn(pregnancies, '@reader') ? true : undefined,
      dose: Number.isSafeInteger(data.dose) ? data.dose : undefined,
      notice: data.notice === 'positive' || data.notice === 'negative' || data.notice === 'dose' ? data.notice : undefined,
      risk: Number.isSafeInteger(data.risk) ? data.risk : undefined,
      visit: Number.isSafeInteger(data.visit) ? data.visit : undefined,
      seenOn: Number.isSafeInteger(data.seenOn) ? data.seenOn : undefined,
      cold: Array.isArray(data.cold) && data.cold.length === 2 && data.cold.every(Number.isSafeInteger) ? data.cold : undefined,
      home: told(data.home) ? { who: data.home.who, lines: data.home.lines, ...(data.home.off === true ? { off: true as const } : {}), ...(Array.isArray(data.home.kept) ? { kept: data.home.kept.filter(told) } : {}) } : undefined,
      finals: data.finals === true ? true : undefined,
      habit: isHabit(data.habit) ? data.habit : 'ask',
      classic: data.classic === 1 || data.classic === 2 ? data.classic : 0,
      premium: data.premium === 1 || data.premium === 2 ? data.premium : 0,
      stock: entries(data.stock, validStock),
      nightSlot: typeof data.nightSlot === 'string' ? data.nightSlot : undefined,
      gifts: giftsOf(data.gifts),
      outcomes: entries(data.outcomes, outcome),
      slot: typeof data.slot === 'string' ? data.slot : undefined,
      until: Number.isSafeInteger(data.until) ? data.until : undefined,
      reminded: Number.isSafeInteger(data.reminded) ? data.reminded : undefined,
      pills: entries(data.pills, (v): v is boolean => typeof v === 'boolean'),
      sharedPills: entries(data.sharedPills, (v): v is true => v === true),
      pillsFrom: entries(data.pillsFrom, (v): v is number => Number.isSafeInteger(v)),
      pillsSaid: entries(data.pillsSaid, (v): v is number => Number.isSafeInteger(v)),
      pillsWhy: entries(data.pillsWhy, (v): v is string => typeof v === 'string'),
      offset: Number.isInteger(data.offset) ? indexOf(0, data.offset!) : undefined,
      sharedCycles: entries(data.sharedCycles, (v): v is true => v === true),
      overrides: entries(data.overrides, valid),
      disclosed: entries(data.disclosed, valid),
      last: entries(data.last, (v): v is string => typeof v === 'string' && /^\d{1,2}\/\d{1,2}$/.test(v))
    }
  },
  carry: (old, { back }) => {
    const state = overBreak(old)
    return {
    ...state,
    term: state.term + 1,
    chances: state.chances.map(c => ({ ...c, slot: c.slot - 2 * back })),
    // The reader's own waits out the break. Anybody else's goes on through it.
    pregnancies: Object.fromEntries(Object.entries(state.pregnancies).map(([key, p]) =>
      [key, { ...p, since: p.since - back, paused: p.paused + (key === '@reader' ? Math.max(0, back - semesterDays) : 0) }])),
    endings: Object.fromEntries(Object.entries(state.endings).map(([key, e]) => [key, e.on === undefined ? e : { ...e, on: e.on - back }])),
    rumors: Object.fromEntries(Object.entries(state.rumors).map(([key, r]) => [key, { ...r, ...(r.out === undefined ? {} : { out: r.out - back }),
      who: Object.fromEntries(Object.entries(r.who).map(([one, k]) => [one, { ...k, on: k.on - back }])) }])),
    // A new semester brings new mornings, and what was missed stands.
    checks: Object.fromEntries(Object.entries(state.checks).map(([key, { next: _next, missed: _missed, ...one }]) => [key, one])),
    babies: Object.fromEntries(Object.entries(state.babies).map(([key, all]) => [key, all.map(({ open: _open, ...one }) => ({ ...one, on: one.on - back, ...(one.seen === undefined ? {} : { seen: one.seen - back }) }))])),
    partings: Object.fromEntries(Object.entries(state.partings).map(([key, { until, ...one }]) => [key, { ...one, ...(typeof one.target === 'number' ? { target: one.target - back } : {}), on: one.on - back, ...(until === undefined ? {} : { until: one.done ? until - back : Math.max(10, until - back) }) }])),
    // A dinner nobody got to have is asked for again.
    families: Object.fromEntries(Object.entries(state.families).map(([key, { on, no: _no, ...one }]) => [key, { ...one, since: one.since - back, ...(on === undefined || !one.result ? {} : { on: on - back }) }])),
    // Theirs goes on through the break, and what comes of it there is done with by the first day.
    couples: Object.fromEntries(Object.entries(state.couples).filter(([, one]) => !one.over).map(([key, { say: _say, hearing, trial: _trial, verdict, ...one }]) => [key, {
      ...one, on: one.on - back, ...(Number.isInteger(one.disclosedOn) ? { disclosedOn: one.disclosedOn! - back } : {}), ...(one.since === undefined ? {} : { since: one.since - back }), ...(one.out === undefined ? {} : { out: one.out - back }), ...(verdict ? { verdict, hearing: hearing! - back } : {}) }])),
    near: {},
    // The office starts over with the semester, but for whom it has told to leave.
    cases: Object.fromEntries(Object.entries(state.cases).filter(([, one]) => one.verdict).map(([key, one]) =>
      [key, { ...one, until: one.until - back, hearing: one.hearing! - back, letters: one.letters.map(l => ({ ...l, on: l.on - back })) }])),
    // Nobody counts the Saturdays of a break.
    away: Object.fromEntries(Object.entries(state.away).map(([key, { misses: _misses, word: _word, asked: _asked, met: _met, stood: _stood, check, ...one }]) => [key, { ...one, last: one.last - back, ...(check === undefined ? {} : { check: check - back }), ...(one.left === undefined ? {} : { left: one.left - back }) }])),
    blamed: Object.fromEntries(Object.entries(state.blamed).map(([key, one]) => [key, { ...one, on: one.on - back }])),
    sat: state.sat && {},
    fate: undefined,
    home: undefined,
    finals: undefined,
    held: {},
    fresh: {},
    rewrites: {},
    texted: {},
    test: state.test && { ...state.test, date: state.test.date - back },
    dose: state.dose === undefined ? undefined : state.dose - 2 * back,
    risk: state.risk === undefined ? undefined : state.risk - Math.min(back, semesterDays),
    visit: undefined,
    visitFor: undefined,
    asking: undefined,
    seenOn: undefined,
    cold: undefined,
    slot: undefined,
    nightSlot: undefined,
    until: state.until !== undefined && state.until > back ? state.until - back : undefined,
    reminded: undefined,
    pillsFrom: Object.fromEntries(Object.entries(state.pillsFrom).map(([key, on]) => [key, on - back])),
    pillsSaid: Object.fromEntries(Object.entries(state.pillsSaid).map(([key, on]) => [key, on - back])),
    offset: state.offset === undefined ? undefined : indexOf(back, state.offset)
    }
  }
})

export function currentPreference(character: Character): Preference {
  const { overrides } = relationships.read()
  return Object.hasOwn(overrides, character.charId) ? overrides[character.charId] : baseline(character)
}

// Phase 2C overrides already required a verified NPC statement.
export function knownPreference(character: Character, state = relationships.read()): Preference | undefined {
  const key = character.charId
  if (Object.hasOwn(state.overrides, key)) return state.overrides[key]
  if (Object.hasOwn(state.disclosed, key) && state.disclosed[key] === baseline(character)) return state.disclosed[key]
  return undefined
}

export function disclose(character: Character, choice: Preference): void {
  const key = character.charId
  if (knownPreference(character) === choice) return
  if (currentPreference(character) !== choice) return changePreference(key, choice)
  const state = relationships.read()
  relationships.set({ ...state, disclosed: { ...state.disclosed, [key]: choice } })
}

export function changePreference(charId: string, choice: Preference | null): void {
  if (!charId || charId === '__proto__' || (choice !== null && !valid(choice))) return
  const overrides = { ...relationships.read().overrides }
  if (choice === null) delete overrides[charId]
  else overrides[charId] = choice
  relationships.set({ ...relationships.read(), overrides })
}

export function initializeCycle(): void {
  const { playthroughId, readerPronouns } = gameFacts()
  const state = relationships.read()
  if (state.offset === undefined && playthroughId && readerGenderOf(readerPronouns) === 'female') {
    relationships.set({ ...state, offset: playerOffset(playthroughId) })
  }
}

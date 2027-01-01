import { addMemory, character, characterInfo, clock, gameFacts, leaveCampus, modIsOn, readerCommitment, readerSick, scene, startStagedScene, type RelaxRow, type SlotReport, type SlotSettled } from '@vx/modkit/renderer'
import { registerPhotoRule, seededRand, type Character, type PhotoAsk, type PhotoRule, type SceneLine, type Season, type StructuredRequest } from '@vx/modkit/shared'
import { reader, slotOf } from './conception'
import { birthCosts, examRoom, hospital, waitingRoom } from './hospital'
import { longDate, midterms } from './letters'
import { id } from './mod'
import { knownSex, sexOf } from './sex'
import { turnsIn } from './pace'
import { taken } from './family'
import { adoptionTarget, bond, childAs, growth } from './kin'
import { relationships, type Baby, type BabyLook, type State } from './preferences'
import { stage } from './stage'

/** The day a baby comes: her text, getting to the hospital in time or not, and what is kept of it. The birth itself is never shown. */

/** Days from the start of a pregnancy to its due date, and how many either way the baby may come. */
export const term = 266
const spread = 5
/** One in this many comes fast, and leaves the reader the one landing to go. */
const fastOne = 4
/** Half-days after it in which the reader can still come to the hospital. */
const lateSlots = 2
/** Days she then keeps to herself and the baby. */
const rest = 4
const finals = [112, 116] as const

const has = (record: object, key: string) => Object.hasOwn(record, key)
const nameOf = (charId: string) => character(charId)?.firstName ?? 'Somebody'
const dayOf = (slot: number) => Math.floor(slot / 2)
const nowSlot = () => { const now = clock(); return now ? slotOf(now.date, now.time) : undefined }

/** The latest baby she has with the reader. */
export const babyOf = (charId: string, state: State = relationships.read()): Baby | undefined => has(state.babies, charId) ? state.babies[charId].at(-1) : undefined

export type Labor = { start: number; end: number; fast: boolean }
/** When it starts and by when the baby is there, in half-days. It belongs to the pregnancy, so no reload moves it. */
export function laborOf(charId: string, state: State): Labor | undefined {
  if (charId === reader || !has(state.pregnancies, charId)) return undefined
  const { since, paused, mark } = state.pregnancies[charId]
  const rand = seededRand(`${id}:birth:v1:${gameFacts().playthroughId}:${charId}:${mark ?? since}`)
  const day = since + paused + term - spread + Math.floor(rand() * (2 * spread + 1))
  const start = slotOf(day, rand() < 0.5 ? 0 : 1)
  const fast = rand() < 1 / fastOne
  return { start, end: start + (fast ? 0 : 1), fast }
}

const hairs = ['black', 'dark brown', 'brown', 'blonde']
const eyes = ['brown', 'blue', 'green', 'grey']
/** A colour among her looks: "light_brown_hair" is "light brown". */
const colourOf = (charId: string, part: 'hair' | 'eyes') => character(charId)?.baseAppearance?.map(tag =>
  new RegExp(`^((?:(?:light|dark|pale|platinum)[ _])?(?:black|brown|blonde|red|white|grey|silver|orange|pink|blue|purple|green|aqua|yellow))[ _]${part}$`).exec(tag)?.[1].replace(/_/g, ' ')).find(Boolean)
/** How the baby she has looks, or the one she is having where it is `unborn`: each half hers or, as the save never says how the reader looks, one of a few. */
function lookOf(charId: string, state: State, unborn = false): BabyLook {
  const baby = unborn ? undefined : babyOf(charId, state)
  if (baby?.look) return baby.look
  const carried = unborn ? state.pregnancies[charId] : undefined
  const rand = seededRand(`${id}:look:v1:${gameFacts().playthroughId}:${charId}:${carried ? carried.mark ?? carried.since : baby?.on}`)
  const pick = (part: 'hair' | 'eyes', others: string[]) => {
    const other = others[Math.floor(rand() * others.length)]
    return (rand() < 0.5 && colourOf(charId, part)) || other
  }
  return { hair: pick('hair', hairs), eyes: pick('eyes', eyes) }
}
const looks = ({ hair, eyes }: BabyLook) => `a wisp of ${hair} hair and ${eyes} eyes`

/** Whether she would have the reader there, and can say so. */
function calls(charId: string, state: State): boolean {
  const info = characterInfo(charId)
  const stand = has(state.away, charId) ? state.away[charId].stand : 'seen'
  return has(state.told, charId) && !taken(charId, state) && (stand === 'heart' || stand === 'seen') && !!info?.nameKnown && info.flags.gaveContactInfo === true && !info.flags.blocked
}

/** Who is in labor in a half-day, and wants the reader there. */
export const inLabor = (slot: number, state: State = relationships.read()): string[] => Object.keys(state.pregnancies).filter(charId => {
  const labor = laborOf(charId, state)
  return !!labor && labor.start <= slot && slot <= labor.end && calls(charId, state)
})
/** Whose baby the reader can still come to see at the hospital. */
const stillThere = (slot: number, state: State): string[] => Object.keys(state.babies).filter(charId => (babyOf(charId, state)?.open ?? -Infinity) >= slot)

/** Whether she is having the baby or resting from it on a day, and out for nobody's Saturday. */
export function atHospital(charId: string, date: number, state: State): boolean {
  const labor = laborOf(charId, state)
  if (labor && date >= dayOf(labor.start) && date <= dayOf(labor.end) + rest) return true
  const baby = babyOf(charId, state)
  return !!baby && date >= baby.on && date <= baby.on + rest
}

/** The days she can be found at the hospital as the half-day `slot` opens, or undefined where the reader has no business there. */
export function hospitalStay(charId: string, slot: number, state: State): NonNullable<NonNullable<Parameters<typeof leaveCampus>[2]['here']>> | undefined {
  const labor = laborOf(charId, state)
  const due = labor && inLabor(slot, state).includes(charId) ? labor : undefined
  if (!due && !stillThere(slot, state).includes(charId)) return undefined
  return { from: dayOf(slot), to: dayOf(slot), elsewhere: true,
    why: `She is at ${hospital}, up the tram line, ${due ? 'where she is having the reader\'s baby right now' : 'where she has just had the reader\'s baby'}.` }
}

type Exam = { classes: Readonly<Record<string, { name: string; kind?: string }>>; playerSchedule?: Readonly<Record<number, string>> | null; calendar: { season: Season } }
/** The class whose exam the reader has in a half-day. */
export function examIn(slot: number, { classes, playerSchedule, calendar }: Exam): string | undefined {
  const date = dayOf(slot)
  if (!examWeek(date, calendar.season)) return undefined
  const entry = classes[playerSchedule?.[date % 7 * 2 + slot % 2] ?? '']
  return entry && entry.kind !== 'pe' ? entry.name : undefined
}

/** The way there, above whatever else the half-day holds. */
export function birthRow({ date, time }: { date: number; time: number }): RelaxRow[] {
  const slot = slotOf(date, time)
  const state = relationships.read()
  const row = (charId: string, label: string, action: string): RelaxRow => ({
    label, due: 'BABY', opens: true,
    onPick: () => {
      startStagedScene(id, [charId], action, () => { stage.set({ item: null, birth: charId }) }, () => nowSlot() === slot)
        .catch(error => console.warn('[private-affairs] going to the hospital failed:', error))
    }
  })
  return [
    ...inLabor(slot, state).map(charId => row(charId, `Go to ${nameOf(charId)} at the hospital`, `I take the first tram out to ${hospital} to be with ${nameOf(charId)} while our baby is born.`)),
    ...stillThere(slot, state).map(charId => row(charId, `Meet your baby at ${hospital}`, `I take the tram out to ${hospital} to see ${nameOf(charId)} and meet our baby.`))
  ]
}

/** How one pregnancy or late visit stands once the half-day `slot` is over, `cast` being who the reader spent it with. */
type Turn = { charId: string; how: 'there' | 'missed' | 'away' | 'late' | 'never' }
export function turns(slot: number, cast: readonly string[], state: State): Turn[] {
  const born = Object.keys(state.pregnancies).flatMap((charId): Turn[] => {
    const labor = laborOf(charId, state)
    if (!labor || slot < labor.start) return []
    if (cast.includes(charId)) return [{ charId, how: 'there' }]
    return slot < labor.end ? [] : [{ charId, how: calls(charId, state) ? 'missed' : 'away' }]
  })
  const visits = Object.keys(state.babies).flatMap((charId): Turn[] => {
    const open = babyOf(charId, state)?.open
    return open === undefined ? [] : cast.includes(charId) ? [{ charId, how: 'late' }] : slot >= open ? [{ charId, how: 'never' }] : []
  })
  return [...born, ...visits]
}

const nameField = 'privateAffairsBabyName'
/** A name as it is kept, or undefined where it is none. */
export function properName(typed: string): string | undefined {
  const text = typed.trim().replace(/\s+/g, ' ')
  return /^\p{L}[\p{L}\p{M}'’. -]{0,29}$/u.test(text) ? text[0].toLocaleUpperCase() + text.slice(1) : undefined
}
/** The name a reply gives, where it gives one. */
function told(reply: object | null | undefined): Pick<Baby, 'name'> {
  const { [nameField]: raw } = (reply ?? {}) as Record<string, unknown>
  // "the baby" is no name.
  const name = typeof raw === 'string' && !/^\p{Ll}/u.test(raw.trim()) ? properName(raw.replace(/[.!"]+\s*$/, '')) : undefined
  return name ? { name } : {}
}
/** Whose babies are waiting for a name the reader has settled on, once they have met them or read of them. One she had alone she names herself. */
export const unnamed = (state: State): string[] => Object.keys(state.babies).filter(charId => {
  const { kept, knows, came, said, name, adopted } = babyOf(charId, state)!
  return !kept && !adopted && !!knows && (came === 'there' || came === 'late' || !!said) && (came !== 'away' || !name)
})
/** Files the name the reader has settled on. */
export const nameBaby = (charId: string, name: string) => { put(charId, { name, kept: true }) }

const drop = <T>(all: Record<string, T>, key: string) => { const { [key]: _gone, ...others } = all; return others }
function change(charId: string, leaving: Parameters<typeof leaveCampus>[2]) {
  const done = leaveCampus(id, charId, leaving)
  if (!done.ok) console.warn('[private-affairs] the hospital failed:', done.error.message)
}

/** Takes the pregnancy off the save and puts the baby on it. */
function born(charId: string, baby: Baby) {
  const state = relationships.read()
  const away = has(state.away, charId) ? state.away[charId] : undefined
  const look = lookOf(charId, state, true)
  const sex = sexOf(charId, state)
  const { check: _check, ...kept } = away ?? { last: 0 }
  const came = baby.came === 'there' || baby.came === 'break'
  const parting = state.partings[charId]
  const target = adoptionTarget(charId, baby.on, state)
  const chosen = parting?.how === 'adoption' && typeof target === 'string' && (state.pregnancies[charId]?.mark === undefined || (parting.target ?? target) === target)
  relationships.set({
    ...state, pregnancies: drop(state.pregnancies, charId), told: drop(state.told, charId), toldAt: drop(state.toldAt, charId), decisions: drop(state.decisions, charId),
    checkups: drop(state.checkups, charId), visits: drop(state.visits, charId), checks: drop(state.checks, charId), fresh: drop(state.fresh, charId), rumors: drop(state.rumors, charId), endings: drop(state.endings, charId),
    ...(chosen ? { partings: { ...state.partings, [charId]: { ...parting, target: baby.on } } } : {}),
    babies: { ...state.babies, [charId]: [...(has(state.babies, charId) ? state.babies[charId] : []), { ...baby, sex, look, ...(chosen && parting.until === undefined ? { adopted: true as const } : {}) }] },
    ...(away ? { away: { ...state.away, [charId]: { ...kept, ...(came ? { stand: 'heart' as const, misses: 0 } : {}) } } } : {})
  })
  // Whoever has stopped writing still lets the reader know of this, once.
  if (baby.came === 'away' && baby.knows && away) change(charId, { quiet: false })
}
function put(charId: string, more: Partial<Baby>) {
  const state = relationships.read()
  const all = state.babies[charId]
  if (all?.length) relationships.set({ ...state, babies: { ...state.babies, [charId]: [...all.slice(0, -1), { ...all.at(-1)!, ...more }] } })
}

/** Whose baby the end of a scene is asked the name of: whoever has it in this half-day, then one that has none yet. */
const asksAfter = (cast: readonly string[], slot: number, state: State) =>
  cast.find(one => inLabor(slot, state).includes(one)) ?? cast.find(one => { const baby = babyOf(one, state); return !!baby?.knows && !baby.adopted && !baby.name })

/** Files what a half-day came to for everybody whose baby came or was waiting in it. */
export function settleBirths({ before, ledger }: Pick<SlotSettled, 'before' | 'ledger'>) {
  const { date, time, cast } = before
  const slot = slotOf(date, time)
  const named = asksAfter(cast, slot, relationships.read())
  const saidOf = (charId: string) => charId === named ? told(ledger) : {}
  for (const { charId, how } of turns(slot, cast, relationships.read())) {
    const knows = has(relationships.read().told, charId)
    const remember = (type: 'liked' | 'loved' | 'disliked' | 'hated', desc: string) => { addMemory(id, charId, { date, type, desc }) }
    if (how === 'there') {
      const exam = examIn(slot, before)
      born(charId, { on: date, came: 'there', knows: true, ...saidOf(charId) })
      remember('loved', `the reader was at the hospital with her when their baby was born${exam ? `, and gave up the ${exam} exam to be there` : ''}`)
    } else if (how === 'missed') {
      const ill = readerSick(date, time as 0 | 1)
      born(charId, { on: date, came: 'missed', knows: true, open: slot + lateSlots, ...(ill ? { ill: true as const } : {}) })
      if (!ill) remember('disliked', 'the reader was not there when their baby was born, though she had asked them to come')
    } else if (how === 'away') born(charId, { on: date, came: 'away', ...(knows ? { knows: true as const } : {}) })
    else {
      const ill = babyOf(charId)?.ill
      put(charId, { open: undefined, came: how === 'late' ? 'late' : ill ? 'missed' : 'never', ...(how === 'late' && !babyOf(charId)?.name ? saidOf(charId) : {}) })
      if (how === 'late') {
        const { away } = relationships.read()
        if (has(away, charId)) relationships.set({ ...relationships.read(), away: { ...away, [charId]: { ...away[charId], stand: 'heart', misses: 0 } } })
        remember('liked', 'the reader came to the hospital after all, to see her and meet their baby')
      } else if (!ill) remember('hated', 'the reader never came to the hospital to see her or their baby, and left her to pay for it alone')
    }
  }
  for (const charId of cast) {
    const baby = babyOf(charId)
    if (baby && !baby.name) put(charId, saidOf(charId))
  }
}

/** Has every baby that came over a break be there as the game is entered. Nobody missed what they never got to play. */
export function keepBirths(date: number, time: number) {
  const slot = slotOf(date, time)
  for (const charId of Object.keys(relationships.read().pregnancies)) {
    const state = relationships.read()
    const labor = laborOf(charId, state)
    if (!labor || labor.end >= slot) continue
    const knows = has(state.told, charId)
    const wanted = calls(charId, state)
    born(charId, { on: dayOf(labor.end), came: wanted ? 'break' : 'away', ...(knows ? { knows: true } : {}) })
  }
}

const asBaby = (baby: Pick<Baby, 'name' | 'sex'>, days = 0) => childAs(baby, days)
/** A child stays small enough for pictures until its first birthday. */
const small = ({ on }: Baby, date: number) => date - on < 365
const asksName = 'she wants it from the reader, and asks. She may tease them about an idea or love it at once, but neither she nor anybody else picks one for them, or suggests one unless the reader asks.'
/** What she adds where there is none. */
const nameless = ({ name }: Pick<Baby, 'name'>) => name ? '' : ' It has no name yet: that is for the reader to choose, and she tells them she is waiting for it'
const examWeek = (date: number, season: Season) => [finals, midterms[season]].some(([from, to]) => date >= from && date <= to)
const examNote = (slot: number) => {
  const has = examWeek(dayOf(slot), clock()?.season ?? 'spring') ? readerCommitment(dayOf(slot), (slot % 2) as 0 | 1) : null
  return has?.kind === 'class' ? `. It is exam week, and the reader has ${has.name} at this very time: she knows, and has an opinion on it that is all her own` : ''
}

/** `labor` is a text from before the baby is there, `photo` one that may come with its first picture, `ward` one she writes from her bed there, and `names` one in which she names it herself. */
type Text = { charId: string; about: string; labor?: true; photo?: true; ward?: true; names?: true }
/** Whoever texts about it as the half-day opens. The words are written while the one before is being settled. */
export function birthTexts(date: number, time: number, ledger: object | null = null): Text[] {
  const slot = slotOf(date, time)
  const state = relationships.read()
  const now = nowSlot()
  // What the scene being closed will have come to.
  const over = now !== undefined && now === slot - 1 ? turns(now, scene()?.cast ?? [], state) : []
  const settled = new Set(over.map(({ charId }) => charId))
  const at = (charId: string): Text[] => {
    const labor = laborOf(charId, state)!
    const where = `She is at ${hospital}, up the tram line`
    return [{ charId, labor: true, about: labor.start === slot
      ? `the baby, which is coming now. ${where}, and wants the reader there. ${labor.fast ? 'It is going very fast: the doctor says the baby will not wait, and only somebody who drops everything and comes right now will be there for it' : 'The doctor says it will be hours yet, so there is time, but not all day'}${examNote(slot)}`
      : `the baby, which is not there yet but will be soon. ${where}. She has written once already and the reader has not come, and this is the last moment to${examNote(slot)}` }]
  }
  const missed = (baby: Pick<Baby, 'name' | 'sex'>, ill?: boolean, home = false) => `the baby, ${asBaby(baby)}, which was born without the reader. ${ill ? 'She knows they are ill and holds nothing against them' : 'She had asked them to come, and lets them know what that was like in her own way'}. She says that it is a ${baby.sex ?? 'healthy baby'} and that the two are ${home ? 'home by now' : `still at ${hospital} until tomorrow`}.${nameless(baby)}`
  const there = (baby: Pick<Baby, 'name' | 'sex' | 'on'>): string => {
    const home = date > baby.on + 1
    return `the baby, ${asBaby(baby)}, which the reader was there for. ${home ? 'She is home with it now' : `The reader had to go back to campus, and the two are still at ${hospital}: it is quiet now, and she cannot stop looking at it`}.${nameless(baby)}`
  }
  return [
    ...inLabor(slot, state).filter(charId => !settled.has(charId)).flatMap(at),
    ...over.filter(({ how }) => how === 'missed').map(({ charId }): Text => ({ charId, photo: true, ward: true, about: missed({ sex: sexOf(charId, state) }, readerSick(dayOf(slot - 1), ((slot - 1) % 2) as 0 | 1)) })),
    ...over.filter(({ how }) => how === 'there').map(({ charId }): Text => ({ charId, photo: true, ward: true, about: there({ on: dayOf(slot - 1), sex: sexOf(charId, state), ...told(ledger) }) })),
    ...Object.keys(state.babies).flatMap((charId): Text[] => {
      const baby = babyOf(charId, state)!
      if (baby.said || !baby.knows || settled.has(charId)) return []
      if (baby.adopted) return [{ charId, about: `the baby, which has been born. She lets the reader know this once: it is a ${baby.sex ?? 'healthy baby'}, all went well, and it is with the family now who had longed for it. She is ${state.partings[charId]?.now ?? 'doing all right'}, and wants nothing from them` }]
      return [{ charId, ...(baby.came === 'away' ? { names: true as const } : { photo: true as const, ...(inWard(baby, date) ? { ward: true as const } : {}) }), about: baby.came === 'there' ? there(baby)
        : baby.came === 'break' ? `the baby, ${asBaby(baby)}, born over the break on ${longDate(((baby.on % 7) + 7) % 7, clock()?.season ?? 'spring').split(',')[0]} with the reader beside her, and how the two have been since.${nameless(baby)}`
        : baby.came === 'away' ? `the baby, which has been born. She lets the reader know this once, as it is theirs too, and wants nothing from them. She says that it is a ${baby.sex ?? 'healthy baby'} and what she has named it`
        : baby.came === 'late' ? `being home with the baby, ${asBaby(baby)}, now that the reader has met it.${nameless(baby)}`
        : missed(baby, baby.ill, baby.open === undefined || slot > baby.open) }]
    })
  ]
}

export const birthFields = { [nameField]: { type: 'string', description: 'Empty for anybody whose entry has no rule for it.' } }
/** Whether she is still in the ward with it: the day it was born and the one after. */
const inWard = ({ on, came }: Baby, date: number) => came !== 'break' && date <= on + 1
/** What she looks like there, over the everyday clothes a picture from right now would have her in. */
const wardRule = (name: string) => `Right now ${name} is in the maternity ward, sitting up in bed in a hospital gown, worn out, with her hair undone and no make-up. A picture from now shows her like that, whatever else is said of what she is wearing: "photoPrompt" says "a hospital gown" and names no other clothes.`
/** What a picture of the baby is and is not, `first` being the one that comes with the news of it. */
const pictureRule = (name: string, first = false) => `${first ? `This time ${name} does attach a picture where PHOTOS lets ${name}: the first one of the baby, from right now` : `Where PHOTOS lets ${name} attach a picture, it can also be one of the baby, if the reader asks for it or the talk is about it`}, which is the one exception to nobody else being in it. It is of the two of them, or of the baby by itself: then ${name} is not in it and "photoPrompt" opens with "The baby alone:". Either is an ordinary picture, "photoTier" "everyday": ${name} fully dressed and sitting or standing, never lying down, the baby dressed or wrapped in a blanket, never bathed, changed or fed. "photoPrompt" calls it "the baby" and leaves out its hair and eyes.`
/** What her entry in the opening is told. */
export function birthRules({ charId, labor, photo, ward, names }: Text): string[] {
  return labor ? [`  ${nameOf(charId)} writes between two contractions: short, and unlike her usual texts. The baby is not born in these texts, and nobody says yet ${knownSex(charId) ? 'what it will be called' : 'whether it is a boy or a girl'}. No photo comes with them.`]
    : [photo && modIsOn('photo-feature') ? `  ${ward ? `${wardRule(nameOf(charId))} ` : ''}${pictureRule(nameOf(charId), true)}` : '  No photo comes with these texts.', ...(names ? [`  For ${nameField}, write the first name alone that she says in her texts she has given the baby, and an empty string if she says none.`] : [])]
}

/** Files that she has said it, and what she called the baby. */
export function saidBirth(charId: string, reply: object): boolean {
  const baby = babyOf(charId)
  if (!baby || baby.said || !baby.knows) return false
  const said = told(reply)
  put(charId, { said: true, ...(baby.name || baby.came !== 'away' ? {} : said) })
  if (baby.came === 'away' && has(relationships.read().away, charId)) change(charId, { quiet: true })
  return true
}

/** What the scene at the hospital is told, in place of everything else about her. */
export function birthLines(cast: readonly string[], date: number, time: number, exams?: Exam): string[] | undefined {
  const slot = slotOf(date, time)
  const state = relationships.read()
  const charId = cast.find(one => laborOf(one, state) && inLabor(slot, state).includes(one)) ?? cast.find(one => stillThere(slot, state).includes(one))
  if (charId === undefined) return undefined
  const name = nameOf(charId)
  const others = cast.filter(one => one !== charId).map(nameOf).join(' and ')
  const labor = laborOf(charId, state)
  const where = `This scene is in the maternity ward of ${hospital}, up the tram line from Veridan: the waiting room on the ${waitingRoom.name} background and ${name}'s room on ${examRoom.name}. ${others ? `${others} waits outside until ${name} asks for company. ` : ''}Midwives and doctors have no character key, so narration tells what they do and quotes what they say. Nobody from campus is run into.`
  const child = `The baby is a newborn with ${looks(lookOf(charId, state, !!labor))}: it sleeps, blinks, holds on to a finger and makes small noises, wrapped in a blanket. Nothing in this scene is sexual or suggestive, and nobody flirts.`
  const arrival = turnsIn() ? [] : [`This first reply only brings them together: the reader gets off the tram, asks for ${name} at the front desk and is shown to her room. It ends soon after the two see each other, on something for the reader to answer.`]
  const bill = `Late in the scene, once the talk turns to going home and never in the middle of a tender moment, somebody from the front desk brings the reader the bill for the birth: $${birthCosts.toLocaleString('en-US')}, her check-ups included. It comes once, the reader pays it there and then, on credit if need be, and nobody is turned away over money. ${name} has a word to say on it that is all her own.`
  if (!labor) {
    const baby = babyOf(charId, state)!
    return [where, ...arrival, `${name} had the reader's baby here, ${asBaby(baby)}, and the reader was not there for it${baby.ill ? ', being ill, which she understands' : ', though she had asked them to come'}. Now they have come after all. She is worn out and so full of the baby that it is hard to stay angry, but she says what it was like without them. She lets the reader hold the baby.${baby.name ? '' : ` It has no name yet: ${asksName}`} ${child}`, bill]
  }
  const exam = exams && examIn(slot, exams)
  const late = slot > labor.start
  return [where, ...arrival,
    `${name} is having the reader's baby. ${late ? 'She has been in labor for hours, and the reader only just makes it' : labor.fast ? 'It is going fast' : 'It has hours to go, and the waiting is long'}. First the two of them are together in her room: she is scared, brave, furious or funny as she really would be, and what the reader says and does matters to her. Stay with that for a few replies, without anything medical or graphic.`,
    'The birth itself is never shown or described. Once its time has come, a single line of narration passes over it, and the scene goes on in the quiet after: both are well, and the baby lies in her arms. '
      + `It is a ${sexOf(charId, state)}, ${knownSex(charId, state) ? 'as the two have known for a while' : state.pregnancies[charId].seen === 'hers' ? 'which she has known since a check-up and the reader learns only now' : 'which nobody knew until this moment'}. The baby has no name yet: ${asksName} The scene does not end before the reader has had the chance to answer.`,
    `${child} Everybody is healthy, and nothing goes wrong.`,
    bill,
    ...(exam ? [`The reader has the ${exam} exam at this very time and has let it go to be here. ${name} knows, and it means something to her.`] : [])]
}

/** Asks the end of a scene with her what the reader has named the baby, until it has a name. */
export function askBirth(request: StructuredRequest): StructuredRequest {
  const now = nowSlot()
  const view = scene()
  const { properties, required } = request.schema.schema
  if (now === undefined || !view || view.created || view.replay || !properties || typeof properties !== 'object' || !Array.isArray(required)) return request
  const state = relationships.read()
  const charId = asksAfter(view.cast, now, state)
  return charId === undefined ? request : { ...request, user: `${request.user}\nFor ${nameField}, write the first name alone that the reader has given ${nameOf(charId)}'s baby in SCENE SO FAR, in the reader's own words or by agreeing to one. Write an empty string if the reader has not, whatever anybody else calls it.`,
    schema: { ...request.schema, schema: { ...request.schema.schema, properties: { ...properties, ...birthFields }, required: [...required, nameField] } } }
}

const status = (text: string, polarity?: 'positive' | 'negative'): SceneLine => ({ speaker: '', text, status: { marks: [], ...(polarity ? { polarity } : {}) } })
/** What the report of the half-day says of it. */
export function birthReport({ before, ledger }: SlotReport): SceneLine[] {
  if (before.replaying || before.createdScene) return []
  const { name } = told(ledger)
  return turns(slotOf(before.date, before.time), before.cast, relationships.read()).flatMap(({ charId, how }) => {
    const her = nameOf(charId)
    if (how === 'there') return [status(`${her} had a baby ${sexOf(charId, relationships.read())}` + `${name ? ` named ${name}` : ''}. You’re a parent now, and you were there for it.`, 'positive')]
    return how === 'late' ? [status(`You met your baby${babyOf(charId)?.name ?? name ? `, ${babyOf(charId)?.name ?? name}` : ''}.`, 'positive')] : []
  })
}

/** What an opening is told while she is in labor, or right after the reader was with her. */
export function birthBlock(date: number, time: number, texting: readonly string[]): string {
  const slot = slotOf(date, time)
  const state = relationships.read()
  const now = nowSlot()
  const over = now !== undefined && now === slot - 1 ? turns(now, scene()?.cast ?? [], state) : []
  const labor = inLabor(slot, state).filter(charId => !over.some(one => one.charId === charId))
  const came = over.filter(({ how }) => how === 'there' || how === 'late')
  const other = labor.filter(charId => texting.includes(charId))
  return (labor.length ? `IN LABOR\n${labor.map(nameOf).join(' and ')} ${labor.length > 1 ? 'are' : 'is'} at ${hospital}, having the reader's baby. The reader is not there. The narration may touch on it in a line, never says that the baby is born and leaves it to the reader whether they go. ${other.length ? `${other.map(nameOf).join(' and ')} texts about nothing but that. ` : ''}No post and nobody else's text mentions it.\n\n` : '')
    + (came.length ? `BACK FROM THE HOSPITAL\nThe reader has been at ${hospital} with ${came.map(({ charId }) => nameOf(charId)).join(' and ')} and their newborn baby, and has taken the tram back to campus. The narration has them on their own, with that still on their mind. No post and nobody else's text mentions it.\n\n` : '')
}

const old = (days: number) => days < 1 ? 'today' : days < 14 ? `${days} ${days === 1 ? 'day' : 'days'} ago` : days < 70 ? `${Math.floor(days / 7)} weeks ago` : days < 365 ? `${Math.min(11, Math.floor(days / 30))} months ago` : `${Math.floor(days / 365)} ${days < 730 ? 'year' : 'years'} ago`
/** How old a baby is, as the reader's page has it. */
export const ageOf = (on: number, date: number) => old(Math.max(0, date - on)).replace(' ago', ' old').replace('today', 'Newborn')

const stood: Record<Baby['came'], string> = {
  there: 'The reader was there when it was born.', break: 'It was born over the break, with the reader there.', late: 'The reader missed the birth and came to the hospital after.',
  missed: 'The reader was not there when it was born.', never: 'The reader never came to the hospital, and she has not forgotten it.', away: 'The reader was not there when it was born, and she had not asked them to be.'
}
/** What a scene or a text with her is told of the baby she has, or is having. */
export function babyLines(npc: Character, date: number, time: number, where: 'scene' | 'group' | 'dm', text = ''): string[] {
  const state = relationships.read()
  const name = npc.firstName
  if (where === 'dm' && inLabor(slotOf(date, time), state).includes(npc.charId)) {
    return [`${name} is at ${hospital} in labor with the reader's baby at this very moment, and wants the reader to come. She writes between two contractions: short, and unlike her usual texts. The baby is not born in this chat. ${name} sends no photo.`]
  }
  const baby = babyOf(npc.charId, state)
  if (!baby) return []
  if (!baby.knows && where === 'group') return mentionsChild(text, state.babies[npc.charId])
    ? [`${name} keeps this private and deflects without confirming or denying anything.`] : []
  if (baby.adopted) return baby.knows ? [`${name} had a baby with the reader, which has grown up with another family since soon after its birth. The two both know it. She does not bring it up, and does not regret it.`] : []
  if (!baby.knows) return [`${name} had a baby ${old(date - baby.on)}, and the reader is the father, which the reader does not know. She keeps it to herself unless they ask her directly.`]
  const pictures = /\b(?:photos?|pics?|pictures?|selfies?|snapshots?|images?|videos?|show me|let me see)\b/i.test(text)
    || mentionsChild(text, state.babies[npc.charId])
  return [`${name} has ${asBaby(baby, date - baby.on)} with the reader, born ${old(date - baby.on)} and ${inWard(baby, date) ? `with her in the maternity ward of ${hospital}, where the two stay another night at most` : 'living with her'}. It has ${small(baby, date) ? looks(lookOf(npc.charId, state)) : (({ hair, eyes }) => `${hair} hair and ${eyes} eyes`)(lookOf(npc.charId, state))}.${baby.name || baby.came === 'away' ? '' : ` It has no name yet: that is the reader's to give, and ${name} never makes one up or says it has one, unless the reader has just named it.`} ${stood[baby.came]} ${where === 'group' ? 'Nobody here brings it up unless they plainly know of it already. ' : ''}${growth(npc.charId, baby, date)}${bond(baby, date)} It is looked after somewhere else, and not mentioned, whenever anything intimate is about to happen or does.`,
    ...(where === 'dm' && modIsOn('photo-feature') && small(baby, date) ? [...(inWard(baby, date) ? [wardRule(name)] : []), pictures ? pictureRule(name) : 'No picture of the baby.'] : [])]
}

/** Words that put a baby in a picture, and the ones that only sound like it. */
const babyWords = /\b(?:bab(?:y|ies)(?![- ]?(?:blue|pink|doll|tee|hair|oil|powder|shower|bump|clothes|onesies?|bottle|shoes|monitor|face|animals?)\b)|newborn|infant|toddler|swaddl\w*|(?:her|his|their|our|your|the) (?:little |newborn |tiny )*(?:son|daughter))\b/i

const childWords = /\b(?:kids?|child(?:ren)?|toddlers?|little (?:one|boy|girl)|son|daughter)\b/i
function named(text: string, kid: Baby) {
  if (!kid.knows || !kid.name?.trim()) return false
  const literal = kid.name.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  return new RegExp('(?<![\\p{L}\\p{N}_])' + literal + '(?![\\p{L}\\p{N}_])', 'iu').test(text)
}
function mentionsChild(text: string, children: Baby[] = []) {
  return babyWords.test(text) || childWords.test(text) || children.some(kid => named(text, kid))
}
const alone = /^\W*(?:the |a )?(?:\w+ )?baby (?:alone|by (?:itself|himself|herself))\b/i
const asleep = /\b(?:asleep|sleep\w*|napping|(?:eyes|lids) (?:\w+ )?(?:closed|shut)|closed eyes)\b/i

/** What the pictures Photo Feature draws keep to: none of a day at the hospital, and a baby only in its own mother's texts, always an everyday one. */
export function photoRule(ask: PhotoAsk): PhotoRule | undefined {
  const state = relationships.read()
  if (ask.spot === 'scene') return ask.cast.some(charId => atHospital(charId, ask.date, state)) ? 'none' : undefined
  const now = nowSlot()
  if (ask.spot === 'text' && now !== undefined && inLabor(now, state).includes(ask.charId)) return 'none'
  if (!Object.keys(state.babies).length) return undefined
  const shown = babyOf(ask.charId, state)
  const children = state.babies[ask.charId] ?? []
  if (!mentionsChild(ask.caption, children)) return undefined
  if (ask.spot === 'post' || !shown?.knows || shown.adopted || !small(shown, clock()?.date ?? 0)
    || children.some(kid => kid !== shown && named(ask.caption, kid))) return 'none'
  const look = lookOf(ask.charId, state)
  return { with: alone.test(ask.caption) ? 'child' : 'family', look: `The baby has a wisp of ${look.hair} hair${asleep.test(ask.caption) ? '' : ` and ${look.eyes} eyes`}.` }
}
registerPhotoRule(id, photoRule)

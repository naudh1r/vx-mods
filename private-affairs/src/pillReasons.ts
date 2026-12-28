import { clock, gameFacts } from '@vx/modkit/renderer'
import { affectionFor, dispositionOf, genderOf, seededRand, type Character, type CharInfo } from '@vx/modkit/shared'
import { indexOf, npcDelayOf } from './cycle'
import { dayOf } from './dates'
import { id } from './mod'
import { npcPills, pillField } from './pills'
import { relationships, type State } from './preferences'

/** Why somebody takes the pill, and what has them think of starting or stopping. The save alone decides that they do; what comes of it is the scene's. */

type Reason = { label: string; text: string }
const reasons = {
  cramps: { label: 'For her cramps', text: 'for painful periods' },
  skin: { label: 'For her skin', text: 'for her skin' },
  irregular: { label: 'For irregular periods', text: 'for irregular periods' },
  careful: { label: 'To be on the safe side', text: 'as she would rather not leave it to chance' },
  scare: { label: 'After a scare', text: 'after a scare' },
  habit: { label: 'Started with an ex', text: 'since an earlier relationship, and just kept going' },
  serious: { label: 'You two got serious', text: 'since things got serious with the reader' },
  sideEffects: { label: 'Side effects', text: 'because of how they made her feel' },
  hassle: { label: 'Tired of taking one every day', text: 'tired of taking one every day' },
  noNeed: { label: 'No need for them right now', text: 'having no need for them' },
  curious: { label: 'To see how she feels without them', text: 'to see how she feels without them' },
  baby: { label: 'She wants a baby', text: 'as she wants a baby' },
  asked: { label: 'You asked her to', text: 'as the reader asked her to' }
} satisfies Record<string, Reason>
type Key = keyof typeof reasons
const isKey = (v: unknown): v is Key => typeof v === 'string' && Object.hasOwn(reasons, v)

export const reasonKeys = Object.keys(reasons)
export const reasonLabel = (key: string | undefined): string | undefined => isKey(key) ? reasons[key].label : undefined

const against: readonly Key[] = ['sideEffects', 'hassle', 'noNeed', 'curious', 'baby']
/** Whether a reason is one for what she does: `asked` goes either way. */
export const fits = (key: string, taking: boolean): boolean => key === 'asked' || (isKey(key) && against.includes(key) !== taking)

const usual: readonly Key[] = ['cramps', 'skin', 'irregular', 'careful', 'scare', 'habit']

const rollOf = (npc: Character, what: string) => seededRand(`${id}:pillturn:v1:${gameFacts().playthroughId}:${npc.charId}:${what}`)()
const pick = <T,>(from: readonly T[], roll: number) => from[Math.floor(roll * from.length)]

/** What is told of her reason once pills are the subject: the one she has given, or the one she has always had. */
export function whyLine(npc: Character): string[] {
  if (genderOf(npc) !== 'female' || !gameFacts().playthroughId) return []
  const { pillsWhy } = relationships.read()
  const said = Object.hasOwn(pillsWhy, npc.charId) ? pillsWhy[npc.charId] : undefined
  const taking = npcPills(npc)
  if (isKey(said)) return [`${npc.firstName} ${taking ? 'takes' : 'does not take'} them ${reasons[said].text}, and has told the reader so.`]
  return taking && !Object.hasOwn(relationships.read().pillsSaid, npc.charId) ? [`${npc.firstName} takes them ${reasons[pick(usual, rollOf(npc, 'why'))].text}. The reader does not know that unless she says it.`] : []
}

/** How often a semester brings her to it by herself, and something that happens does. */
const own = 1 / 3
const byEvent = 1 / 6
/** The days it stays on her mind, and the least she leaves it alone after speaking of it. */
const lasts = 14
const lately = 28

type Turn = { on: number; to: 'start' | 'stop'; because: string }

/** What has her thinking of starting or stopping on `date`, what happened to her coming before what she came to by herself. */
export function turnOf(npc: Character, info: CharInfo | undefined, date: number, state: State = relationships.read()): Turn | undefined {
  const { charId } = npc
  const run = gameFacts().playthroughId
  const now = clock()
  if (!run || !now || !info || genderOf(npc) !== 'female' || Object.hasOwn(state.pregnancies, charId)) return undefined
  const taking = npcPills(npc)
  const { flags } = info
  const last = Object.hasOwn(state.last, charId) ? dayOf(state.last[charId], now) : undefined
  const events: [string, number | undefined, Turn['to'], string][] = []
  for (const [carrier, { who }] of Object.entries(state.rumors)) {
    // What the reader has not been told of stays out of it.
    if (carrier === charId || !Object.hasOwn(state.told, carrier) || !Object.hasOwn(who, charId) || !who[charId].father) continue
    const devoted = dispositionOf(affectionFor(info, date, npc)) === 'devoted'
    events.push([`heard:${carrier}`, who[charId].on, devoted ? 'stop' : 'start', devoted ? 'since hearing that somebody else is having the reader’s baby, she has caught herself wishing it were her' : 'she has heard that the reader got somebody pregnant, and does not want to be next'])
  }
  if (state.outcomes[charId]?.broke) events.push(['broke', last, 'start', 'a condom broke with the reader, and that was a fright'])
  const start = date - indexOf(date, info.moodCycleOffset ?? 0)
  const late = npcDelayOf(run, charId, state.term, start)
  if (flags.hadSex && late >= 3) events.push(['late', start + late, 'start', 'her period came late this month, and that was a fright'])
  if (flags.isLover) events.push(['lovers', info.datingSince, 'start', 'she and the reader are together now'])
  else if (flags.brokenUp) events.push(['over', info.brokeUpOn, 'stop', 'she and the reader broke up, and there seems to be no point in them'])
  const found = events.flatMap(([kind, on, to, because]): Turn[] => on !== undefined && rollOf(npc, `${kind}:${state.term}:${on}`) < byEvent ? [{ on, to, because }] : [])
  if (rollOf(npc, `own:${state.term}`) < own) {
    const recent = last !== undefined && date - last < lately
    const because = pick(taking ? ['lately they have been giving her headaches and bad moods', 'she is tired of remembering one every day', 'she wonders how she would feel without them', ...(recent ? [] : ['she has not needed them in a while'])]
      : ['her cramps have been getting worse', 'a friend of hers had a scare', 'she would like one thing less to worry about'], rollOf(npc, `because:${state.term}`))
    found.push({ on: 7 + Math.floor(rollOf(npc, `day:${state.term}`) * 90), to: taking ? 'stop' : 'start', because })
  }
  const said = Object.hasOwn(state.pillsSaid, charId) ? state.pillsSaid[charId] : undefined
  return found.find(({ on, to }) => date >= on && date < on + lasts && (to === 'stop') === taking && (said === undefined || on >= said + lasts))
}

export function turnLine(npc: Character, info: CharInfo | undefined, date: number): string[] {
  const turn = turnOf(npc, info, date)
  return turn ? [`${npc.firstName} has been thinking about ${turn.to === 'start' ? 'going on' : 'coming off'} the pill: ${turn.because}. She may bring it up once, where it fits, and what she does about it is up to her.`] : []
}

/** The reason a reply has her give the reader, or undefined where it has none. */
export function whySaid(response: object, lines: readonly string[]): string | undefined {
  const row = (response as Record<string, unknown>)[pillField]
  const why = row && typeof row === 'object' ? (row as { reason?: unknown }).reason : undefined
  return isKey(why) && lines.length ? why : undefined
}
/** What a reply is asked of it. */
export const whyRule = 'Set reason to why she takes, starts or stops them, as she herself has told the reader there, and to none where she has not said.'

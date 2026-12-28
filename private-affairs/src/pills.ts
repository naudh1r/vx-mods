import { genderOf, readerGenderOf, seededRand, type Character, type ReaderPronouns } from '@vx/modkit/shared'
import { bunnybotSays, character, gameFacts, rosterIds, type InventoryAction, type SlotSettled } from '@vx/modkit/renderer'
import { id } from './mod'
import { careAction, reader } from './conception'
import { baseline, relationships, type Preference, type State } from './preferences'

export const packDays = 28
const rates: Record<Preference, number> = { pills: .8, flexible: .3, condoms: .1, unprotected: .05 }

export function remaining(date: number, until = relationships.read().until) {
  return until === undefined ? 0 : Math.max(0, Math.min(packDays, until - date))
}

/** How many days a pill takes to start protecting, and how many it still does once stopped. */
export const lag = 3

/** Whether the pill protects `key` on `date`, `taking` it or not: a change of that only counts from its day on. */
function inForce({ pillsFrom }: Pick<State, 'pillsFrom'>, key: string, taking: boolean, date: number): boolean {
  return Object.hasOwn(pillsFrom, key) && date < pillsFrom[key] ? !taking : taking
}

/** What stands once `key` starts or stops on `date`. One taken back before it counted changes nothing. */
export function turned(state: State, key: string, was: boolean, date: number): State['pillsFrom'] {
  const { [key]: _from, ...rest } = state.pillsFrom
  return inForce(state, key, was, date) === !was ? rest : { ...rest, [key]: date + lag }
}

/** Whether the reader's own pills protect them on `date`. */
export const readerCovered = (date: number, state = relationships.read()): boolean => inForce(state, reader, remaining(date, state.until) > 0, date)
/** Whether an NPC's do. */
export const npcCovered = (npc: Character, date: number, state = relationships.read()): boolean => genderOf(npc) === 'female' && inForce(state, npc.charId, npcPills(npc), date)

export const inventoryAction: InventoryAction = {
  offer(item) {
    const { id, date, count } = item
    if (id === 'test' || id === 'emergency') return careAction.offer(item)
    const { playthroughId, readerPronouns } = gameFacts()
    if (id !== 'pills' || count < 1 || !playthroughId || readerGenderOf(readerPronouns) !== 'female' || remaining(date)) return null
    const state = relationships.read()
    return { label: 'Start pack', next: { ...state, until: date + packDays, pillsFrom: turned(state, reader, false, date) } }
  }
}

// Run after the encounter so a refill can never protect the previous evening.
export function advancePills({ before, consumeItem, lateNight }: SlotSettled) {
  if (lateNight || before.time !== 1 || readerGenderOf(before.playerPronouns) !== 'female') return
  const state = relationships.read()
  const tomorrow = before.date + 1
  if (state.until === tomorrow) {
    if (!consumeItem?.('pills', { ...state, until: tomorrow + packDays })) {
      relationships.set({ ...state, until: undefined, pillsFrom: turned(state, reader, true, tomorrow) })
    }
  } else if (state.until === tomorrow + 3 && state.reminded !== state.until) {
    const message = 'Your birth control pack has three days left. Check your spare packs in My Stuff.'
    if (bunnybotSays(id, [message])) relationships.set({ ...relationships.read(), reminded: state.until })
  }
}

export function npcPills(npc: Character, run = gameFacts().playthroughId): boolean {
  if (genderOf(npc) !== 'female' || !run) return false
  const { pills } = relationships.read()
  if (Object.hasOwn(pills, npc.charId)) return pills[npc.charId]
  return seededRand(`${id}:pills:v1:${run}:${npc.charId}`)() < rates[baseline(npc)]
}

// Freeze initial choices independently of later changes to preferences.
export function initializePills() {
  const run = gameFacts().playthroughId
  if (!run) return
  const state = relationships.read()
  const pills = { ...state.pills }
  let changed = false
  for (const key of rosterIds({ alumni: true })) {
    if (Object.hasOwn(pills, key)) continue
    const npc = character(key)
    if (!npc || genderOf(npc) !== 'female') continue
    pills[key] = npcPills(npc, run)
    changed = true
  }
  if (changed) relationships.set({ ...state, pills })
}

/** How things stand with somebody's pills, a change of the last few days included. */
function pillFact(who: string, taking: boolean, covered: boolean, key: string, date: number): string {
  if (taking === covered) return `${who} is ${taking ? '' : 'not '}taking birth control pills`
  const days = relationships.read().pillsFrom[key] - date
  const left = `${days} more day${days === 1 ? '' : 's'}`
  return taking ? `${who} has just started birth control pills, which do not protect for ${left}` : `${who} has just stopped taking birth control pills, which still protect for ${left}`
}

export function pillContext(npc: Character, date: number, pronouns: ReaderPronouns) {
  const facts: string[] = []
  if (genderOf(npc) === 'female') facts.push(pillFact(npc.firstName, npcPills(npc), npcCovered(npc, date), npc.charId, date))
  if (readerGenderOf(pronouns) === 'female') facts.push(pillFact('the reader', remaining(date) > 0, readerCovered(date), reader, date))
  return facts.length
    ? `Private game state: ${facts.join('; ')}. Respect this if relevant. Do not assume the other person knows or prompt disclosure.`
    : 'Pill preferences concern a partner only. Do not invent active pill use.'
}

export const pillTopic = /\b(?:pills?|birth[ -]?control|contracepti(?:on|ves?)|on protection)\b/i
export const pillField = 'privateAffairsPills'

/** What a reply lets the reader know of her pills, or undefined where it says nothing of them. */
export function pillsSaid(npc: Character, response: object, lines: readonly string[]): boolean | undefined {
  if (genderOf(npc) !== 'female' || !(pillField in response) || !lines.length) return undefined
  const row = response[pillField]
  if (!row || typeof row !== 'object' || !('action' in row)) return undefined
  const { action } = row
  const quote = 'quote' in row && typeof row.quote === 'string' ? row.quote.trim() : ''
  // The save knows whether she takes any, so having told of it is all there is to report. A reply from before the flag said which.
  // The line it names has to be hers. One that names none is taken at its word.
  const plain = (text: string) => text.toLowerCase().replaceAll('’', "'").trim()
  const hers = () => !quote || lines.some(line => typeof line === 'string' && plain(line).includes(plain(quote)))
  if (action === 'told' || action === (npcPills(npc) ? 'active' : 'inactive')) return hers() ? npcPills(npc) : undefined
  if (action !== 'start' && action !== 'stop') return undefined
  // These change what is so, and take her own words for it.
  if (!quote || !lines.some(line => typeof line === 'string' && line.includes(quote)) || !decided(action, plain(quote))) return undefined
  return action === 'start'
}

const doubtful = /\?|\b(?:maybe|perhaps|if|unless|tomorrow|later|soon|someday|eventually|emergency|next (?:day|week|month|year|semester|time|pack))\b/
const promised = /\b(?:will|going to|gonna)\b|\bi'll\b/
const someTime = /\b(?:after|when|once|until|before)\b|\bin (?:a|an|two|three|four|\d+) \w+|\bon (?:\w+day|the weekend)\b/
const unmeant = /\b(?:not|never|no way|might|could|would|should|want|wanna|wish|prefer|plan\w*|think\w*|consider\w*|try\w*|almost|nearly|\w+n't|cannot)\b/
const stops = /\b(?:stop(?:ped|ping)?|quit(?:ting)?|off|discontinued|no more)\b/
const starts = /\b(?:start(?:ed|ing)?|began|resum(?:e|ed|ing)|back on)\b/
/** Said the other way round: that she no longer takes them. */
const nolonger = /\b(?:not|never|\w+n't)\b.*\b(?:tak(?:e|ing)|on|us(?:e|ing))\b.*\b(?:any ?more|any longer|again)\b|\bno longer\b.*\b(?:tak(?:e|ing)|on|us(?:e|ing))\b/

/** Whether her own words are a decision that holds from now on, a promise to do so included, and no maybe, wish or later day. */
function decided(action: 'start' | 'stop', quote: string): boolean {
  return (quote.match(/[^.!?;\n]+[.!?;]*/g) ?? []).some(sentence => {
    if (doubtful.test(sentence) || (promised.test(sentence) && someTime.test(sentence))) return false
    if (action === 'stop' && nolonger.test(sentence)) return true
    return sentence.split(',').some(part => {
      const at = part.search(action === 'start' ? starts : stops)
      return at >= 0 && !unmeant.test(part.slice(0, at))
    })
  })
}

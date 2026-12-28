import { genderOf, readerGenderOf, seededRand, type Character, type ReaderPronouns } from '@vx/modkit/shared'
import { bunnybotSays, character, gameFacts, rosterIds, type InventoryAction, type SlotSettled } from '@vx/modkit/renderer'
import { id } from './mod'
import { careAction } from './conception'
import { baseline, relationships, type Preference } from './preferences'

export const packDays = 28
const rates: Record<Preference, number> = { pills: .8, flexible: .3, condoms: .1, unprotected: .05 }

export function remaining(date: number, until = relationships.read().until) {
  return until === undefined ? 0 : Math.max(0, Math.min(packDays, until - date))
}

export const inventoryAction: InventoryAction = {
  offer(item) {
    const { id, date, count } = item
    if (id === 'test' || id === 'emergency') return careAction.offer(item)
    const { playthroughId, readerPronouns } = gameFacts()
    if (id !== 'pills' || count < 1 || !playthroughId || readerGenderOf(readerPronouns) !== 'female' || remaining(date)) return null
    return { label: 'Start pack', next: { ...relationships.read(), until: date + packDays } }
  }
}

// Run after the encounter so a refill can never protect the previous evening.
export function advancePills({ before, consumeItem, lateNight }: SlotSettled) {
  if (lateNight || before.time !== 1 || readerGenderOf(before.playerPronouns) !== 'female') return
  const state = relationships.read()
  const tomorrow = before.date + 1
  if (state.until === tomorrow) {
    if (!consumeItem?.('pills', { ...state, until: tomorrow + packDays })) {
      relationships.set({ ...state, until: undefined })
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

export function pillContext(npc: Character, date: number, reader: ReaderPronouns) {
  const facts: string[] = []
  if (genderOf(npc) === 'female') facts.push(`${npc.firstName} is ${npcPills(npc) ? '' : 'not '}taking birth control pills`)
  if (readerGenderOf(reader) === 'female') facts.push(`the reader is ${remaining(date) ? '' : 'not '}taking birth control pills`)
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
  if (!quote || !lines.some(line => typeof line === 'string' && line.includes(quote))
    || /\?|\b(?:maybe|might|could|would|if|tomorrow|later|prefer|plan|emergency|not|never|will|won't|don't|haven't|can't|didn't|want|going to)\b|I'll/i.test(quote.replaceAll('’', "'"))) return undefined
  return (action === 'start' ? /\b(?:start(?:ed|ing)?|began|resum(?:e|ed|ing)|back on)\b/i : /\b(?:stop(?:ped|ping)?|quit|off|discontinued)\b/i).test(quote) ? action === 'start' : undefined
}

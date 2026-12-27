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

/** What her own words in a reply make of her pills, or undefined where they say nothing of them. */
export function pillsSaid(npc: Character, response: object, lines: readonly string[]): boolean | undefined {
  if (genderOf(npc) !== 'female' || !(pillField in response)) return undefined
  const row = response[pillField]
  if (!row || typeof row !== 'object' || !('action' in row) || !('quote' in row)) return undefined
  const { action, quote } = row
  if (typeof quote !== 'string' || !quote.trim() || !pillTopic.test(quote) ||
      !lines.some(line => typeof line === 'string' && line.trim() === quote.trim()) ||
      !/\bI\b/i.test(quote) || /\?|\b(maybe|might|could|would|if|tomorrow|later|prefer|plan|emergency)\b/i.test(quote)) return undefined
  const active = npcPills(npc)
  let next = active
  if (action === 'start' || action === 'stop') {
    if (/\b(not|never|will|won't|don't|haven't|can't|didn't|want|going to)\b|I['’]ll/i.test(quote.replaceAll('’', "'"))) return undefined
    if (action === 'start' && !/\b(start(?:ed|ing)?|began|resum(?:e|ed|ing)|back on)\b/i.test(quote)) return undefined
    if (action === 'stop' && !/\b(stop(?:ped|ping)?|quit|off|discontinued)\b/i.test(quote)) return undefined
    next = action === 'start'
  } else {
    if (action !== (active ? 'active' : 'inactive')) return undefined
    if (!/\b(?:take|taking|on|off|use|using)\b/i.test(quote)) return undefined
    if (active === /\b(?:not|never|don['’]t|off|no longer)\b/i.test(quote)) return undefined
  }
  return next
}

export function recordPills(npc: Character, response: object, lines: readonly string[]) {
  const next = pillsSaid(npc, response, lines)
  if (next === undefined) return
  const state = relationships.read()
  relationships.set({
    ...state, pills: { ...state.pills, [npc.charId]: next },
    sharedPills: { ...state.sharedPills, [npc.charId]: true }
  })
}

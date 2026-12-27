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
  if (typeof quote !== 'string' || !quote.trim() || !lines.some(line => typeof line === 'string' && line.includes(quote.trim()))) return undefined
  // What she asks back beside her answer is no part of it.
  const said = (quote.match(/[^.!?…]+(?:\.{2,}|[.!?…])*/g) ?? []).filter(one => !one.includes('?')).join(' ').replaceAll('’', "'").trim()
  if (!/\w/.test(said) || /\b(?:maybe|might|not sure|emergency|morning[- ]after|plan b)\b/i.test(said)) return undefined
  const active = npcPills(npc)
  if (action === 'start' || action === 'stop') {
    // These change what is true, so her own words have to say as much.
    if (/\b(could|would|if|tomorrow|later|prefer|plan|not|never|will|won't|don't|haven't|can't|didn't|want|going to)\b|I'll/i.test(said)) return undefined
    if (action === 'start' && !/\b(start(?:ed|ing)?|began|resum(?:e|ed|ing)|back on)\b/i.test(said)) return undefined
    if (action === 'stop' && !/\b(stop(?:ped|ping)?|quit|off|discontinued)\b/i.test(said)) return undefined
    return action === 'start'
  }
  // The model reads the answer, "Nope, nothing" among them. It has to match what is so, and her words must not say the opposite outright.
  if (action !== (active ? 'active' : 'inactive')) return undefined
  const denies = /\b(?:not|never|no longer|I don't|I do not|I stopped|I quit)\s+(?:\w+\s+){0,2}(?:on|take|taking|use|using)\b|\boff (?:the pill|birth control|it|them)\b/i.test(said)
  const claims = !denies && /\bI(?:'m| am) (?:\w+ )?on (?:the pill|birth control|it)\b|\bI (?:\w+ )?(?:take|use) (?:the pill|birth control|them|it|mine)\b/i.test(said)
  return (active ? denies : claims) ? undefined : active
}

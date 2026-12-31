import { gameFacts } from '@vx/modkit/renderer'
import { charKeyOf, seededRand, type Character } from '@vx/modkit/shared'
import type { State } from './preferences'
import { id } from './mod'

const goods = ['classic', 'premium', 'lubricant', 'oil', 'blindfold', 'vibrator'] as const
type Good = typeof goods[number]
type Counts = Record<Good, number>
export type Stock = { term: number; day: number; total: Counts; bag: Counts }
const limits: Counts = { classic: 6, premium: 3, lubricant: 1, oil: 1, blindfold: 1, vibrator: 1 }
export function validStock(value: unknown): value is Stock {
  const s = value as Stock
  return !!s && Number.isSafeInteger(s.term) && s.term >= 0 && Number.isSafeInteger(s.day) && s.day >= 0 &&
    goods.every(k => Number.isInteger(s.total?.[k]) && s.total[k] >= 0 && s.total[k] <= limits[k] &&
      Number.isInteger(s.bag?.[k]) && s.bag[k] >= 0 && s.bag[k] <= s.total[k])
}

const habits = [
  { low: 2, chance: .85, min: 2, range: 2 },
  { low: 1, chance: .45, min: 0, range: 3 },
  { low: 0, chance: .15, min: 0, range: 2 },
  { low: 0, chance: 0, min: 0, range: 1 }
]

/** Daily carry is a subset of total, never a second supply. Preview and settlement use independent copies. */
export function supplies(state: State, day: number) {
  const run = gameFacts().playthroughId
  const stock = { ...state.stock }
  const { term } = state
  const week = Math.floor(day / 7)
  function get(who: string): Stock {
    const previous = Object.hasOwn(stock, who) ? stock[who] : undefined
    if (previous && previous !== state.stock[who]) return previous
    const seed = [id, 'stock-v1', run, who].join(':')
    const start = seededRand(seed)
    const habit = habits[Math.floor(start() * habits.length)]
    const total = previous ? { ...previous.total } : {
      classic: habit.min + Math.floor(start() * habit.range), premium: 0,
      lubricant: Number(start() < habit.chance / 2), oil: Number(start() < habit.chance / 4),
      blindfold: Number(start() < habit.chance / 4), vibrator: Number(start() < habit.chance / 4)
    }
    if (previous && (previous.term < term || Math.floor(previous.day / 7) < week)) {
      const buy = seededRand(seed + ':week:' + term + ':' + week)
      const premium = buy() < .25
      if (buy() < habit.chance && total.classic + total.premium <= habit.low) {
        if (premium && total.premium === 0) total.premium += 3
        else total.classic += 3
      }
      if (!total.lubricant && buy() < habit.chance / 2) total.lubricant++
      if (!total.oil && buy() < habit.chance / 4) total.oil++
    }
    for (const gift of state.gifts) if (gift.to === who) total[gift.item] = 1
    const carry = seededRand(seed + ':day:' + term + ':' + day)
    const bag = previous && previous.term === term && previous.day === day ? { ...previous.bag } : { ...total }
    if (!previous || previous.term !== term || previous.day !== day) {
      let capacity = carry() < habit.chance ? 1 + Number(carry() < .5) : 0
      for (const k of ['classic', 'premium'] as const) {
        bag[k] = Math.min(capacity, total[k])
        capacity -= bag[k]
      }
      for (const k of ['lubricant', 'oil', 'blindfold', 'vibrator'] as const) {
        if (carry() >= habit.chance / (k === 'lubricant' ? 2 : 4)) bag[k] = 0
      }
    }
    return stock[who] = { term, day, total, bag }
  }
  function take(who: string, home: boolean, item?: Good) {
    const { total, bag } = get(who)
    const available = home ? total : bag
    const key = item ?? (available.classic ? 'classic' : 'premium')
    if (!available[key]) return false
    if (key !== 'blindfold' && key !== 'vibrator') {
      total[key]--
      bag[key] = home ? Math.min(total[key], bag[key]) : bag[key] - 1
    }
    return true
  }
  return { stock, get, take }
}

export function inRoom(npc: Character, bg?: string | null) {
  return bg === charKeyOf(npc.firstName, npc.lastName) + '_room'
}

export function stockLine(state: State, cast: readonly Character[], day: number, bg: string | null, counts: Readonly<Record<string, number>> = {}) {
  const inventory = supplies(state, day)
  const describe = (available: Partial<Counts>) => goods.filter(k => available[k]).map(k => k + (limits[k] > 1 ? ' ×' + available[k] : '')).join(', ') || 'none'
  const extra = goods.slice(2).filter(k => counts['mod:' + id + ':' + k] > 0)
  const list = cast.map(npc => {
    const s = inventory.get(npc.charId)
    return charKeyOf(npc.firstName, npc.lastName) + ': ' + describe(inRoom(npc, bg) ? s.total : s.bag)
  })
  return 'Private supplies before this scene (classic/premium are condoms). Reader extras: ' + (extra.join(', ') || 'none') + '. ' + list.join('; ') +
    '. Subtract uses so far. Only owners know until shown. Never invent stock or bypass protection. Show whose item is used.'
}

/** Follow background changes up to the evidence, including a move out of a room. */
export function atHome(npc: Character, lines: readonly { text: string; bg?: string }[], quote: string) {
  let bg: string | undefined
  for (const line of lines) {
    if (line.bg) bg = line.bg
    if (line.text.trim().replaceAll('’', "'") === quote.trim().replaceAll('’', "'")) return inRoom(npc, bg)
  }
  return false
}

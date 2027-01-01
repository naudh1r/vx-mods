export const accessoryNames = {
  blindfold: /\b(?:blind[ -]?folds?|eye[ -]?masks?|sleep masks?)\b/i,
  vibrator: /\b(?:vibrators?|vibes?|vibrating wands?|wand massagers?|buzzing toys?)\b/i
}

export const accessories = ['blindfold', 'vibrator'] as const
export type Accessory = typeof accessories[number]
export const isAccessory = (value: unknown): value is Accessory => value === 'blindfold' || value === 'vibrator'

/** One receipt per copy. The semester and half-day also identify a retried settlement. */
export type Gift = { item: Accessory; to: string; term: number; slot: number; season: 'spring' | 'fall' }
export function giftsOf(raw: unknown): Gift[] {
  const seen = new Set<string>()
  const gifts: Gift[] = []
  if (Array.isArray(raw)) for (const row of raw) {
    if (!row || !isAccessory(row.item) || typeof row.to !== 'string' || !row.to.trim() ||
      !Number.isSafeInteger(row.term) || row.term < 0 || !Number.isSafeInteger(row.slot) || row.slot < 0 ||
      (row.season !== 'spring' && row.season !== 'fall')) continue
    const { item, to, term, slot, season } = row
    const key = [term, slot, item].join('/')
    if (seen.has(key)) continue
    seen.add(key)
    gifts.push({ item, to, term, slot, season })
  }
  return gifts
}

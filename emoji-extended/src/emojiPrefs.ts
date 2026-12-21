import { useSyncExternalStore } from 'react'
import tones from './emojiTones.json'

const variants: Record<string, string[]> = tones
const KEPT = 'vu-emoji:prefs'
const LIMIT = 24
const WEEK = 7 * 86400000
const initial = ['😂', '😭', '❤️', '👍', '🍆', '😳', '🔥', '🥺']
export function tonedEmoji(emoji: string, tone: number | null): string {
  return tone === null || !Object.hasOwn(variants, emoji) ? emoji : (variants[emoji][tone] ?? emoji)
}

type Usage = [string, number, number]
interface Preferences {
  recent: string[]
  tone: number | null
  usage: Usage[]
}

function read(): Preferences {
  try {
    const data = JSON.parse(localStorage.getItem(KEPT) ?? '{}')
    const recent = Array.isArray(data.recent)
      ? [
          ...new Set<string>(
            data.recent.filter((g: unknown) => typeof g === 'string' && g && g.length <= 64)
          )
        ].slice(0, LIMIT)
      : []
    const usage = Array.isArray(data.usage)
      ? data.usage
          .filter(
            (u: unknown) =>
              Array.isArray(u) &&
              recent.includes(u[0]) &&
              Number.isFinite(u[1]) &&
              u[1] > 0 &&
              Number.isFinite(u[2])
          )
          .slice(0, LIMIT)
      : []
    return {
      recent: recent.length ? recent : initial,
      tone: Number.isInteger(data.tone) && data.tone >= 0 && data.tone < 5 ? data.tone : null,
      usage
    }
  } catch {
    return { recent: initial, tone: null, usage: [] }
  }
}

let prefs = read()
const listeners = new Set<() => void>()
function update(next: Preferences) {
  prefs = next
  try {
    localStorage.setItem(KEPT, JSON.stringify(prefs))
  } catch {
    /* Continue with session preferences. */
  }
  listeners.forEach((listener) => listener())
}

function score(glyph: string, now: number): number {
  const previous = prefs.usage.find(([g]) => g === glyph)
  return previous ? previous[1] * 2 ** (-Math.max(0, now - previous[2]) / WEEK) : 0
}

export function frequent(): string[] {
  const now = Date.now()
  return [...prefs.recent].sort((a, b) => score(b, now) - score(a, now))
}

export function used(glyph: string) {
  const now = Date.now()
  const recent = [glyph, ...prefs.recent.filter((g) => g !== glyph)].slice(0, LIMIT)
  const usage: Usage[] = [
    [glyph, score(glyph, now) + 1, now],
    ...prefs.usage.filter(([g]) => g !== glyph && recent.includes(g))
  ]
  update({ ...prefs, recent, usage })
}

export function setTone(tone: number | null) {
  if (prefs.tone !== tone) update({ ...prefs, tone })
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

export const preferences = () => prefs
export const useEmojiPrefs = () => useSyncExternalStore(subscribe, preferences)

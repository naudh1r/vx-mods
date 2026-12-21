import { describe, it, expect, vi } from 'vitest'
import { emojiOnly } from '../src/EmojiText'
import { tileOf } from '../src/EmojiArt'
import { search, groups } from '../src/catalogue'
import { tonedEmoji } from '../src/emojiPrefs'
import tones from '../src/emojiTones.json'
import tiles from '../src/emojiArt.json'

describe('Emoji Extended', () => {
  it('keeps complete sequences together, without making text bare', () => {
    for (const g of ['1️⃣', '#️⃣', '🇯🇵', '👨‍👩‍👧‍👦', '❤️', '☕', '😂́', '✌🏽', '🏳️‍🌈', '  👍🏽\n😂 ❤️  '])
      expect(emojiOnly(g)).toBe(true)
    for (const g of [
      '',
      ' ',
      '1',
      'a\u200d',
      'a\ufe0f',
      'a\u20e3',
      '❤',
      '™',
      '©',
      '☕︎',
      '🇦',
      '😂!',
      '😂😂😂😂'
    ])
      expect(emojiOnly(g)).toBe(false)
  })
  it('maps every base and simple tone to one unique tile per sequence', () => {
    expect(new Set(Object.values(tiles)).size).toBe(3944)
    expect(Object.values(groups).flat()).toHaveLength(1914)
    for (const [glyph] of Object.values(groups).flat()) {
      expect(emojiOnly(glyph)).toBe(true)
      expect(tileOf(glyph)).toBeDefined()
    }
    for (const [glyph, variants] of Object.entries(tones)) {
      expect(variants).toHaveLength(5)
      variants.forEach((variant, i) => {
        expect(tonedEmoji(glyph, i)).toBe(variant)
        expect(emojiOnly(variant)).toBe(true)
        expect(tileOf(variant)).toBeDefined()
      })
    }
  })
  it('prefers exact aliases over partial matches', () => {
    expect(search('joy')[0][0]).toBe('😂')
    expect(search('lol')[0][0]).toBe('😂')
    expect(search('heart')[0][0]).toBe('❤️')
    expect(search('phoenix')[0][0]).toBe('🐦‍🔥')
  })
  it('deduplicates old history, rejects fractional tones and works without writes', async () => {
    vi.resetModules()
    vi.stubGlobal('localStorage', {
      getItem: () => JSON.stringify({ recent: ['👍', '👍', '😂'], tone: 1.5 }),
      setItem: () => {
        throw Error('full')
      }
    })
    vi.useFakeTimers()
    try {
      const p = await import('../src/emojiPrefs')
      expect(p.preferences()).toEqual({ recent: ['👍', '😂'], tone: null, usage: [] })
      p.used('😂')
      p.used('😂')
      p.used('👍')
      expect(p.frequent()[0]).toBe('😂')
      vi.advanceTimersByTime(14 * 86400000)
      p.used('❤️')
      expect(p.frequent()[0]).toBe('❤️')
      p.setTone(2)
      expect(p.preferences().tone).toBe(2)
    } finally {
      vi.useRealTimers()
      vi.unstubAllGlobals()
    }
  })
})

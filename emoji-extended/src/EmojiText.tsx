import { type JSX } from 'react'
import { Artwork, tileOf } from './EmojiArt'
import './EmojiText.css'

const graphemes = new Intl.Segmenter(undefined, { granularity: 'grapheme' })
const ascii = /^[\x00-\x7f]*$/

function isEmoji(g: string): boolean {
  if (g.includes('\ufe0e') || /^\p{Regional_Indicator}$/u.test(g)) return false
  if (/^[0-9#*]/.test(g)) return /^[0-9#*]\ufe0f?\u20e3$/u.test(g)
  if (/^\p{Emoji_Presentation}/u.test(g)) return true
  // Tone modifiers replace FE0F on e.g. the victory hand. Also accept artwork
  // introduced after the runtime's Unicode tables, without enlarging bare ❤.
  if (/^\p{Emoji}/u.test(g) && g.includes('\ufe0f')) return true
  return g.length > 1 && tileOf(g) !== undefined && !/^\p{Emoji}$/u.test(g)
}

export function emojiOnly(text: string): boolean {
  if (ascii.test(text)) return false
  let count = 0
  for (const { segment } of graphemes.segment(text)) {
    if (!segment.trim()) continue
    if (++count > 3 || !isEmoji(segment)) return false
  }
  return count > 0
}

export function EmojiText({ text, big = true }: { text: string; big?: boolean }): JSX.Element {
  if (ascii.test(text)) return <>{text}</>
  const parts: (string | JSX.Element)[] = []
  let start = 0,
    count = 0,
    jumbo = big
  for (const { segment, index } of graphemes.segment(text)) {
    if (!isEmoji(segment)) {
      if (jumbo && segment.trim()) jumbo = false
      continue
    }
    if (index > start) parts.push(text.slice(start, index))
    parts.push(
      <span key={index} className="vu-emoji-inline">
        <Artwork glyph={segment} />
      </span>
    )
    start = index + segment.length
    count++
  }
  if (!count) return <>{text}</>
  if (start < text.length) parts.push(text.slice(start))
  if (jumbo && count <= 3) {
    if (typeof parts[0] === 'string') parts.shift()
    if (typeof parts.at(-1) === 'string') parts.pop()
    return <span className="vu-emoji-big">{parts}</span>
  }
  return <>{parts}</>
}

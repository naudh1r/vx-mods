import data from './emojiData.json'
import { preferences, tonedEmoji } from './emojiPrefs'
import { prepare } from './EmojiArt'

export type Entry = [string, string, string]
export const groups = data as unknown as Record<string, Entry[]>
const aliases: Record<string, string> = {
  '😂': 'joy',
  '❤️': 'heart',
  '👍': '+1',
  '😭': 'sob',
  '🔥': 'fire',
  '🥺': 'pleading_face',
  '😏': 'smirk',
  '😄': 'smile'
}
export const alias = ([glyph, name]: Entry) =>
  aliases[glyph] ?? name.replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '')
let lookup: Map<string, Entry> | undefined
function entries() {
  return (lookup ??= new Map(
    Object.values(groups)
      .flat()
      .map((entry) => [entry[0], entry])
  ))
}
export function fromHistory(glyphs: string[]): Entry[] {
  return glyphs.flatMap((glyph) => {
    const entry = entries().get(glyph)
    return entry ? [entry] : []
  })
}
export function search(query: string): Entry[] {
  const results: Entry[][] = [[], [], [], []]
  for (const entry of entries().values()) {
    const [, name, tags] = entry
    const code = alias(entry)
    if (code === query || name === query || (query === 'lol' && entry[0] === '😂'))
      results[0].push(entry)
    else if (code.startsWith(query) || name.startsWith(query) || name.includes(' ' + query))
      results[1].push(entry)
    else if (tags.startsWith(query) || tags.includes(' ' + query)) results[2].push(entry)
    else if (name.includes(query) || tags.includes(query)) results[3].push(entry)
  }
  return results.flat()
}
export function warmPicker() {
  const { recent, tone } = preferences()
  return prepare([...recent, '✋'].map((g) => tonedEmoji(g, tone)))
}

export function warmSmileys() {
  void prepare(groups.smileys.slice(0, 56).map(([glyph]) => glyph))
}

import { genderOf, readerGenderOf, type Character, type ReaderPronouns } from '@vx/modkit/shared'
import { grudge } from './fallout'
import { id } from './mod'
import { npcCovered, readerCovered } from './pills'
import { currentPreference, relationships } from './preferences'

/** Whether a partner would go without a condom. One who relies on pills needs somebody they protect. */
export function acceptsWithout(npc: Character, date: number, reader: ReaderPronouns): boolean {
  // Nobody goes without for a reader they have just heard that of.
  const own = grudge(npc.charId)
  if (own && !own.talked) return false
  const preference = currentPreference(npc)
  if (preference === 'unprotected' || preference === 'flexible') return true
  if (preference !== 'pills') return false
  // Pills she has not told him of cannot settle what he sees.
  return genderOf(npc) === 'female' ? npcCovered(npc, date) && relationships.read().sharedPills[npc.charId] === true : readerGenderOf(reader) === 'female' && readerCovered(date)
}

export function habitLine(cast: readonly Character[], reader: ReaderPronouns, counts: Readonly<Record<string, number>> = {}): string {
  const { habit, classic, premium } = relationships.read()
  if (habit === 'ask' || (readerGenderOf(reader) === 'female' && cast.every(npc => genderOf(npc) === 'female'))) return ''
  const stocked = classic + premium + (counts[`mod:${id}:classic`] ?? 0) + (counts[`mod:${id}:premium`] ?? 0) > 0
  if (habit === 'condoms' && !stocked) return ''
  return `The reader's own default if sex happens: ${habit === 'condoms' ? 'use one of their condoms' : 'no condom'}. The reader's action and the partner's wishes always come first, and the partner may refuse. This is not consent. Never steer toward sex because of it, and do not assume the partner knows.`
}

import { afterDmReply, dmRequest, involved, ledgerRequest, slotSettled } from './decisions'
import type { Character, CharInfo } from '@vx/modkit/shared'
import { registerHooks } from '@vx/modkit/renderer'
import { id } from './mod'
import { velvet } from './velvet'
import { preferenceField } from './PreferenceField'
import { currentPreference, draw, type Preference, writeBaseline } from './preferences'
import './velvet.css'

const preferences: Record<Preference, string> = {
  condoms: 'requires condoms',
  pills: 'prefers birth control pills',
  unprotected: 'prefers no protection',
  flexible: 'is flexible about protection'
}

// Match the game's profileLines gate for private sexual preferences.
function protectionLines(character: Character, info?: CharInfo): string[] {
  if (!involved(info)) return []
  return [
    `Private context: ${character.firstName} ${preferences[currentPreference(character)]}. Only mention this if relevant. Never infer consent or actual contraceptive use from a preference.`
  ]
}

registerHooks(id, {
  requests: { dm: dmRequest, ledger: ledgerRequest },
  afterDmReply,
  slotSettled,
  prompts: {
    scene: {
      lines: ({ cast, state }) => cast.length === 1
        ? protectionLines(cast[0], state.charInfo[cast[0].charId])
        : []
    },
    dm: { lines: ({ character, info }) => protectionLines(character, info) }
  },
  shopVendor: velvet,
  editorField: preferenceField,
  characterFromDraft: () => writeBaseline(draw(Math.random()))
})

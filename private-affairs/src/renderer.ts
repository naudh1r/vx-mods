import { cycleContext, cycleTopic, npcCycle } from './cycle'
import { playerTab } from './PlayerTab'
import { privateTab } from './PrivateTab'
import { afterDmReply, dmRequest, intimate, involved, ledgerRequest, slotSettled } from './decisions'
import type { Character, CharInfo } from '@vx/modkit/shared'
import { registerHooks } from '@vx/modkit/renderer'
import { id } from './mod'
import { velvet } from './velvet'
import { preferenceField } from './PreferenceField'
import { currentPreference, initializeCycle, draw, type Preference, writeBaseline } from './preferences'
import './velvet.css'

const preferences: Record<Preference, string> = {
  condoms: 'requires condoms',
  pills: 'prefers birth control pills',
  unprotected: 'prefers no protection',
  flexible: 'is flexible about protection'
}

function protectionLines(character: Character, info?: CharInfo, query = '', date = 0): string[] {
  if (!involved(info) && !intimate.test(query)) return []
  const cycle = info?.flags.hadSex && cycleTopic.test(query) && npcCycle(character, info, date)
  return [
    ...(cycle ? [cycleContext(character, cycle)] : []),
    `Private context: ${character.firstName} ${preferences[currentPreference(character)]}. Only mention this if relevant. Never infer consent or actual contraceptive use from a preference.`
  ]
}

registerHooks(id, {
  contactTab: privateTab,
  gameEntered: initializeCycle,
  profileTab: playerTab,
  requests: { dm: dmRequest, ledger: ledgerRequest },
  afterDmReply,
  slotSettled,
  prompts: {
    scene: {
      lines: ({ cast, state, query }) => cast.length === 1
        ? protectionLines(cast[0], state.charInfo[cast[0].charId], query, state.date)
        : []
    },
    dm: { lines: ({ character, info }) => protectionLines(character, info) }
  },
  shopVendor: velvet,
  editorField: preferenceField,
  characterFromDraft: () => writeBaseline(draw(Math.random()))
})

import { seededRand, type Character } from '@vx/modkit/shared'
import { recordField, saveField } from '@vx/modkit/renderer'
import { id } from './mod'

export const labels = {
  condoms: 'Condoms only',
  pills: 'Prefers pills',
  unprotected: 'Prefers unprotected',
  flexible: 'Flexible'
} as const
export type Preference = keyof typeof labels

export function valid(value: unknown): value is Preference {
  return typeof value === 'string' && Object.hasOwn(labels, value)
}

// Freeze these ranges and the seed for characters created before the mod was enabled.
export function draw(roll: number): Preference {
  if (roll < 0.30) return 'condoms'
  if (roll < 0.55) return 'pills'
  if (roll < 0.75) return 'unprotected'
  return 'flexible'
}

export function fallback(charId: string): Preference {
  return draw(seededRand(id + ':baseline:v1:' + charId)())
}

const profile = recordField<{ preference?: Preference }>(id, {
  empty: {},
  normalize(value) {
    if (value && typeof value === 'object' && 'preference' in value && valid(value.preference)) {
      return { preference: value.preference }
    }
    return {}
  }
})

export function baseline(character: Character): Preference {
  return profile.read(character).preference ?? fallback(character.charId)
}

export function writeBaseline(value: unknown): Partial<Character> {
  if (!valid(value)) return {}
  return profile.with({ ex: {} }, { preference: value })
}

// Only explicit changes with this player belong in the save. A missing entry
// follows the character's baseline, including later edits in Manage Characters.
type State = { overrides: Record<string, Preference> }
const relationships = saveField<State>(id, {
  empty: { overrides: {} },
  normalize(value) {
    const raw = value && typeof value === 'object' && 'overrides' in value ? value.overrides : null
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return { overrides: {} }
    const overrides: Record<string, Preference> = {}
    for (const [key, choice] of Object.entries(raw)) {
      if (key && key !== '__proto__' && valid(choice)) overrides[key] = choice
    }
    return { overrides }
  },
  carry: (state) => state
})

export function currentPreference(character: Character): Preference {
  const { overrides } = relationships.read()
  return Object.hasOwn(overrides, character.charId) ? overrides[character.charId] : baseline(character)
}

// For confirmed changes in a reply or at settlement. Null restores the character default.
export function changePreference(charId: string, choice: Preference | null): void {
  if (!charId || charId === '__proto__' || (choice !== null && !valid(choice))) return
  const overrides = { ...relationships.read().overrides }
  if (choice === null) delete overrides[charId]
  else overrides[charId] = choice
  relationships.set({ overrides })
}

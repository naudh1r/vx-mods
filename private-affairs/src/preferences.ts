import { indexOf, playerOffset } from './cycle'
import { readerGenderOf, seededRand, type Character } from '@vx/modkit/shared'
import { gameFacts, recordField, saveField } from '@vx/modkit/renderer'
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

// A disclosure can reveal a default without freezing it as a relationship override.
type State = {
  offset?: number
  sharedCycles: Record<string, true>
  overrides: Record<string, Preference>
  disclosed: Record<string, Preference>
  last: Record<string, string>
}

function entries<T>(raw: unknown, check: (v: unknown) => v is T): Record<string, T> {
  const out: Record<string, T> = {}
  if (raw && typeof raw === 'object' && !Array.isArray(raw)) {
    for (const [key, value] of Object.entries(raw)) {
      if (key && key !== '__proto__' && check(value)) out[key] = value
    }
  }
  return out
}

export const relationships = saveField<State>(id, {
  empty: { sharedCycles: {}, overrides: {}, disclosed: {}, last: {} },
  normalize(value) {
    const data = value && typeof value === 'object' ? value as Partial<State> : {}
    return {
      offset: Number.isInteger(data.offset) ? indexOf(0, data.offset!) : undefined,
      sharedCycles: entries(data.sharedCycles, (v): v is true => v === true),
      overrides: entries(data.overrides, valid),
      disclosed: entries(data.disclosed, valid),
      last: entries(data.last, (v): v is string => typeof v === 'string' && /^\d{1,2}\/\d{1,2}$/.test(v))
    }
  },
  carry: (state, { back }) => state.offset === undefined
    ? state : { ...state, offset: indexOf(back, state.offset) }
})

export function currentPreference(character: Character): Preference {
  const { overrides } = relationships.read()
  return Object.hasOwn(overrides, character.charId) ? overrides[character.charId] : baseline(character)
}

// Phase 2C overrides already required a verified NPC statement.
export function knownPreference(character: Character, state = relationships.read()): Preference | undefined {
  const key = character.charId
  if (Object.hasOwn(state.overrides, key)) return state.overrides[key]
  if (Object.hasOwn(state.disclosed, key) && state.disclosed[key] === baseline(character)) return state.disclosed[key]
  return undefined
}

export function disclose(character: Character, choice: Preference): void {
  const key = character.charId
  if (knownPreference(character) === choice) return
  if (currentPreference(character) !== choice) return changePreference(key, choice)
  const state = relationships.read()
  relationships.set({ ...state, disclosed: { ...state.disclosed, [key]: choice } })
}

export function changePreference(charId: string, choice: Preference | null): void {
  if (!charId || charId === '__proto__' || (choice !== null && !valid(choice))) return
  const overrides = { ...relationships.read().overrides }
  if (choice === null) delete overrides[charId]
  else overrides[charId] = choice
  relationships.set({ ...relationships.read(), overrides })
}

export function initializeCycle(): void {
  const { playthroughId, readerPronouns } = gameFacts()
  const state = relationships.read()
  if (state.offset === undefined && playthroughId && readerGenderOf(readerPronouns) === 'female') {
    relationships.set({ ...state, offset: playerOffset(playthroughId) })
  }
}

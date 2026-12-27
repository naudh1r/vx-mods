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
export const condomLabels = {
  classic: 'Classic condom · Your supply', premium: 'Premium condom · Your supply',
  partner: 'Condom · Partner’s supply', unknown_source: 'Condom used · Supplier unknown',
  none: 'No condom used', unclear: 'Condom use unconfirmed'
}

export type Outcome = {
  kind: 'vaginal' | 'other' | 'nonpenetrative' | 'unclear'
  condom: keyof typeof condomLabels
  percent: number | null
  /** The scene never mentioned protection, so the reader's own setting decided. */
  assumed?: true
}

export const habits = {
  ask: 'Decide each time',
  condoms: 'Always use condoms',
  without: 'Prefer without'
} as const
export type Habit = keyof typeof habits

function isHabit(value: unknown): value is Habit {
  return typeof value === 'string' && Object.hasOwn(habits, value)
}

function outcome(v: unknown): v is Outcome {
  if (!v || typeof v !== 'object') return false
  const { kind, condom, percent } = v as Outcome
  return ['vaginal', 'other', 'nonpenetrative', 'unclear'].includes(kind)
    && typeof condom === 'string' && Object.hasOwn(condomLabels, condom)
    && (percent === null || (Number.isInteger(percent) && percent >= 0 && percent <= 100))
}

type State = {
  habit: Habit
  classic: number
  premium: number
  outcomes: Record<string, Outcome>
  slot?: string
  until?: number
  reminded?: number
  pills: Record<string, boolean>
  sharedPills: Record<string, true>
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
  empty: { habit: 'ask', classic: 0, premium: 0, outcomes: {}, pills: {}, sharedPills: {}, sharedCycles: {}, overrides: {}, disclosed: {}, last: {} },
  normalize(value) {
    const data = value && typeof value === 'object' ? value as Partial<State> : {}
    return {
      habit: isHabit(data.habit) ? data.habit : 'ask',
      classic: data.classic === 1 || data.classic === 2 ? data.classic : 0,
      premium: data.premium === 1 || data.premium === 2 ? data.premium : 0,
      outcomes: entries(data.outcomes, outcome),
      slot: typeof data.slot === 'string' ? data.slot : undefined,
      until: Number.isSafeInteger(data.until) ? data.until : undefined,
      reminded: Number.isSafeInteger(data.reminded) ? data.reminded : undefined,
      pills: entries(data.pills, (v): v is boolean => typeof v === 'boolean'),
      sharedPills: entries(data.sharedPills, (v): v is true => v === true),
      offset: Number.isInteger(data.offset) ? indexOf(0, data.offset!) : undefined,
      sharedCycles: entries(data.sharedCycles, (v): v is true => v === true),
      overrides: entries(data.overrides, valid),
      disclosed: entries(data.disclosed, valid),
      last: entries(data.last, (v): v is string => typeof v === 'string' && /^\d{1,2}\/\d{1,2}$/.test(v))
    }
  },
  carry: (state, { back }) => ({
    ...state,
    slot: undefined,
    until: state.until !== undefined && state.until > back ? state.until - back : undefined,
    reminded: undefined,
    offset: state.offset === undefined ? undefined : indexOf(back, state.offset)
  })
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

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
  /** It broke, so the percent is what going without one carries. */
  broke?: true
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

/** An encounter still waiting for its one roll. `slot` counts half-days; `cut` is what a dose took off. */
export type Chance = { slot: number; carrier: string; by: string; percent: number; cut?: number }
/** `day` is the cycle day it began on and `mark` what its rolls are drawn from; both outlast a new semester. */
export type Pregnancy = { since: number; paused: number; by: string; day?: number; mark?: string }
export type Notice = 'positive' | 'negative' | 'dose'

function chance(v: unknown): v is Chance {
  if (!v || typeof v !== 'object') return false
  const { slot, carrier, by, percent, cut } = v as Chance
  return Number.isSafeInteger(slot) && typeof carrier === 'string' && !!carrier && typeof by === 'string'
    && Number.isInteger(percent) && percent > 0 && percent <= 100 && (cut === undefined || (cut >= 0 && cut <= 1))
}

function pregnancy(v: unknown): v is Pregnancy {
  if (!v || typeof v !== 'object') return false
  const { since, paused, by, day, mark } = v as Pregnancy
  return Number.isSafeInteger(since) && Number.isSafeInteger(paused) && paused >= 0 && typeof by === 'string'
    && (day === undefined || Number.isInteger(day)) && (mark === undefined || typeof mark === 'string')
}

export type State = {
  term: number
  chances: Chance[]
  pregnancies: Record<string, Pregnancy>
  /** Who has told the reader she is pregnant, and on what date. */
  told: Record<string, string>
  /** What a reply he cannot read yet says, and the half-day it shows from. */
  held: Record<string, Held>
  /** The DM that told him: its half-day and the message it answers, for a rewrite to take back. */
  fresh: Record<string, { slot: number; to: string }>
  /** How many days along she was when she agreed to get checked. */
  checkups: Record<string, number>
  /** The half-day of her latest text meant to tell him. */
  texted: Record<string, number>
  test?: { date: number; positive: boolean }
  known?: true
  dose?: number
  notice?: Notice
  /** The day of the reader's own last risk, whatever came of it. */
  risk?: number
  /** The half-day of a clinic visit whose result is still owed. */
  visit?: number
  /** The half-days the reader's latest cold shows through. */
  cold?: [number, number]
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

/** What a reply let him know, to be filed once he can read it. */
export type Effects = { cycle?: true; pills?: boolean; choice?: Preference; told?: true; check?: number }
/** `ids` are the messages that say it: with all of them gone it was never said. */
export type Held = { ids: string[]; shows: number; date: string; effects: Effects }

function heldReply(v: unknown): v is Held {
  if (!v || typeof v !== 'object') return false
  const { ids, shows, date, effects } = v as Held
  if (!Array.isArray(ids) || !ids.every(one => typeof one === 'string') || !Number.isSafeInteger(shows)
    || typeof date !== 'string' || !effects || typeof effects !== 'object') return false
  const { cycle, pills, choice, told, check } = effects
  return (cycle === undefined || cycle === true) && (pills === undefined || typeof pills === 'boolean')
    && (choice === undefined || valid(choice)) && (told === undefined || told === true)
    && (check === undefined || Number.isSafeInteger(check))
}

/** Saves from before every effect waited kept only that she told him. */
function oldHushed(raw: unknown): Record<string, Held> {
  const rows = entries(raw, (v): v is { shows: number; date: string } => !!v && typeof v === 'object'
    && Number.isSafeInteger((v as Held).shows) && typeof (v as Held).date === 'string')
  return Object.fromEntries(Object.entries(rows).map(([key, { shows, date }]) => [key, { ids: [], shows, date, effects: { told: true } }]))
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

// The game's own last day of a semester, counted from day 0.
export const semesterDays = 123

export const relationships = saveField<State>(id, {
  empty: { term: 0, chances: [], pregnancies: {}, told: {}, held: {}, fresh: {}, checkups: {}, texted: {}, habit: 'ask', classic: 0, premium: 0, outcomes: {}, pills: {}, sharedPills: {}, sharedCycles: {}, overrides: {}, disclosed: {}, last: {} },
  normalize(value) {
    const data = value && typeof value === 'object' ? value as Partial<State> & { hushed?: unknown } : {}
    const pregnancies = entries(data.pregnancies, pregnancy)
    // What is known of a pregnancy means nothing without it.
    const ofPregnant = <T,>(all: Record<string, T>) => Object.fromEntries(Object.entries(all).filter(([key]) => Object.hasOwn(pregnancies, key)))
    return {
      term: Number.isSafeInteger(data.term) ? data.term! : 0,
      chances: Array.isArray(data.chances) ? data.chances.filter(chance) : [],
      pregnancies,
      told: ofPregnant(entries(data.told, (v): v is string => typeof v === 'string')),
      held: { ...oldHushed(data.hushed), ...entries(data.held, heldReply) },
      fresh: ofPregnant(entries(data.fresh, (v): v is State['fresh'][string] => !!v && typeof v === 'object' && Number.isSafeInteger((v as { slot: unknown }).slot) && typeof (v as { to: unknown }).to === 'string')),
      checkups: ofPregnant(entries(data.checkups, (v): v is number => Number.isSafeInteger(v))),
      texted: ofPregnant(entries(data.texted, (v): v is number => Number.isSafeInteger(v))),
      test: data.test && Number.isSafeInteger(data.test.date) && typeof data.test.positive === 'boolean'
        ? { date: data.test.date, positive: data.test.positive } : undefined,
      known: data.known === true && Object.hasOwn(pregnancies, '@reader') ? true : undefined,
      dose: Number.isSafeInteger(data.dose) ? data.dose : undefined,
      notice: data.notice === 'positive' || data.notice === 'negative' || data.notice === 'dose' ? data.notice : undefined,
      risk: Number.isSafeInteger(data.risk) ? data.risk : undefined,
      visit: Number.isSafeInteger(data.visit) ? data.visit : undefined,
      cold: Array.isArray(data.cold) && data.cold.length === 2 && data.cold.every(Number.isSafeInteger) ? data.cold : undefined,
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
    term: state.term + 1,
    chances: state.chances.map(c => ({ ...c, slot: c.slot - 2 * back })),
    // A pregnancy waits out the break: only the semester's own days count.
    pregnancies: Object.fromEntries(Object.entries(state.pregnancies).map(([key, p]) =>
      [key, { ...p, since: p.since - back, paused: p.paused + Math.max(0, back - semesterDays) }])),
    held: {},
    fresh: {},
    texted: {},
    test: state.test && { ...state.test, date: state.test.date - back },
    dose: state.dose === undefined ? undefined : state.dose - 2 * back,
    risk: state.risk === undefined ? undefined : state.risk - Math.min(back, semesterDays),
    visit: undefined,
    cold: undefined,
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

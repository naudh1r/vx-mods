import { character, characterInfo, npcRelationships, rosterIds } from '@vx/modkit/renderer'
import { genderOf, npcPairOf } from '@vx/modkit/shared'
import { reader } from './conception'
import { cycleLength, indexOf } from './cycle'
import { relationships, type Couple, type Decision, type State } from './preferences'

/**
 * Whom campus and the Dean's office take for the father. Her boyfriend is the first anybody thinks of,
 * and the reader only once somebody has let it out.
 */

const has = (record: object, key: string) => Object.hasOwn(record, key)

/** A pregnancy that may be the reader's or another's, still going on. */
export function inDoubt(her: string, state: State = relationships.read()): (Couple & { doubt: NonNullable<Couple['doubt']> }) | undefined {
  const own = has(state.couples, her) ? state.couples[her] : undefined
  return own?.doubt && !own.over ? own as Couple & { doubt: NonNullable<Couple['doubt']> } : undefined
}

/**
 * The save as the Dean's office deals with it, where one the reader has been named for but may not be the
 * father of stands beside those that are theirs. Never to be written back.
 */
export function asDean(state: State = relationships.read()): State {
  const theirs = Object.keys(state.couples).flatMap(her => { const own = inDoubt(her, state); return own?.doubt.named && !has(state.pregnancies, her) ? [[her, own] as const] : [] })
  if (!theirs.length) return state
  const of = <T,>(make: (own: Couple, her: string) => T | undefined) => Object.fromEntries(theirs.flatMap(([her, own]) => { const one = make(own, her); return one === undefined ? [] : [[her, one]] })) as Record<string, T>
  return { ...state,
    pregnancies: { ...state.pregnancies, ...of(own => ({ since: own.on, paused: 0, by: reader, mark: own.mark })) },
    told: { ...state.told, ...of(own => own.told && '') },
    decisions: { ...state.decisions, ...of(own => own.what && { what: own.what, along: own.since! - own.on, known: !!own.told }) },
    // All of campus has it by then, so anybody close could come along and speak for the reader.
    rumors: { ...state.rumors, ...of((own, her) => own.out === undefined ? undefined : { out: own.out, aired: true as const,
      who: Object.fromEntries(rosterIds().filter(one => one !== her).map(one => [one, { on: own.out!, said: 0, father: true as const }])) }) }
  }
}

/** Files a decision where that pregnancy is kept. */
export function withDecision(state: State, her: string, decision: Decision, date: number): State {
  if (!inDoubt(her, state)) return { ...state, decisions: { ...state.decisions, [her]: decision } }
  return { ...state, couples: { ...state.couples, [her]: { ...state.couples[her], what: decision.what, since: date } } }
}

/** Somebody she is dating who has never given her a chance of a child: campus takes them for the father, and they know better. */
export function wronged(her: string, state: State = relationships.read()): string | undefined {
  const own = has(state.pregnancies, her) ? state.pregnancies[her] : undefined
  const npc = character(her)
  if (her === reader || own?.by !== reader || !npc || genderOf(npc) !== 'female') return undefined
  const start = own.since - indexOf(own.since, characterInfo(her)?.moodCycleOffset ?? 0)
  const { his, with: him } = state.near[her] ?? {}
  return rosterIds().find(one => {
    const other = character(one)
    return !!other && genderOf(other) === 'male' && npcPairOf(npcRelationships(), her, one)?.dating !== undefined
      && !(him === one && his !== undefined && his >= start && his < start + cycleLength)
  })
}

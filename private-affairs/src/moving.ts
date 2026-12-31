import { character, characterInfo, clock, leaveCampus, type ModHooks } from '@vx/modkit/renderer'
import { reader, rollLeft } from './conception'
import { finish } from './decide'
import { settleDoubts } from './doubt'
import { settledBefore } from './kin'
import { id } from './mod'
import { relationships, type Away, type State } from './preferences'

/** Whoever carries the reader's child as a semester ends: they give up campus over the break and live near Hartwell from then on. */

const has = (record: object, key: string) => Object.hasOwn(record, key)

/** Said of them wherever they come up, so it gives nothing away to those who do not know. It also keeps what they post over the break in line. */
const how = { out: 'gave up her place on campus over the break', graduated: 'graduated from Venus University' } as const
const now = { out: 'finishing her degree from home', graduated: 'working from home' } as const
const life = 'in a small town up the tram line, with early nights and no parties or alcohol these days'

/** What she makes of the reader as she goes: whoever is done with them asks for nothing. */
const standing = (charId: string, state: State): Away['stand'] => {
  const flags = characterInfo(charId)?.flags
  return flags?.blocked || (has(state.checks, charId) && state.checks[charId].over !== undefined && !flags?.isLover) ? 'over' : 'seen'
}

/** As the reader goes on to the next semester, has everybody who is pregnant by them not come back. */
export const moveOut: NonNullable<ModHooks['semesterEnds']> = ({ graduating }) => {
  const today = clock()
  if (!today) return
  // A night still waiting for its roll would otherwise come to light on somebody who is back.
  rollLeft(today.season)
  settleDoubts(today.date, today.season)
  for (const charId of Object.keys(relationships.read().pregnancies)) {
    const state = relationships.read()
    if (charId === reader || has(state.away, charId) || !character(charId)) continue
    if (has(state.decisions, charId) && state.decisions[charId].what === 'end') {
      finish(charId, '', today.date)
      continue
    }
    const moved = characterInfo(charId)?.pursuing !== undefined || graduating.includes(charId) ? 'graduated' : 'out'
    const settled = settledBefore(charId, state)
    const done = leaveCampus(id, charId, { how: how[moved], now: settled?.now ?? `${now[moved]} ${life}`, ...(settled?.stand === 'parted' ? { parted: true as const } : {}) })
    if (!done.ok) {
      console.warn('[private-affairs] moving out failed:', done.error.message)
      continue
    }
    const { [charId]: _checks, ...checks } = state.checks
    relationships.set({ ...state, checks, away: { ...state.away, [charId]: { last: today.date, stand: settled?.stand ?? standing(charId, state), moved } },
      ...(settled?.stand === 'parted' ? { partings: { ...state.partings, [charId]: { ...state.partings[charId], until: undefined, done: true as const } } } : {}) })
  }
}

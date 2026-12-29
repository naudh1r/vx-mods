import { formatShortGameDate } from '@vx/modkit/renderer'
import type { Season } from '@vx/modkit/shared'
import { term } from './birth'
import { nextCheckUp, strikesOut } from './checkups'
import { writtenOut } from './dates'
import { Face } from './Face'
import { hospital } from './hospital'
import { longDate } from './letters'
import type { State, What } from './preferences'
import { testStatus } from './proof'
import { knownSex } from './sex'
import { knowers } from './rumors'
import { checkEvery, lastSaturday } from './saturdays'

const tags: Record<What, string> = { register: 'Registered', hide: 'Not registered', end: 'Ending it' }

/** When she was last seen by a doctor and when she is next, as far as the reader goes along. */
function checkUps(charId: string, along: number, registered: boolean, now: { date: number; season: Season }, state: State): string | undefined {
  const away = Object.hasOwn(state.away, charId) ? state.away[charId] : undefined
  if (!away) {
    if (!registered) return undefined
    if (state.checks[charId]?.over !== undefined) return 'At Student Health, and she goes without you'
    const next = nextCheckUp(charId, now.date, state)
    return `At Student Health${next !== undefined && next >= now.date ? `, next on ${longDate(next, now.season)}`
      : Object.hasOwn(state.visits, charId) ? `, last on ${longDate(now.date - along + state.visits[charId], now.season)}` : ''}`
  }
  if (away.stand !== 'heart' && away.stand !== 'seen') return undefined
  const last = away.check
  if (last === undefined) return `At ${hospital}, and she’ll ask you along`
  if (last >= now.date) return `At ${hospital} on ${longDate(last, now.season)}`
  const next = last + checkEvery
  return `At ${hospital}, last on ${longDate(last, now.season)}${next > now.date && next <= lastSaturday ? `, next around ${formatShortGameDate(next, now.season)}` : ''}`
}

/** Her pregnancy as far as the reader knows of it. */
export function Expecting({ charId, along, told, what, now, state }: {
  charId: string; along: number; told: string; what?: What; now: { date: number; season: Season }; state: State
}) {
  const week = Math.floor(along / 7) + 1
  const own = Object.hasOwn(state.cases, charId) ? state.cases[charId] : undefined
  const test = own && testStatus(own, now.date, now.season)
  const dna = own?.test?.told ? 'Called off, as you owned up to the Dean' : test && (test[0] === 'DNA test by' ? `Your sample is due by ${longDate(test[1], now.season)}`
    : test[0] === 'Result' ? `The result comes on ${longDate(test[1], now.season)}` : `Second hearing on ${longDate(test[1], now.season)}`)
  const seen = checkUps(charId, along, what === 'register', now, state)
  const away = Object.hasOwn(state.away, charId)
  const strikes = seen && !away ? state.checks[charId]?.strikes : undefined
  const others = knowers(charId, state)
  const sex = knownSex(charId, state)
  return (
    <div className="vu-contact-field pa-expecting">
      <h4 className="vu-contact-sub">Pregnancy</h4>
      <div className="pa-expecting-top">
        <strong>Week {week}</strong>
        <span>{week <= 13 ? 'First' : week <= 26 ? 'Second' : 'Third'} trimester</span>
        {!away && <em>{what ? tags[what] : 'Undecided'}</em>}
        {state.rumors[charId]?.aired && <em>Everyone’s talking</em>}
      </div>
      <div className="pa-term" role="img" aria-label={`Week ${week} of ${term / 7}`}>
        <span style={{ width: `${Math.min(100, along / term * 100)}%` }} /><i style={{ left: `${13 / 38 * 100}%` }} /><i style={{ left: `${26 / 38 * 100}%` }} />
      </div>
      <p className="pa-due">Due around {formatShortGameDate(now.date - along + term, now.season)}</p>
      <dl>
        <dt>Told you</dt><dd>{writtenOut(told, now)}</dd>
        {sex && <><dt>Baby</dt><dd>It’s a {sex}</dd></>}
        {seen && <><dt>Check-ups</dt><dd>{seen}</dd></>}
        {!!strikes && <><dt>Strikes</dt><dd>{strikes} of {strikesOut}</dd></>}
        {dna && <><dt>DNA test</dt><dd>{dna}</dd></>}
        {others.length > 0 && <><dt>Also knows</dt><dd className="pa-faces">{others.map(one => <Face key={one} charId={one} />)}</dd></>}
      </dl>
    </div>
  )
}

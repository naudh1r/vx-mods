import { useEffect } from 'react'
import { useClock, useGameFacts } from '@vx/modkit/renderer'
import { readerGenderOf } from '@vx/modkit/shared'
import { cycleLength, ownCycle, type OwnCycle } from './cycle'
import { initializeCycle, relationships } from './preferences'

function when(days: number) {
  return days === 0 ? 'Today' : days === 1 ? 'Tomorrow' : `In ${days} days`
}

export function CycleTracker({ cycle }: { cycle: OwnCycle }) {
  const { late } = cycle
  return (
    <section className="pa-cycle" aria-label="Cycle tracker">
      <div className="vu-bb-section">Cycle tracker · Day {cycle.day}{late === undefined && ` of ${cycleLength}`}</div>
      <div className="pa-days" aria-hidden="true">
        {Array.from({ length: cycleLength }, (_, i) => <span key={i} data-current={i + 1 === cycle.day} data-past={i + 1 < cycle.day} />)}
      </div>
      <dl>
        <div><dt>Phase</dt><dd>{late === undefined ? cycle.phase : late ? 'Late period' : 'Period due'}</dd></div>
        <div><dt>Estimated ovulation</dt><dd>{late === undefined ? when(cycle.ovulation) : 'After your next period'}</dd></div>
        <div><dt>Next period</dt><dd>{late === undefined ? when(cycle.period) : late ? `${late} ${late === 1 ? 'day' : 'days'} late` : 'Today'}</dd></div>
        <div><dt>Risk without protection</dt><dd>{late === undefined ? cycle.likelihood : 'Unknown'}</dd></div>
      </dl>
    </section>
  )
}

export function PlayerCycle() {
  const { playthroughId, readerPronouns } = useGameFacts()
  const now = useClock()
  const state = relationships.use()
  useEffect(() => { initializeCycle() }, [playthroughId, readerPronouns, state.offset])
  if (!now || !playthroughId || readerGenderOf(readerPronouns) !== 'female' || state.known) return null
  return <CycleTracker cycle={ownCycle(now.date, playthroughId, state)} />
}

import { useEffect } from 'react'
import { useClock, useGameFacts } from '@vx/modkit/renderer'
import { readerGenderOf } from '@vx/modkit/shared'
import { cycleAt, cycleLength, playerOffset } from './cycle'
import { initializeCycle, relationships } from './preferences'

function when(days: number) {
  return days === 0 ? 'Today' : days === 1 ? 'Tomorrow' : `In ${days} days`
}

export function CycleTracker({ cycle }: { cycle: ReturnType<typeof cycleAt> }) {
  return (
    <section className="pa-cycle" aria-label="Cycle tracker">
      <div className="vu-bb-section">Cycle tracker · Day {cycle.day} of {cycleLength}</div>
      <div className="pa-days" aria-hidden="true">
        {Array.from({ length: cycleLength }, (_, i) => <span key={i} data-current={i + 1 === cycle.day} data-past={i + 1 < cycle.day} />)}
      </div>
      <dl>
        <div><dt>Phase</dt><dd>{cycle.phase}</dd></div>
        <div><dt>Estimated ovulation</dt><dd>{when(cycle.ovulation)}</dd></div>
        <div><dt>Next period</dt><dd>{when(cycle.period)}</dd></div>
        <div><dt>Risk without protection</dt><dd>{cycle.likelihood}</dd></div>
      </dl>
    </section>
  )
}

export function PlayerCycle() {
  const { playthroughId, readerPronouns } = useGameFacts()
  const now = useClock()
  const { offset } = relationships.use()
  useEffect(() => { initializeCycle() }, [playthroughId, readerPronouns, offset])
  if (!now || !playthroughId || readerGenderOf(readerPronouns) !== 'female') return null
  return <CycleTracker cycle={cycleAt(now.date, offset ?? playerOffset(playthroughId))} />
}

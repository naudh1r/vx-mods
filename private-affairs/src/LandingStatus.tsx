import { useGameFacts, useModOption, type ScreenSlotProps } from '@vx/modkit/renderer'
import { readerGenderOf } from '@vx/modkit/shared'
import { ownCycle } from './cycle'
import { id } from './mod'
import { relationships } from './preferences'

export function PeriodStatus({ Status, date }: ScreenSlotProps['landingStatus']) {
  const shown = useModOption(id, 'landing-period')
  const { playthroughId, readerPronouns } = useGameFacts()
  const state = relationships.use()
  if (!shown || !playthroughId || readerGenderOf(readerPronouns) !== 'female') return null
  if (state.known) return <Status>Pregnant</Status>
  const { late, phase } = ownCycle(date, playthroughId, state)
  if (late) return <Status>Late period</Status>
  return late === undefined && phase === 'Menstruation' ? <Status>On period</Status> : null
}

import { useGameFacts, useModOption, type ScreenSlotProps } from '@vx/modkit/renderer'
import { readerGenderOf } from '@vx/modkit/shared'
import { cycleAt, playerOffset } from './cycle'
import { id } from './mod'
import { relationships } from './preferences'

export function PeriodStatus({ Status, date }: ScreenSlotProps['landingStatus']) {
  const shown = useModOption(id, 'landing-period')
  const { playthroughId, readerPronouns } = useGameFacts()
  const { offset } = relationships.use()
  if (!shown || !playthroughId || readerGenderOf(readerPronouns) !== 'female') return null
  return cycleAt(date, offset ?? playerOffset(playthroughId)).phase === 'Menstruation' ? <Status>On period</Status> : null
}

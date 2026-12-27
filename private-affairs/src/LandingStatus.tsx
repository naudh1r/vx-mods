import { useClock, useGameFacts, useModOption, type ScreenSlotProps } from '@vx/modkit/renderer'
import { readerGenderOf } from '@vx/modkit/shared'
import { reader } from './conception'
import { LetterStatus } from './LetterPanel'
import { checkupDue, resting } from './decide'
import { ownCycle } from './cycle'
import { id } from './mod'
import { relationships } from './preferences'
import { queasy } from './sickness'

type Props = ScreenSlotProps['landingStatus']

/** The labels under the date: what the calendar says of her, then how the reader woke up. */
export function BodyStatus(props: Props) {
  return <><PeriodStatus {...props} /><QueasyStatus {...props} /><LetterStatus {...props} /></>
}

function QueasyStatus({ Status, date }: Props) {
  const now = useClock()
  const { playthroughId } = useGameFacts()
  const state = relationships.use()
  if (resting(date, state)) return <Status>Resting</Status>
  return now?.date === date && now.time === 0 && queasy(reader, date, state, playthroughId) ? <Status>Queasy</Status> : null
}

export function PeriodStatus({ Status, date }: Props) {
  const shown = useModOption(id, 'landing-period')
  const { playthroughId, readerPronouns } = useGameFacts()
  const state = relationships.use()
  if (!shown || !playthroughId || readerGenderOf(readerPronouns) !== 'female') return null
  if (state.known) return <><Status>Pregnant</Status>{checkupDue(state, date) && <Status>Check-up due</Status>}</>
  const { late, phase } = ownCycle(date, playthroughId, state)
  if (late) return <Status>Late period</Status>
  return late === undefined && phase === 'Menstruation' ? <Status>On period</Status> : null
}

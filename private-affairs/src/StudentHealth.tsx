import { botSays, formatNumericGameDate, useClock, useGameFacts, type BotContact } from '@vx/modkit/renderer'
import { readerGenderOf } from '@vx/modkit/shared'
import { id } from './mod'
import { packDays, remaining } from './pills'
import { relationships } from './preferences'

const welcome = 'This chat is confidential. We never share it with professors, housing or other students.'

/** Sent once a playthrough, at the end of the first evening the mod sees. */
export function introduce(firstName: string) {
  botSays(id, [`Hi ${firstName}! This is Student Health. You can ask us about contraception here whenever you need to.`, welcome], { once: welcome })
}

// An official office: it names no shop, and knows only what the reader tells it.
const contraception = [
  'Condoms are good for one time each, so use a new one every time.',
  'A pack of birth control pills works for 28 days from the day it is started. Try not to leave a gap before the next one.',
  'You can use both. And you never owe anyone sex without protection.',
  'If something goes wrong, emergency contraception works best within a day and can still help for three.'
]

const testing = [
  'A home test can miss a pregnancy for the first two weeks. After that you can trust it.',
  'A late period doesn’t always mean you are pregnant. If yours is late and the test is negative, wait a few days and take another.'
]

export const studentHealth: BotContact = {
  name: 'Student Health',
  title: 'Venus University Health Center',
  Mark: () => (
    <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M9.5 4h5a1 1 0 0 1 1 1v3.5H19a1 1 0 0 1 1 1v5a1 1 0 0 1-1 1h-3.5V19a1 1 0 0 1-1 1h-5a1 1 0 0 1-1-1v-3.5H5a1 1 0 0 1-1-1v-5a1 1 0 0 1 1-1h3.5V5a1 1 0 0 1 1-1Z" />
    </svg>
  ),
  Actions({ Button }) {
    const now = useClock()
    const { until } = relationships.use()
    const { readerPronouns } = useGameFacts()
    const active = now && readerGenderOf(readerPronouns) === 'female' && until !== undefined && remaining(now.date, until) > 0
    return (
      <>
        <Button onClick={() => { botSays(id, contraception, { asked: 'What are my options for contraception?' }) }}>
          Ask about contraception
        </Button>
        <Button onClick={() => { botSays(id, testing, { asked: 'When should somebody take a pregnancy test?' }) }}>
          Ask about testing
        </Button>
        {active && <Button onClick={() => {
          const day = (date: number) => formatNumericGameDate(date, now.season)
          botSays(id, [`Packs last ${packDays} days, so yours runs out on ${day(until)}. Start the next one that day and you stay covered.`],
            { asked: `I started a pack on ${day(until - packDays)}. When does it run out?` })
        }}>When does my pack run out?</Button>}
      </>
    )
  }
}

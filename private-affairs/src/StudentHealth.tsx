import { botSays, formatNumericGameDate, useClock, useGameFacts, type BotContact } from '@vx/modkit/renderer'
import { readerGenderOf } from '@vx/modkit/shared'
import { id } from './mod'
import { remaining } from './pills'
import { relationships } from './preferences'

const welcome = 'This chat is confidential. We never share it with professors, housing or other students.'

/** Sent once a playthrough, at the end of the first evening the mod sees. */
export function introduce(firstName: string) {
  botSays(id, [`Hi ${firstName}! This is Student Health. You can ask us about contraception here whenever you need to.`, welcome], { once: welcome })
}

const contraception = [
  'Condoms come three to a pack, and each one is good for one time. You can get them from Velvet in BunnyShop.',
  'A pack of birth control pills lasts 28 days from the day it is started. Condoms still help if either of you is unsure.',
  'Nobody owes anyone sex without protection. If you would rather use something, say so.'
]

export function packReport(days: number, runsOut: string): string[] {
  return days
    ? [`Your pack has ${days} ${days === 1 ? 'day' : 'days'} left and runs out ${runsOut}. If you have a spare in My Stuff, it starts by itself.`]
    : ['You don’t have an active pack. You can start one from My Stuff between scenes.']
}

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
    return (
      <>
        <Button onClick={() => { botSays(id, contraception, { asked: 'What are my options for contraception?' }) }}>
          Ask about contraception
        </Button>
        {now && readerGenderOf(readerPronouns) === 'female' && <Button onClick={() => {
          const days = remaining(now.date, until)
          botSays(id, packReport(days, formatNumericGameDate(now.date + days, now.season)), { asked: 'How’s my pill pack?' })
        }}>My pill pack</Button>}
      </>
    )
  }
}

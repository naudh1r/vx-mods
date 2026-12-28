import type { ComponentType } from 'react'
import { botSays, formatNumericGameDate, useClock, useGameFacts, type BotButtonProps, type BotContact } from '@vx/modkit/renderer'
import { readerGenderOf, type Season } from '@vx/modkit/shared'
import './private.css'
import { daysAlong, reader } from './conception'
import { latest, longDate, mayRegisterLate } from './letters'
import { mayEnd, mayRegister, sinceEnding } from './decide'
import { id } from './mod'
import { packDays, remaining } from './pills'
import { relationships, type State } from './preferences'

const welcome = 'This chat is confidential. We never share it with professors, housing or other students.'

/** Sent once a playthrough, at the end of the first evening the mod sees. */
export function introduce(firstName: string) {
  botSays(id, [`Hi ${firstName}! This is Student Health. You can ask us about contraception here whenever you need to.`, welcome], { once: welcome })
}

// An official office: it names no shop, and knows only what the reader tells it.
const contraception = [
  'Condoms are good for one time each, so use a new one every time.',
  'A pack of birth control pills lasts 28 days. It takes three days to start working, so use a condom until then, and try not to leave a gap before the next one.',
  'You can use both. And you never owe anyone sex without protection.',
  'If something goes wrong, emergency contraception works best within a day and can still help for three.'
]

const testing = (own: boolean) => [
  'A home test can miss a pregnancy for the first two weeks. After that you can trust it.',
  own ? 'A late period doesn’t always mean you are pregnant. If yours is late and the test is negative, wait a few days and take another.'
    : 'A late period doesn’t always mean somebody is pregnant. If hers is late and the test is negative, she should wait a few days and take another.'
]

const herOptions = [
  'That’s up to her, and we can only talk about it with her. We can’t tell you if she has been here.',
  'She can register with us until week 8. The university lets registered students stay, and we ask them to come in for a check-up every two weeks.',
  'She can end the pregnancy here until week 10. It takes one morning. For either one, she has to come in herself.',
  'The university doesn’t allow a pregnancy it was never told about. Ask her what she wants, and give her time to think.'
]

const lookingAfter = [
  'It’s normal for her to be tired for a few days, and to feel low for a week or two. Let her rest.',
  'Ask how she is, and let her decide how much she wants to talk about it.',
  'A fever or heavy bleeding isn’t normal, so get her help right away if she has either.'
]

/** Whether anybody has told the reader she is pregnant and, for all they know, still is. */
const hasTold = (state: State) => Object.keys(state.told).length > 0
  || Object.values(state.endings).some(({ before, known }) => !!before && !known)

/** Whether the reader knows of somebody else who ended hers these two weeks. */
const recoveringNow = (state: State, date: number) => Object.entries(state.endings)
  .some(([who, { knew, known }]) => who !== reader && knew && known && sinceEnding(who, date, state) !== undefined)

const recovering = [
  'Most people feel tired for a few days, and some feel low for a week or two. Both are normal.',
  'Rest, eat well and go easy on yourself. A fever or heavy bleeding isn’t normal, so get help right away if you have either.'
]

const options = [
  'Whatever you decide, this stays between you and us.',
  'You can register with us until week 8. The university lets registered students stay, and we ask you to come in for a check-up every two weeks.',
  'You can end the pregnancy here until week 10. It takes one morning.',
  'You can also do neither for now. But the university doesn’t allow a pregnancy it was never told about, and we can’t help you with that part.'
]

/** What somebody who knows she is pregnant can settle here, one yes at a time. */
function PregnancyButtons({ Button, date, season }: { Button: ComponentType<BotButtonProps>; date: number; season: Season }) {
  const state = relationships.use()
  const along = daysAlong(state, reader, date)
  if (along === undefined) return null
  // Taken only once the bot takes the question, which it does not while it is typing.
  const say = (asked: string, lines: string[], next: () => Partial<State>) => {
    if (botSays(id, lines, { asked })) relationships.set({ ...relationships.read(), ...next() })
  }
  const { appointment, learned } = state
  const late = mayRegisterLate(reader, date, state)
  const open = mayRegister(along, learned) || late
  const written = latest(reader, date, state)
  // A yes is good only while there is still time for it.
  const asking = state.asking === 'register' ? open && state.asking : state.asking && mayEnd(along) && state.asking
  const registered = state.decisions[reader]?.what === 'register'
  if (asking) {
    return (
      <>
        <Button onClick={() => asking === 'register'
          ? say('Yes, register me.', ['You’re registered. Come in for a check-up every two weeks. Your first one is two weeks from today.',
            ...(written ? [`We’ll let the Dean’s office know, so the letter is taken care of.${along >= 56 ? ' It does go on your record as a late registration.' : ''}`] : [])],
            () => ({ asking: undefined, decisions: { ...relationships.read().decisions, [reader]: { what: 'register', along, known: true } } }))
          : say('Yes, book it.', ['You’re booked. Come in any morning before the end of week 10, and we’ll be ready for you. You can still cancel here before then.'],
            () => ({ asking: undefined, appointment: true }))}>
          {asking === 'register' ? 'Yes, register me' : 'Yes, book it'}
        </Button>
        <Button onClick={() => { say('Not yet.', ['That’s fine. Take your time.'], () => ({ asking: undefined })) }}>Not yet</Button>
      </>
    )
  }
  return (
    <>
      <Button onClick={() => { say('What are my options?', [...options, ...(!written ? [] : late ? [`The Dean’s office has written to you, so you can still register until ${longDate(state.cases[reader].until, season)}.`]
        : written.kind === 'notice' && !open ? ['The Dean’s office has called a hearing, so we can’t register you before that anymore.'] : [])], () => ({})) }}>What are my options?</Button>
      {!registered && !appointment && open && <Button onClick={() => {
        say('I want to register my pregnancy.', ['We can do that now. It puts you on the university’s register, which your professors and housing never see. Shall we go ahead?'], () => ({ asking: 'register' }))
      }}>Register</Button>}
      {!appointment && mayEnd(along) && <Button onClick={() => {
        say('I want to end the pregnancy.', ['We can help you with that. It takes one morning here, and it stays between us. Would you like us to book it?'], () => ({ asking: 'end' }))
      }}>End the pregnancy</Button>}
      {appointment && <Button onClick={() => {
        say('Please cancel my appointment.', ['It’s cancelled. You can book again whenever you want to.'], () => ({ appointment: undefined }))
      }}>Cancel appointment</Button>}
    </>
  )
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
    const state = relationships.use()
    const { until, known } = state
    const { readerPronouns } = useGameFacts()
    const own = readerGenderOf(readerPronouns) === 'female'
    const active = now && own && until !== undefined && remaining(now.date, until) > 0
    if (now && known) return <div className="pa-answers"><PregnancyButtons Button={Button} date={now.date} season={now.season} /></div>
    return (
      <div className="pa-answers">
        <Button onClick={() => { botSays(id, contraception, { asked: 'What are my options for contraception?' }) }}>
          Ask about contraception
        </Button>
        <Button onClick={() => { botSays(id, testing(own), { asked: 'When should somebody take a pregnancy test?' }) }}>
          Ask about testing
        </Button>
        {now && sinceEnding(reader, now.date, state) !== undefined && <Button onClick={() => { botSays(id, recovering, { asked: 'How long will I feel like this?' }) }}>
          Ask about recovering
        </Button>}
        {hasTold(state) && <Button onClick={() => { botSays(id, herOptions, { asked: 'She’s pregnant. What can we do?' }) }}>
          She’s pregnant. What can we do?
        </Button>}
        {now && recoveringNow(state, now.date) && <Button onClick={() => { botSays(id, lookingAfter, { asked: 'How do I look after her?' }) }}>
          How do I look after her?
        </Button>}
        {active && <Button onClick={() => {
          const day = (date: number) => formatNumericGameDate(date, now.season)
          botSays(id, [`Packs last ${packDays} days, so yours runs out on ${day(until)}. Start the next one that day and you stay covered.`],
            { asked: `I started a pack on ${day(until - packDays)}. When does it run out?` })
        }}>When does my pack run out?</Button>}
      </div>
    )
  }
}

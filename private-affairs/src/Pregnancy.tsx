import { Progress } from './ProfileDetails'
import { useEffect } from 'react'
import { createPortal } from 'react-dom'
import { openPanel, useClock, useGameFacts, useModalShell, type GameModalProps, type ScreenSlotProps } from '@vx/modkit/renderer'
import { readerGenderOf } from '@vx/modkit/shared'
import { daysAlong, reader } from './conception'
import { checkEvery, sinceCheckup } from './decide'
import { longDate, mayRegisterLate } from './letters'
import { isOut, knownBy } from './rumors'
import { relationships, type Notice } from './preferences'

export const noticePanel = 'private-affairs-notice'

const words: Record<Notice, [string, string]> = {
  positive: ['Two lines', 'It’s positive. You’re pregnant. Nobody else knows unless you tell them.'],
  negative: ['One line', 'It’s negative. A test can miss a pregnancy for the first two weeks, so take another if your period doesn’t come.'],
  dose: ['Taken', 'It works best within a day and can still help for up to three. It does nothing for a pregnancy that has already started.']
}

/** Opens the result over My stuff, and again after a load that comes before it is closed. */
export function NoticeOpener({ covered }: ScreenSlotProps['panelLayer']) {
  const { notice } = relationships.use()
  useEffect(() => { if (notice && !covered) openPanel(noticePanel) }, [notice, covered])
  return null
}

export function NoticePanel({ theme, onClose }: GameModalProps) {
  const { notice } = relationships.use()
  function close() {
    relationships.set({ ...relationships.read(), notice: undefined })
    onClose()
  }
  const { host, overlayProps } = useModalShell(close)
  if (!host || !notice) return null
  const [title, text] = words[notice]
  return createPortal(<div className="vu-veil" data-theme={theme} {...overlayProps}>
    <section className="pa-items vu-paper" role="dialog" aria-modal="true" aria-label={title}>
      <h2>{title}</h2>
      <p>{text}</p>
      <button className="vu-btn vu-btn--primary vu-paper" onClick={close}>Close</button>
    </section>
  </div>, host)
}

/** What she has found out for herself; never what the save knows and she does not. */
export function PregnancyStatus() {
  const now = useClock()
  const { readerPronouns, playthroughId } = useGameFacts()
  const state = relationships.use()
  if (!now || !playthroughId || readerGenderOf(readerPronouns) !== 'female') return null
  const day = (date: number) => longDate(date, now.season)
  const facts = [
    state.test && `Last test ${day(state.test.date)}, ${state.test.positive ? 'positive' : 'negative'}`,
    state.dose !== undefined && `Emergency contraception taken ${day(Math.floor(state.dose / 2))}`
  ].filter(Boolean)
  const along = state.known ? daysAlong(state, reader, now.date) : undefined
  const registered = state.decisions[reader]?.what === 'register'
  const since = sinceCheckup(state, now.date)
  if (along !== undefined) {
    const told = knownBy(reader, state)
    facts.unshift(state.appointment ? 'Appointment booked, any morning'
      : since === undefined ? mayRegisterLate(reader, now.date, state) ? `Register by ${day(state.cases[reader].until)}` : 'Not registered' : since >= checkEvery ? 'Check-up due' : `Next check-up ${day(now.date + checkEvery - since)}`)
    if (state.record[reader]) facts.push('Late registration on your record')
    if (told.length) facts.unshift(`Known by ${told.join(', ')}`)
    if (isOut(reader, state) && state.rumors[reader].aired) facts.unshift('Everyone’s talking')
  }
  if (along === undefined && !facts.length) return null
  return (
    <section className={along === undefined ? "pa-pills" : "pa-pills pa-pregnant"}>
      <div>
        <div className="vu-bb-section">{along === undefined ? 'Tests and care' : `Pregnant · Week ${Math.floor(along / 7) + 1}${registered ? ' · Registered' : ''}`}</div>
        {along !== undefined && <Progress along={along} now={now} />}
        <p>{facts.join(' · ')}</p>
      </div>
    </section>
  )
}

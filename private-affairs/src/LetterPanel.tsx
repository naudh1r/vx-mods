import { useEffect } from 'react'
import { createPortal } from 'react-dom'
import { formatNumericGameDate, interludeNow, openPanel, useClock, useGameFacts, useModalShell, type GameModalProps, type ScreenSlotProps } from '@vx/modkit/renderer'
import paper from './letter/letter.webp'
import { dueNow, hearingPanel } from './hearing'
import { letterBy, lettersOf, longDate, openLetter, paragraphs, stands } from './letters'
import { relationships } from './preferences'
import { calls, mayOwnUp, ownUp, testStatus } from './proof'

export function LetterPanel({ theme, arg, onClose }: GameModalProps) {
  const now = useClock()
  const { readerName } = useGameFacts()
  const state = relationships.use()
  const found = now && letterBy(arg, now.date, state)
  const { host, overlayProps } = useModalShell(onClose)
  if (!host || !now || !found) return null
  const { carrier, letter, own } = found
  return createPortal(<div className="vu-veil" data-theme={theme} {...overlayProps}>
    <article className="pa-letter" role="dialog" aria-modal="true" aria-label="Letter from the Dean" style={{ backgroundImage: `url(${paper})` }}>
      <div className="pa-letter-text">
        <h2>Venus University</h2>
        <h3>Office of the Dean of Students</h3>
        <p className="pa-letter-date">{longDate(letter.on, now.season)}</p>
        <p>Dear {readerName},</p>
        {paragraphs(carrier, letter, own, now.season).map(text => <p key={text}>{text}</p>)}
        <p>Sincerely,</p>
      </div>
      <span className="pa-letter-sign">Dean of Students</span>
      {calls(letter, own) && dueNow(state).includes(carrier) && <button className="vu-btn vu-btn--primary vu-paper pa-letter-go" onClick={() => { onClose(); setTimeout(() => { openPanel(hearingPanel) }, 0) }}>Go to the hearing</button>}
      {letter.kind === 'test' && mayOwnUp(own, now.date) && <button className="vu-btn vu-btn--primary vu-paper pa-letter-go" onClick={() => { ownUp(carrier, now.date) }}>Tell the truth</button>}
      <button className="vu-btn vu-btn--primary vu-paper pa-letter-close" onClick={onClose}>Close</button>
    </article>
  </div>, host)
}

/** Opens a letter that has come by itself, once the morning's narration is read and the landing stands free. */
export function LetterOpener({ sceneMode, cinematic, covered, uiHidden, blocked, awaitingInput }: ScreenSlotProps['stageLayer']) {
  const now = useClock()
  const state = relationships.use()
  const next = now && lettersOf(now.date, state).find(({ letter }) => !letter.read)
  const carrier = next?.carrier
  const at = next?.at
  const free = awaitingInput && !sceneMode && !cinematic && !covered && !uiHidden && !blocked && !interludeNow()
  useEffect(() => {
    if (!free || carrier === undefined || at === undefined) return
    const timer = setTimeout(() => { openLetter(carrier, at) }, 700)
    return () => clearTimeout(timer)
  }, [free, carrier, at])
  return null
}

/** On the landing: a letter not opened yet, then the hearing one opened gave. */
export function LetterStatus({ Status, date }: ScreenSlotProps['landingStatus']) {
  const now = useClock()
  const state = relationships.use()
  const letters = lettersOf(date, state)
  if (!now || !letters.length) return null
  if (letters.some(({ letter }) => !letter.read)) return <Status>Unread letter</Status>
  const test = letters.flatMap(({ own }) => testStatus(own, date, now.season) ?? [])
  if (test.length) return <Status>{`${test[0]} ${formatNumericGameDate(test[1] as number, now.season)}`}</Status>
  const hearing = letters.findLast(one => one.letter.kind === 'notice' && !one.own.test && one.own.hearing! >= date && stands(one, state))?.own.hearing
  return hearing === undefined ? null : <Status>{`Hearing ${formatNumericGameDate(hearing, now.season)}`}</Status>
}

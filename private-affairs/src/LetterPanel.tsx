import { createPortal } from 'react-dom'
import { useClock, useGameFacts, useModalShell, type GameModalProps, type ScreenSlotProps } from '@vx/modkit/renderer'
import { formatNumericGameDate } from '@vx/modkit/renderer'
import paper from './letter/letter.webp'
import { letterBy, lettersOf, longDate, paragraphs } from './letters'
import { relationships } from './preferences'

export function LetterPanel({ theme, arg, onClose }: GameModalProps) {
  const now = useClock()
  const { readerName } = useGameFacts()
  const found = now && letterBy(arg, now.date, relationships.use())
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
      <button className="vu-btn vu-btn--primary vu-paper pa-letter-close" onClick={onClose}>Close</button>
    </article>
  </div>, host)
}

/** On the landing: a letter not opened yet, then the hearing one opened gave. */
export function LetterStatus({ Status, date }: ScreenSlotProps['landingStatus']) {
  const now = useClock()
  const letters = lettersOf(date, relationships.use())
  if (!now || !letters.length) return null
  if (letters.some(({ letter }) => !letter.read)) return <Status>Unread letter</Status>
  const hearing = letters.findLast(({ letter, own }) => letter.kind === 'notice' && own.hearing! >= date)?.own.hearing
  return hearing === undefined ? null : <Status>{`Hearing ${formatNumericGameDate(hearing, now.season)}`}</Status>
}

import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { motion } from 'motion/react'
import { formatNumericGameDate, gestures, interludeNow, lift, openPanel, panelUnderTab, press, TitleTab, useClock, useGameFacts, useModalShell, useReaderPromptText, veilIn, type GameModalProps, type ScreenSlotProps } from '@vx/modkit/renderer'
import paper from './letter/letter.webp'
import { dueNow, hearingPanel } from './hearing'
import { aboutWhom, letterBy, lettersOf, longDate, mail, mailPanel, openLetter, paragraphs, stands } from './letters'
import { relationships } from './preferences'
import { calls, mayOwnUp, ownUp, reply, testStatus } from './proof'

/** The reader's name as an official letter has it. A mod is only told the first one, but what the writer is told of them has both. */
function useFullName(): string {
  const { readerName } = useGameFacts()
  const told = useReaderPromptText() ?? ''
  const from = told.indexOf(` named ${readerName} `)
  const to = told.indexOf(', a ', from)
  return from < 0 || to < 0 ? readerName : told.slice(from + ' named '.length, to).trim()
}

export function LetterPanel({ theme, arg, onClose }: GameModalProps) {
  const now = useClock()
  const readerName = useFullName()
  const state = relationships.use()
  const found = now && letterBy(arg, now.date, state)
  const [writing, setWriting] = useState(false)
  const { host, overlayProps } = useModalShell(onClose)
  if (!host || !now || !found) return null
  const { carrier, letter, own } = found
  if (writing && mayOwnUp(own, now.date)) return createPortal(<div className="vu-veil" data-theme={theme} {...overlayProps}>
    <article className="pa-letter pa-reply" role="dialog" aria-modal="true" aria-label="Your letter to the Dean" style={{ backgroundImage: `url(${paper})` }}>
      <div className="pa-letter-text">
        <p className="pa-letter-date">{longDate(now.date, now.season)}</p>
        <p>Dear Dean,</p>
        {reply(carrier, own).map(text => <p key={text}>{text}</p>)}
        <p>Sincerely,<br />{readerName}</p>
      </div>
      <p className="pa-reply-note">Once you send it, the test is called off and there is no second hearing.</p>
      <div className="pa-reply-answers">
        <button className="vu-btn vu-btn--primary vu-paper" onClick={() => { onClose(); ownUp(carrier, now.date) }}>Send it</button>
        <button className="vu-btn vu-btn--quiet" onClick={() => { setWriting(false) }}>Not yet</button>
      </div>
    </article>
  </div>, host)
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
      {letter.kind === 'test' && mayOwnUp(own, now.date) && <button className="vu-btn vu-btn--primary vu-paper pa-letter-go" onClick={() => { setWriting(true) }}>Write back</button>}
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

/** The letters the reader holds, drawn as the game draws what is in My stuff. The names stand here alone, as only the reader sees them. */
export function MailPanel({ theme, onClose }: GameModalProps) {
  const now = useClock()
  const state = relationships.use()
  const { host, overlayProps, primaryProps } = useModalShell(onClose, 'panel')
  if (!host || !now) return null
  const letters = mail(now.date, state)
  return createPortal(<motion.div className="vu-veil" data-theme={theme} variants={veilIn} initial="hidden" animate="shown" exit="gone" {...overlayProps}>
    <motion.div className="vu-inv vu-paper pa-mail" role="dialog" aria-modal="true" aria-label="Letters" variants={panelUnderTab} {...primaryProps}>
      <TitleTab>Letters</TitleTab>
      <p className="vu-inv-count">{letters.length} {letters.length === 1 ? 'LETTER' : 'LETTERS'}</p>
      <div className="vu-inv-grid">
        {letters.map(one => <div key={one.carrier} className="vu-item vu-paper">
          <span className="vu-item-pocket" aria-hidden="true">✉️</span>
          <div className="vu-item-body">
            <span className="vu-item-name">Letter from the Dean</span>
            <p className="vu-item-desc">{aboutWhom(one.carrier)}</p>
            <div className="vu-item-foot"><div className="vu-item-answers">
              <span className="vu-item-from">Came {formatNumericGameDate(one.letter.on, now.season)}</span>
              <motion.button type="button" className="vu-btn vu-btn--primary vu-paper vu-item-btn" aria-label={`Read the letter ${aboutWhom(one.carrier).toLowerCase()}`} {...gestures(false, lift, press)}
                onClick={() => { onClose(); setTimeout(() => { openLetter(one.carrier, one.at) }, 0) }}>Read</motion.button>
            </div></div>
          </div>
        </div>)}
      </div>
      <div className="vu-foot">
        <motion.button type="button" className="vu-btn vu-btn--primary vu-btn--panel vu-paper" {...gestures(false, lift, press)} onClick={onClose}>Close</motion.button>
      </div>
    </motion.div>
  </motion.div>, host)
}

/** The envelope on the landing, with how many letters have not been opened. */
export function MailTool({ Tool, visible }: ScreenSlotProps['landingTool']) {
  const now = useClock()
  const state = relationships.use()
  const letters = now ? mail(now.date, state) : []
  if (!visible || !letters.length || interludeNow()) return null
  const fresh = letters.filter(({ letter }) => !letter.read).length
  return <Tool label={`Letters from the Dean${fresh ? `, ${fresh} new` : ''}`} onClick={() => { openPanel(mailPanel) }}>
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="3" y="5" width="18" height="14" rx="2" /><path d="M3.5 7l8.5 6 8.5-6" /></svg>
    {fresh > 0 && <span className="vu-tile-badge pa-mail-new">{fresh}</span>}
  </Tool>
}

/** On the landing: a letter not opened yet, then the hearing one opened gave. */
export function LetterStatus({ Status, date }: ScreenSlotProps['landingStatus']) {
  const now = useClock()
  const state = relationships.use()
  const letters = lettersOf(date, state)
  if (!now || !letters.length) return null
  if (mail(date, state).some(({ letter }) => !letter.read)) return <Status>Unread letter</Status>
  const test = letters.flatMap(({ own }) => testStatus(own, date, now.season) ?? [])
  if (test.length) return <Status>{`${test[0]} ${formatNumericGameDate(test[1] as number, now.season)}`}</Status>
  const hearing = letters.findLast(one => one.letter.kind === 'notice' && !one.own.test && one.own.hearing! >= date && stands(one, state))?.own.hearing
  return hearing === undefined ? null : <Status>{`Hearing ${formatNumericGameDate(hearing, now.season)}`}</Status>
}

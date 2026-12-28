import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { character, interludeNow, openPanel, profileUrl, showError, useClock, useModalShell, useSpriteVersion, type GameModalProps, type ScreenSlotProps } from '@vx/modkit/renderer'
import { relationships } from './preferences'
import { dropTrip, evenedAt, goHome, saturdayPanel, stayIn } from './saturdays'

const nameOf = (charId: string) => character(charId)?.firstName ?? 'Somebody'

/** The evening of a Saturday out: a night there, or the last tram, which waits for an answer. */
export function SaturdayPanel({ theme, onClose }: GameModalProps) {
  const now = useClock()
  const at = evenedAt(relationships.use())
  const { host, overlayProps } = useModalShell(() => undefined)
  if (!host || !now || !at.length) return null
  const stay = (charId: string) => {
    onClose()
    // The landing only gives way to a scene once this window is down.
    setTimeout(() => { stayIn(charId).catch(() => { showError({ code: 'SATURDAY_START', message: 'The evening could not start just now. Try again in a moment.' }) }) }, 0)
  }
  const title = at.length > 1 ? 'Evening out of town' : `Evening at ${nameOf(at[0])}’s`
  return createPortal(<div className="vu-veil" data-theme={theme} {...overlayProps}>
    <section className="pa-items vu-paper pa-hearing" role="dialog" aria-modal="true" aria-label={title}>
      <h2>{title}</h2>
      <p>You’re back {at.length > 1 ? 'from your day' : 'at her place'} with sore feet. The last tram to Veridan leaves at nine.</p>
      {at.map(charId => <button key={charId} type="button" className="vu-btn vu-btn--quiet" onClick={() => { stay(charId) }}>
        <span>{at.length > 1 ? `Stay at ${nameOf(charId)}’s` : 'Stay the night'}</span><small>You’re back on Sunday morning</small></button>)}
      <button type="button" className="vu-btn vu-btn--quiet" onClick={() => { goHome(); onClose() }}><span>Take the last tram</span><small>You have the evening on campus</small></button>
    </section>
  </div>, host)
}

/** Opens the window by itself on the evening of a Saturday out. */
export function SaturdayOpener({ sceneMode, cinematic, covered, uiHidden, blocked, awaitingInput }: ScreenSlotProps['stageLayer']) {
  const now = useClock()
  const state = relationships.use()
  const due = evenedAt(state).length > 0
  const free = awaitingInput && !sceneMode && !cinematic && !covered && !uiHidden && !blocked && !interludeNow()
  const stranded = free && !!now && state.trip?.date === now.date && state.trip.from === now.time
  useEffect(() => { if (stranded) dropTrip() }, [stranded])
  // A window closed from outside, by a menu say, comes back while the evening still wants an answer.
  const [again, setAgain] = useState(0)
  useEffect(() => {
    if (!free || !due) return
    const timer = setTimeout(() => { openPanel(saturdayPanel); setAgain(count => count + 1) }, 700)
    return () => clearTimeout(timer)
  }, [free, due, again])
  return null
}

/** Her room, behind the evening's landing. Without a picture of it, the landing keeps its own. */
export function HerRoom({ sceneMode }: ScreenSlotProps['stageLayer']) {
  useClock()
  const [at] = evenedAt(relationships.use())
  const version = useSpriteVersion(at)
  if (!at || sceneMode) return null
  return <div className="pa-dean pa-her-room" aria-hidden="true">
    <img key={at} src={profileUrl(at, version).replace('expressions/profile.png', 'room_night.png')} alt="" data-shown onError={event => { event.currentTarget.style.display = 'none' }} />
  </div>
}

export const TramIcon = () => <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
  <rect x="5" y="3" width="14" height="14" rx="3" /><path d="M5 10h14M12 3v7M8.5 13.5h.01M15.5 13.5h.01M8 17l-2 4M16 17l2 4" />
</svg>

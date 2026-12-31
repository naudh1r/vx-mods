import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { currentRun, interludeNow, openPanel, showError, useClock, useModalShell, type GameModalProps, type ScreenSlotProps } from '@vx/modkit/renderer'
import { familyNote, flyHome, goHomeTo, goingHome, listed, picked, settledHome, shares } from './home'
import { relationships } from './preferences'

export const homePanel = 'private-affairs-home'

/** The runs in which the window has come up by itself. A load is a run of its own, so it asks again. */
const shown = new WeakSet<object>()

export function HomePanel({ theme, onClose }: GameModalProps) {
  const now = useClock()
  const state = relationships.use()
  const all = goingHome(state)
  const sharing = all.filter(shares)
  const [picks, setPicks] = useState<string[]>(() => sharing.length > 1 ? sharing : all.slice(0, 1))
  const [busy, setBusy] = useState(false)
  const close = () => { if (!busy) onClose() }
  const { host, overlayProps } = useModalShell(close)
  if (!host || !now || !all.length) return null
  const settled = settledHome(state)
  const who = picks.filter(charId => all.includes(charId))
  const go = () => {
    setBusy(true)
    goHomeTo(who).then(error => { if (error) showError(error) }, () => { showError({ code: 'HOME_FAILED', message: 'Your ending could not be written just now. Try again in a moment.' }) })
      .finally(() => { setBusy(false) })
  }
  return createPortal(<div className="vu-veil" data-theme={theme} {...overlayProps}>
    <section className="pa-items vu-paper pa-hearing" role="dialog" aria-modal="true" aria-label="Where’s home?">
      {settled ? <>
        <h2>You’re going home to {listed(settled.who)}</h2>
        <p>Your bags are packed. Say your goodbyes first, then pick “Go home” when you’re ready.</p>
        <button type="button" className="vu-btn vu-btn--quiet" onClick={() => { void flyHome().then(error => { if (error) showError(error) }) }}><span>Change my mind</span><small>Pick somebody else, or fly home</small></button>
        <button type="button" className="vu-btn vu-btn--primary vu-paper" onClick={close}>Got it</button>
      </> : <>
        <h2>Where’s home?</h2>
        <p>You can fly home like everybody else, or take the tram up the line and find out how your story ends.</p>
        {all.map(charId =>
          <button key={charId} type="button" className="vu-btn vu-btn--quiet" aria-pressed={who.includes(charId)} disabled={busy} onClick={() => { setPicks(picked(who, charId)) }}>
            <span>{listed([charId])}</span><small>{familyNote(charId, state, now.date)}{all.length > 1 && !shares(charId) ? ' · Won’t share you' : ''}</small>
          </button>)}
        {!state.finals && <p className="pa-hearing-warn">You can still continue into the next semester afterwards.</p>}
        <div className="pa-home-foot">
          <button type="button" className="vu-btn vu-btn--quiet" disabled={busy} onClick={close}>Fly home</button>
          <button type="button" className="vu-btn vu-btn--primary vu-paper" disabled={busy || !who.length} onClick={go}>{busy ? 'Packing your bags...' : who.length ? `Go home to ${listed(who)}` : 'Go home'}</button>
        </div>
      </>}
    </section>
  </div>, host)
}

/** Opens the window by itself once the goodbyes begin. */
export function HomeOpener({ sceneMode, cinematic, covered, uiHidden, blocked, awaitingInput }: ScreenSlotProps['stageLayer']) {
  useClock()
  const state = relationships.use()
  const free = !state.home && awaitingInput && !sceneMode && !cinematic && !covered && !uiHidden && !blocked && !interludeNow() && goingHome(state).length > 0
  useEffect(() => {
    if (!free || shown.has(currentRun())) return
    const timer = setTimeout(() => { if (openPanel(homePanel)) shown.add(currentRun()) }, 700)
    return () => clearTimeout(timer)
  }, [free])
  return null
}

/** The way back to the window while the goodbyes last. */
export function HomeTool({ Tool, visible }: ScreenSlotProps['landingTool']) {
  useClock()
  const all = goingHome(relationships.use())
  if (!visible || !all.length || interludeNow()) return null
  return <Tool label="Where’s home?" onClick={() => { openPanel(homePanel) }}>
    <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M4 11l8-7 8 7M6 9.5V20h12V9.5M10 20v-5h4v5" />
    </svg>
  </Tool>
}

import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { character, currentRun, interludeNow, openPanel, profileUrl, readerCommitment, showError, useClock, useModalShell, useSpriteVersion, type GameModalProps, type ScreenSlotProps } from '@vx/modkit/renderer'
import { partsWith } from './away'
import { relationships } from './preferences'
import { dropTrip, evenedAt, goHome, goOut, outNow, saturdayPanel, stayIn } from './saturdays'

/** The Saturday the reader has put the window away on, by run. */
const later = new WeakMap<object, number>()

const missed = (count: number) => count > 1 ? `She has waited ${count} Saturdays for you` : count ? 'She waited for you last Saturday' : ''

/** Somebody else's last evening, which only comes once. */
function parted(date: number): string {
  const { away } = relationships.read()
  const names = Object.keys(away).filter(charId => away[charId].last === date && !away[charId].stand && partsWith(charId)).flatMap(charId => character(charId)?.firstName ?? [])
  return names.length ? `${names.join(' and ')} leaves Veridan for good tonight. Stay out here, and you won’t be there for it.` : ''
}

function warning(date: number): string {
  const busy = ([0, 1] as const).flatMap(time => readerCommitment(date, time) ?? [])
  const shift = busy.find(one => one.kind === 'shift')
  const plans = [...new Set(busy.flatMap(one => one.kind === 'plan' ? one.with : []))].flatMap(one => character(one)?.firstName ?? [])
  return [parted(date), shift?.kind === 'shift' ? `You have a shift at ${shift.employer} today, and you would miss it.` : '',
    plans.length ? `You have plans with ${plans.join(' and ')} today, and you would stand ${plans.length > 1 ? 'them' : 'somebody'} up.` : ''].filter(Boolean).join(' ')
}

export function SaturdayPanel({ theme, onClose }: GameModalProps) {
  const now = useClock()
  const state = relationships.use()
  const out = outNow(state)
  const at = evenedAt(state)
  const close = () => { if (now) later.set(currentRun(), now.date); onClose() }
  // The last tram waits for an answer.
  const { host, overlayProps } = useModalShell(at ? () => undefined : close)
  if (!host || !now || (!out.length && !at)) return null
  const go = (start: () => Promise<void>) => {
    onClose()
    // The landing only gives way to a scene once this window is down.
    setTimeout(() => { start().catch(() => { later.delete(currentRun()); showError({ code: 'SATURDAY_START', message: 'The tram did not leave just now. Try again in a moment.' }) }) }, 0)
  }
  const name = (charId: string) => character(charId)?.firstName ?? 'Somebody'
  const warn = at ? '' : warning(now.date)
  const evening = at ? parted(now.date) : ''
  return createPortal(<div className="vu-veil" data-theme={theme} {...overlayProps}>
    <section className="pa-items vu-paper pa-hearing" role="dialog" aria-modal="true" aria-label={at ? `Evening at ${name(at)}’s` : 'It’s Saturday'}>
      {at ? <>
        <h2>Evening at {name(at)}’s</h2>
        <p>You’re back at her place with sore feet. The last tram to Veridan leaves at nine.</p>
        {evening && <p className="pa-hearing-warn">{evening}</p>}
        <button type="button" className="vu-btn vu-btn--quiet" onClick={() => { go(() => stayIn(at)) }}><span>Stay the night</span><small>You’re back on Sunday morning</small></button>
        <button type="button" className="vu-btn vu-btn--quiet" onClick={() => { goHome(); onClose() }}><span>Take the last tram</span><small>You have the evening on campus</small></button>
      </> : <>
        <h2>It’s Saturday</h2>
        <p>{out.length > 1 ? 'They’re a tram ride away, in different directions, and you can only be in one place.' : `${name(out[0])} is a tram ride away, and she’s been counting the days.`} Going out there takes the whole day.</p>
        {out.map(charId => <button key={charId} type="button" className="vu-btn vu-btn--quiet" onClick={() => { go(() => goOut(charId)) }}>
          <span>Take the tram to {name(charId)}</span><small>{missed(state.away[charId].misses ?? 0)}</small></button>)}
        {warn && <p className="pa-hearing-warn">{warn}</p>}
        <button type="button" className="vu-btn vu-btn--primary vu-paper" onClick={close}>Not this week</button>
      </>}
    </section>
  </div>, host)
}

/** Opens the window by itself on a Saturday morning, and on the evening of one spent away. */
export function SaturdayOpener({ sceneMode, cinematic, covered, uiHidden, blocked, awaitingInput }: ScreenSlotProps['stageLayer']) {
  const now = useClock()
  const state = relationships.use()
  const at = evenedAt(state)
  const due = !!at || outNow(state).length > 0
  const date = now?.date
  const free = awaitingInput && !sceneMode && !cinematic && !covered && !uiHidden && !blocked && !interludeNow()
  const stranded = free && now?.time === 0 && state.trip?.date === date
  useEffect(() => { if (stranded) dropTrip() }, [stranded])
  // A window closed from outside, by a menu say, comes back while the evening still wants an answer.
  const [again, setAgain] = useState(0)
  useEffect(() => {
    if (!free || !due || (!at && later.get(currentRun()) === date)) return
    const timer = setTimeout(() => { openPanel(saturdayPanel); setAgain(count => count + 1) }, 700)
    return () => clearTimeout(timer)
  }, [free, due, at, date, again])
  return null
}

/** The way back to the window on that morning's landing. */
/** Her room, behind the evening's landing. Without a picture of it, the landing keeps its own. */
export function HerRoom({ sceneMode }: ScreenSlotProps['stageLayer']) {
  useClock()
  const at = evenedAt(relationships.use())
  const version = useSpriteVersion(at)
  if (!at || sceneMode) return null
  return <div className="pa-dean pa-her-room" aria-hidden="true">
    <img key={at} src={profileUrl(at, version).replace('expressions/profile.png', 'room_night.png')} alt="" data-shown onError={event => { event.currentTarget.style.display = 'none' }} />
  </div>
}

export function SaturdayTool({ Tool, visible }: ScreenSlotProps['landingTool']) {
  useClock()
  const out = outNow(relationships.use())
  if (!visible || !out.length || interludeNow()) return null
  return <Tool label="Take the tram out" onClick={() => { openPanel(saturdayPanel) }}><TramIcon /></Tool>
}

export const TramIcon = () => <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
  <rect x="5" y="3" width="14" height="14" rx="3" /><path d="M5 10h14M12 3v7M8.5 13.5h.01M15.5 13.5h.01M8 17l-2 4M16 17l2 4" />
</svg>

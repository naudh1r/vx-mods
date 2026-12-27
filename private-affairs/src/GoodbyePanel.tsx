import { useEffect } from 'react'
import { createPortal } from 'react-dom'
import { character, characterInfo, currentRun, interludeNow, openPanel, showError, useClock, useModalShell, type GameModalProps, type ScreenSlotProps } from '@vx/modkit/renderer'
import { goodbyePanel, leavingNow, seeOff } from './away'
import { relationships } from './preferences'
import type { Choice } from './stage'

/** Whose window the reader has put away, by run. A load is a run of its own, so it asks again. */
const later = new WeakMap<object, string>()

export function GoodbyePanel({ theme, onClose }: GameModalProps) {
  const now = useClock()
  const who = leavingNow(relationships.use())
  const close = () => { if (who) later.set(currentRun(), who); onClose() }
  const { host, overlayProps } = useModalShell(close)
  const npc = who ? character(who) : undefined
  if (!host || !now || !npc) return null
  const go = (choice: Choice) => {
    onClose()
    // The landing only gives way to a scene once this window is down.
    setTimeout(() => { seeOff(npc.charId, choice).catch(() => { later.delete(currentRun()); showError({ code: 'GOODBYE_START', message: 'The goodbye could not start just now. Try again in a moment.' }) }) }, 0)
  }
  const choices: [Choice, string, string][] = [
    ['with', 'Go with her', 'You give up your seat at VU'],
    ['money', 'Help her with money', 'Whatever you can spare, every week'],
    ['heart', 'Just be there for her', 'No money, but you have to keep in touch'],
    ['over', 'Let her go', characterInfo(npc.charId)?.flags.isLover ? 'You break up' : 'You lose touch']
  ]
  return createPortal(<div className="vu-veil" data-theme={theme} {...overlayProps}>
    <section className="pa-items vu-paper pa-hearing" role="dialog" aria-modal="true" aria-label={`${npc.firstName} leaves tonight`}>
      <h2>{npc.firstName} leaves tonight</h2>
      <p>Her tram goes at nine, and she won’t be coming back to VU. If you want to see her off, you should know what you’re going to tell her.</p>
      {choices.map(([choice, label, note]) =>
        <button key={choice} type="button" className="vu-btn vu-btn--quiet" onClick={() => { go(choice) }}><span>{label}</span><small>{note}</small></button>)}
      <p className="pa-hearing-warn">If you spend the evening on something else, she leaves without a goodbye.</p>
      <button type="button" className="vu-btn vu-btn--primary vu-paper" onClick={close}>Not now</button>
    </section>
  </div>, host)
}

/** Opens the window by itself on somebody's last evening. */
export function GoodbyeOpener({ sceneMode, cinematic, covered, uiHidden, blocked, awaitingInput }: ScreenSlotProps['stageLayer']) {
  useClock()
  const who = leavingNow(relationships.use())
  const free = awaitingInput && !sceneMode && !cinematic && !covered && !uiHidden && !blocked && !interludeNow()
  useEffect(() => {
    if (!free || !who || later.get(currentRun()) === who) return
    const timer = setTimeout(() => { openPanel(goodbyePanel) }, 700)
    return () => clearTimeout(timer)
  }, [free, who])
  return null
}

/** The way back to the window on that evening's landing. */
export function GoodbyeTool({ Tool, visible }: ScreenSlotProps['landingTool']) {
  useClock()
  const who = leavingNow(relationships.use())
  const name = who && character(who)?.firstName
  if (!visible || !name || interludeNow()) return null
  return <Tool label={`See ${name} off`} onClick={() => { openPanel(goodbyePanel) }}>
    <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <rect x="5" y="3" width="14" height="14" rx="3" /><path d="M5 10h14M12 3v7M8.5 13.5h.01M15.5 13.5h.01M8 17l-2 4M16 17l2 4" />
    </svg>
  </Tool>
}

import { useEffect } from 'react'
import { createPortal } from 'react-dom'
import { currentRun, interludeNow, openPanel, useClock, useModalShell, type GameModalProps, type ScreenSlotProps } from '@vx/modkit/renderer'
import { lettersOf } from './letters'
import { relationships, type State } from './preferences'
import { proofPanel, refuseSample, sampleDue } from './proof'

/** The morning on which the reader has put the window away, by run. A load is a run of its own, so it asks again. */
const later = new WeakMap<object, number>()

/** Whose test takes its last sample this morning. */
const lastChance = (now: { date: number; time: number } | null | undefined, state: State) => {
  const carrier = now?.time === 0 ? sampleDue(now.date, state) : undefined
  return carrier !== undefined && state.cases[carrier].test!.by === now!.date ? carrier : undefined
}

export function ProofPanel({ theme, onClose }: GameModalProps) {
  const now = useClock()
  const carrier = lastChance(now, relationships.use())
  const close = () => { if (now) later.set(currentRun(), now.date); onClose() }
  const { host, overlayProps } = useModalShell(close)
  if (!host || !now || carrier === undefined) return null
  return createPortal(<div className="vu-veil" data-theme={theme} {...overlayProps}>
    <section className="pa-items vu-paper pa-hearing" role="dialog" aria-modal="true" aria-label="Your DNA test">
      <h2>Last morning for your DNA test</h2>
      <p>Student Health is still waiting for your sample. You can go and give it this morning, under Relax.</p>
      <button type="button" className="vu-btn vu-btn--quiet" onClick={() => { refuseSample(carrier); close() }}><span>Refuse the test</span><small>The Dean will want to know why</small></button>
      <p className="pa-hearing-warn">If you spend the morning on something else, it counts as refusing.</p>
      <button type="button" className="vu-btn vu-btn--primary vu-paper" onClick={close}>Got it</button>
    </section>
  </div>, host)
}

/** Opens the window by itself on the last morning, after any letter still to be read. */
export function ProofOpener({ sceneMode, cinematic, covered, uiHidden, blocked, awaitingInput }: ScreenSlotProps['stageLayer']) {
  const now = useClock()
  const state = relationships.use()
  const due = !!now && lastChance(now, state) !== undefined && lettersOf(now.date, state).every(({ letter }) => letter.read)
  const date = now?.date
  const free = awaitingInput && !sceneMode && !cinematic && !covered && !uiHidden && !blocked && !interludeNow()
  useEffect(() => {
    if (!free || !due || later.get(currentRun()) === date) return
    const timer = setTimeout(() => { openPanel(proofPanel) }, 700)
    return () => clearTimeout(timer)
  }, [free, due, date])
  return null
}

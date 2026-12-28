import { createPortal } from 'react-dom'
import { character, showError, useClock, useModalShell, useScene, type GameModalProps, type ScreenSlotProps } from '@vx/modkit/renderer'
import { attend, companions, dueNow, looks, office } from './hearing'
import { relationships } from './preferences'
import { moods, stage } from './stage'

export function HearingPanel({ theme, onClose }: GameModalProps) {
  const now = useClock()
  const state = relationships.use()
  const { host, overlayProps } = useModalShell(onClose)
  const carriers = dueNow(state)
  if (!host || !now || !carriers.length) return null
  const called = carriers.flatMap(carrier => character(carrier)?.firstName ?? [])
  const go = (by?: string) => {
    onClose()
    // The landing only gives way to a scene once this window is down.
    setTimeout(() => { attend(by).catch(() => { showError({ code: 'HEARING_START', message: 'The hearing could not start just now. Try again from the letter in My stuff.' }) }) }, 0)
  }
  return createPortal(<div className="vu-veil" data-theme={theme} {...overlayProps}>
    <section className="pa-items vu-paper pa-hearing" role="dialog" aria-modal="true" aria-label="Your hearing">
      <h2>Your {carriers.some(carrier => state.cases[carrier].test) ? 'second hearing' : 'hearing'} is at 10 this morning</h2>
      <p>The Dean is expecting you in his office. You may bring one person to speak for you.{called.length > 0 && ` ${called.join(' and ')} ${called.length > 1 ? 'have' : 'has'} been called in too, and will come with you.`}</p>
      <button type="button" className="vu-btn vu-btn--quiet" onClick={() => { go() }}>{called.length ? 'Bring nobody else' : 'Go alone'}</button>
      {companions(now.date, carriers, state).map(({ npc, note, free }) =>
        <button key={npc.charId} type="button" className="vu-btn vu-btn--quiet" disabled={!free} onClick={() => { go(npc.charId) }}>
          <span>Bring {npc.firstName}</span>{note && <small>{note}</small>}
        </button>)}
      <p className="pa-hearing-warn">If you spend the morning on something else, the hearing goes on without you.</p>
      <button type="button" className="vu-btn vu-btn--primary vu-paper" onClick={onClose}>Not now</button>
    </section>
  </div>, host)
}

/** The Dean behind his desk, for as long as the scene stands in his office. */
export function DeanAtDesk({ sceneMode }: ScreenSlotProps['stageLayer']) {
  const { hearing } = stage.use()
  const here = useScene(view => !!view?.active && view.background === office.name)
  const at = useScene(view => view?.line ? view.lines.findLastIndex(line => line.text === view.line!.text) : -1)
  if (!hearing || !sceneMode || !here) return null
  const mood = hearing.notes.findLast(note => note.at <= at)?.mood ?? 'stern'
  return <div className="pa-dean" aria-hidden="true">
    {moods.map(one => <img key={one} src={looks[one]} alt="" data-shown={one === mood || undefined} />)}
  </div>
}

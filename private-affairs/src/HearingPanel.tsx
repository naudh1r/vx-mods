import { useState } from 'react'
import { createPortal } from 'react-dom'
import { character, showError, useClock, useModalShell, useScene, type GameModalProps, type ScreenSlotProps } from '@vx/modkit/renderer'
import { attend, companions, dueNow, looks, office } from './hearing'
import { Face } from './Face'
import { relationships } from './preferences'
import { moods, stage } from './stage'

export function HearingPanel({ theme, onClose }: GameModalProps) {
  const now = useClock()
  const state = relationships.use()
  const { host, overlayProps } = useModalShell(onClose)
  const [chosen, setChosen] = useState<string>()
  const carriers = dueNow(state)
  if (!host || !now || !carriers.length) return null
  const called = carriers.flatMap(carrier => character(carrier) ?? [])
  const may = companions(now.date, carriers, state)
  const by = may.find(({ npc, free }) => free && npc.charId === chosen)?.npc
  const beside = [...called, ...(by ? [by] : [])].map(npc => npc.firstName)
  const go = () => {
    onClose()
    // The landing only gives way to a scene once this window is down.
    setTimeout(() => { attend(by?.charId).catch(() => { showError({ code: 'HEARING_START', message: 'The hearing could not start just now. Try again in a moment.' }) }) }, 0)
  }
  return createPortal(<div className="vu-veil" data-theme={theme} {...overlayProps}>
    <section className="pa-items vu-paper pa-hearing pa-summons" role="dialog" aria-modal="true" aria-label="Your hearing">
      <h2>Your {carriers.some(carrier => state.cases[carrier].test && !state.cases[carrier].test!.asked) ? 'second hearing' : 'hearing'} is at 10 this morning</h2>
      <p>The Dean is expecting you in his office.{may.length > 0 && ' You may bring one person to speak for you.'}</p>
      {(called.length > 0 || may.length > 0) && <div className="pa-bench">
        {called.length > 0 && <div>
          <h3>Called in with you</h3>
          <div className="pa-seats">{called.map(npc => <div key={npc.charId} className="pa-seat"><Face charId={npc.charId} /></div>)}</div>
        </div>}
        {may.length > 0 && <div>
          <h3>Bring somebody</h3>
          <div className="pa-seats">{may.map(({ npc, note, free }) =>
            <button key={npc.charId} type="button" className="pa-seat" aria-pressed={by === npc} disabled={!free} onClick={() => { setChosen(by === npc ? undefined : npc.charId) }}>
              <Face charId={npc.charId} />{note && <small>{note}</small>}
            </button>)}</div>
        </div>}
      </div>}
      <p className="pa-hearing-warn">If you spend the morning on something else, the hearing goes on without you.</p>
      <div className="pa-bench-foot">
        <button type="button" className="vu-btn vu-btn--quiet" onClick={onClose}>Not now</button>
        <button type="button" className="vu-btn vu-btn--primary vu-paper" onClick={go}>{beside.length ? `Go with ${beside.length > 1 ? `${beside.slice(0, -1).join(', ')} and ${beside.at(-1)}` : beside[0]}` : 'Go alone'}</button>
      </div>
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

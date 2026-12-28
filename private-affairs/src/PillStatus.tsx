import { useState } from 'react'
import { scene, useClock, useGameFacts, useSceneActive, type ProfileTabProps } from '@vx/modkit/renderer'
import { longDate } from './letters'
import { readerGenderOf } from '@vx/modkit/shared'
import { remaining } from './pills'
import { relationships } from './preferences'
import { id } from './mod'

export function PillStatus({ itemCount }: Pick<ProfileTabProps, 'itemCount'>) {
  const now = useClock()
  const { readerPronouns, playthroughId } = useGameFacts()
  const state = relationships.use()
  const inScene = useSceneActive()
  const [confirm, setConfirm] = useState(false)
  if (!now || !playthroughId || readerGenderOf(readerPronouns) !== 'female') return null
  const days = remaining(now.date, state.until)
  if (state.known && !days) return null
  const spare = itemCount(`mod:${id}:pills`)
  function stop() {
    if (scene()?.active || scene()?.ending || scene()?.over || relationships.read() !== state) return
    relationships.set({ ...state, until: undefined, reminded: undefined })
    setConfirm(false)
  }
  return (
    <section className="pa-pills">
      <div>
        <div className="vu-bb-section">Birth control · {days ? 'Active' : 'Inactive'}</div>
        <p>{days && now
          ? `${days} ${days === 1 ? 'day' : 'days'} left · ${spare ? 'Auto-refill' : 'Expires'} ${longDate(now.date + days, now.season)} · ${spare} spare`
          : 'Start a 28-day pack from My Stuff on the landing.'}</p>
      </div>
      {days > 0 && !inScene && (confirm ? <>
        <button className="vu-btn vu-btn--quiet" onClick={() => setConfirm(false)}>Cancel</button>
        <button className="vu-btn vu-btn--primary" onClick={stop}>Discard pack</button>
      </> : <button className="vu-btn vu-btn--quiet" onClick={() => setConfirm(true)}>Stop pills</button>)}
    </section>
  )
}

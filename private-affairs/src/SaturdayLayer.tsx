import { useEffect } from 'react'
import { currentRun, interludeNow, profileUrl, useClock, useSpriteVersion, type ScreenSlotProps } from '@vx/modkit/renderer'
import { relationships } from './preferences'
import { dropTrip, goHome, stayIn, stayingAt } from './saturdays'

/** The evening whose scene has been begun already, by run. */
const begun = new WeakMap<object, number>()

/** Goes on with the evening at hers by itself, once its opening has been read. */
export function EveningOpener({ sceneMode, cinematic, covered, uiHidden, blocked, awaitingInput }: ScreenSlotProps['stageLayer']) {
  const now = useClock()
  const state = relationships.use()
  const at = stayingAt(state)
  const free = awaitingInput && !sceneMode && !cinematic && !covered && !uiHidden && !blocked && !interludeNow()
  const stranded = free && !!now && state.trip?.date === now.date && state.trip.from === now.time
  useEffect(() => { if (stranded) dropTrip() }, [stranded])
  const date = now?.date
  useEffect(() => {
    if (!free || !at || date === undefined) return
    // An evening that never got going, or was given up on, is spent on campus instead.
    if (begun.get(currentRun()) === date) return goHome()
    const timer = setTimeout(() => { begun.set(currentRun(), date); stayIn(at).catch(goHome) }, 500)
    return () => clearTimeout(timer)
  }, [free, at, date])
  return null
}

/** Her room, behind the evening's landing. Without a picture of it, the landing keeps its own. */
export function HerRoom({ sceneMode }: ScreenSlotProps['stageLayer']) {
  useClock()
  const at = stayingAt(relationships.use())
  const version = useSpriteVersion(at)
  if (!at || sceneMode) return null
  return <div className="pa-dean pa-her-room" aria-hidden="true">
    <img key={at} src={profileUrl(at, version).replace('expressions/profile.png', 'room_night.png')} alt="" data-shown onError={event => { event.currentTarget.style.display = 'none' }} />
  </div>
}

export const TramIcon = () => <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
  <rect x="5" y="3" width="14" height="14" rx="3" /><path d="M5 10h14M12 3v7M8.5 13.5h.01M15.5 13.5h.01M8 17l-2 4M16 17l2 4" />
</svg>

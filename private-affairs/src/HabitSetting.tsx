import { scene, useClock, useGameFacts, useSceneActive } from '@vx/modkit/renderer'
import { readerGenderOf } from '@vx/modkit/shared'
import { remaining } from './pills'
import { habits, relationships, type Habit } from './preferences'

const hints: Record<Habit, string> = {
  ask: 'Only what the scene shows is recorded.',
  condoms: 'If a scene never mentions protection, one of your condoms is used.',
  without: 'If a scene never mentions protection, it counts as unprotected when your partner is fine with that.'
}

export function HabitSetting() {
  const { readerPronouns } = useGameFacts()
  const now = useClock()
  const { habit, until } = relationships.use()
  const inScene = useSceneActive()
  const gender = readerGenderOf(readerPronouns)
  function choose(next: Habit) {
    const view = scene()
    if (view?.active || view?.ending || view?.over) return
    relationships.set({ ...relationships.read(), habit: next })
  }
  return (
    <section className="pa-habit" aria-label="My protection">
      <div className="vu-bb-section">My protection{inScene ? ' · Locked during a scene' : ''}</div>
      <div className="pa-habit-row">
        {(Object.keys(habits) as Habit[]).map(key => (
          <button type="button" key={key} className="vu-btn vu-btn--quiet" aria-pressed={habit === key}
            disabled={inScene} onClick={() => choose(key)}>{habits[key]}</button>
        ))}
      </div>
      <p>{hints[habit]}{habit !== 'ask' && ' What the scene shows always comes first, and your partner can say no.'}</p>
      {habit === 'without' && gender === 'female' && now && !remaining(now.date, until) &&
        <p><strong>You have no active pill pack, so this can carry a risk.</strong></p>}
      {habit !== 'ask' && gender === null &&
        <p>With they/them pronouns, only what the scene shows is recorded.</p>}
    </section>
  )
}

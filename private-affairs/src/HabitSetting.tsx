import { scene, useClock, useGameFacts, useSceneActive } from '@vx/modkit/renderer'
import { readerGenderOf } from '@vx/modkit/shared'
import { readerCovered } from './pills'
import { habits, relationships, type Habit } from './preferences'

const rest = ' What the scene shows always comes first, and your partner can say no.'
/** The mark of each choice, what it comes down to, and the whole of it. */
const choices: Record<Habit, { mark: string; short: string; hint: string }> = {
  ask: { mark: '💬', short: 'The scene decides', hint: 'Only what the scene shows is recorded.' },
  condoms: { mark: '🛡️', short: 'Uses one of yours', hint: `If a scene never mentions protection, one of your condoms is used.${rest}` },
  without: { mark: '🔥', short: 'If they’re okay with it', hint: `If a scene never mentions protection, it counts as unprotected when your partner is fine with that.${rest}` }
}

export function HabitSetting() {
  const { readerPronouns } = useGameFacts()
  const now = useClock()
  const state = relationships.use()
  const { habit } = state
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
          <div className="pa-choice" key={key}>
            <button type="button" className="vu-item vu-paper" aria-pressed={habit === key} aria-describedby={`pa-habit-${key}`}
              disabled={inScene} onClick={() => choose(key)}>
              <span className="vu-item-pocket" aria-hidden="true">{choices[key].mark}</span>
              <span className="vu-item-body">
                <span className="vu-item-name">{habits[key]}</span>
                <span className="vu-item-desc">{choices[key].short}</span>
              </span>
            </button>
            <span className="pa-tip" role="tooltip" id={`pa-habit-${key}`}>{choices[key].hint}</span>
          </div>
        ))}
      </div>
      {habit === 'without' && gender === 'female' && now && !readerCovered(now.date, state) &&
        <p><strong>The pill doesn’t protect you right now, so this can carry a risk.</strong></p>}
      {habit !== 'ask' && gender === null &&
        <p>With they/them pronouns, only what the scene shows is recorded.</p>}
    </section>
  )
}

import { genderOf } from '@vx/modkit/shared'
import { CycleTracker } from './CycleTracker'
import { expecting, shownCycle } from './expecting'
import { Card, characterInfo, useClock, useCharacterInfo, useCharacter, type ContactTab, type ContactTabProps } from '@vx/modkit/renderer'
import { awayStanding } from './away'
import { writtenOut } from './dates'
import { id } from './mod'
import { knownBy } from './rumors'
import { condomLabels, knownPreference, labels, relationships } from './preferences'
import './private.css'

function PrivatePanel({ charId }: ContactTabProps) {
  const npc = useCharacter(charId)
  const state = relationships.use()
  const now = useClock()
  const info = useCharacterInfo(charId)
  const cycle = npc && now && shownCycle(npc, info, now.date, state)
  const choice = npc && knownPreference(npc, state)
  const pregnant = now && !state.endings[charId] && Object.hasOwn(state.told, charId) ? expecting(charId, now.date, state) : undefined
  const decision = state.decisions[charId]
  const standing = decision?.known ? standings[decision.what]
    : decision?.was ? standings[decision.was] : 'Undecided'
  const away = now ? awayStanding(charId, now.date, state) : undefined
  const ending = state.endings[charId]
  const over = ending?.how === 'ended' && ending.knew && ending.known ? ending : undefined
  // Hers to say: until she has, the tab stands as it did.
  const before = ending?.knew && !ending.known ? ending.before : undefined
  const talk = state.rumors[charId]?.aired ? ' · Everyone’s talking' : ''
  const others = knownBy(charId, state)
  const last = Object.hasOwn(state.last, charId) ? state.last[charId] : null
  return (
    <Card label="Private Affairs" className="vu-contact-card--profile pa-contact">
      <div className="vu-contact-field">
        <h4 className="vu-contact-sub">Protection preference</h4>
        <strong>{choice ? labels[choice] : 'Unknown'}</strong>
        <span>{choice ? 'A preference alone doesn’t confirm protection was used.'
          : 'You haven’t learned their preference yet. Try asking about protection.'}</span>
      </div>
      <div className="vu-contact-field">
        <h4 className="vu-contact-sub">Last time together</h4>
        <strong>{last ? writtenOut(last, now) : 'Date unknown'}</strong>
        {last && state.outcomes[charId] && <span>{state.outcomes[charId].broke ? 'Condom broke' : state.outcomes[charId].removed ? 'Condom taken off' : condomLabels[state.outcomes[charId].condom]}{state.outcomes[charId].assumed ? ' · Your default' : ''}</span>}
      </div>
      {npc && genderOf(npc) === "female" && <div className="vu-contact-field">
        <h4 className="vu-contact-sub">Birth control pills</h4>
        <strong>{state.sharedPills[charId] !== true ? "Not shared" : state.pills[charId] ? "Active" : "Inactive"}</strong>
      </div>}
      {pregnant && <div className="vu-contact-field">
        <h4 className="vu-contact-sub">Pregnancy</h4>
        <strong>Pregnant, week {pregnant.week}</strong>
        <span>Told you on {writtenOut(state.told[charId], now)}{away ? '' : ` · ${standing}`}{talk}</span>
        {others.length > 0 && <span>Also known by {others.join(', ')}</span>}
      </div>}
      {away && <div className="vu-contact-field">
        <h4 className="vu-contact-sub">Leaving VU</h4>
        <strong>Expelled</strong>
        <span>{away}</span>
      </div>}
      {before && now && <div className="vu-contact-field">
        <h4 className="vu-contact-sub">Pregnancy</h4>
        <strong>Pregnant, week {Math.floor(Math.max(0, now.date - before.since - before.paused) / 7) + 1}</strong>
        <span>Told you on {writtenOut(before.told, now)} · {before.what ? standings[before.what] : 'Undecided'}{talk}</span>
        {others.length > 0 && <span>Also known by {others.join(', ')}</span>}
      </div>}
      {over && <div className="vu-contact-field">
        <h4 className="vu-contact-sub">Pregnancy</h4>
        <strong>Ended</strong>
        <span>{writtenOut(over.date, now)}</span>
      </div>}
      {!pregnant && !before && cycle && (state.sharedCycles[charId] === true
        ? <CycleTracker cycle={cycle} />
        : <div className="vu-contact-field"><h4 className="vu-contact-sub">Cycle tracker</h4><strong>Not shared</strong></div>)}
    </Card>
  )
}

const standings = { register: 'Registered', hide: 'Not registered', end: 'Ending it' } as const

export const privateTab: ContactTab = {
  id,
  label: 'Private Affairs',
  shown: ({ charId }) => characterInfo(charId)?.flags.hadSex === true,
  Panel: PrivatePanel
}

import { useState } from 'react'
import { genderOf } from '@vx/modkit/shared'
import { CycleTracker } from './CycleTracker'
import { Expecting } from './ExpectingCard'
import { expecting, shownCycle } from './expecting'
import { Card, characterInfo, useClock, useCharacterInfo, useCharacter, type ContactTab, type ContactTabProps, type ScreenTheme } from '@vx/modkit/renderer'
import { awayStanding } from './away'
import { shownOnPage } from './couples'
import { ageOf, babyOf, unnamed } from './birth'
import { NamePanel } from './NamePanel'
import { writtenOut } from './dates'
import { id } from './mod'
import { npcCovered } from './pills'
import { reasonLabel } from './pillReasons'
import { longDate } from './letters'
import { condomLabels, knownPreference, labels, relationships } from './preferences'
import './private.css'

function PrivatePanel({ charId }: ContactTabProps) {
  const npc = useCharacter(charId)
  const state = relationships.use()
  const now = useClock()
  const [naming, setNaming] = useState<ScreenTheme>()
  const info = useCharacterInfo(charId)
  const cycle = npc && now && shownCycle(npc, info, now.date, state)
  const choice = npc && knownPreference(npc, state)
  const pregnant = now && !state.endings[charId] && Object.hasOwn(state.told, charId) ? expecting(charId, now.date, state) : undefined
  const theirs = now ? shownOnPage(charId, now.date, state) : undefined
  const decision = state.decisions[charId]
  const away = now ? awayStanding(charId, now.date, state) : undefined
  const ending = state.endings[charId]
  const over = ending?.how === 'ended' && ending.knew && ending.known ? ending : undefined
  // Hers to say: until she has, the tab stands as it did.
  const before = ending?.knew && !ending.known ? ending.before : undefined
  const pills = npc && now && state.sharedPills[charId] === true ? { taking: state.pills[charId] === true, covered: npcCovered(npc, now.date, state), why: reasonLabel(state.pillsWhy[charId]) } : undefined
  const pillNote = pills && now && [pills.covered !== pills.taking && `${pills.taking ? 'Works from' : 'Wears off on'} ${longDate(state.pillsFrom[charId], now.season)}`, pills.why].filter(Boolean).join(' · ')
  // A baby the reader has only heard of is hers to tell of first.
  const child = babyOf(charId, state)
  const baby = now && child?.knows && (child.said || child.came === 'there' || child.came === 'late') ? child : undefined
  const last = Object.hasOwn(state.last, charId) ? state.last[charId] : null
  return (
    <Card label="Private Affairs" className="vu-contact-card--profile pa-contact">
      {pregnant && now && <Expecting charId={charId} along={pregnant.along} told={state.told[charId]} what={decision?.known ? decision.what : decision?.was} now={now} state={state} />}
      {baby && now && <div className="vu-contact-field">
        <h4 className="vu-contact-sub">Your baby</h4>
        <strong>{baby.name ?? 'No name yet'}</strong>
        <span>{[baby.sex && (baby.sex === 'boy' ? 'Boy' : 'Girl'), ageOf(baby.on, now.date), baby.on >= 0 && `born ${longDate(baby.on, now.season)}`].filter(Boolean).join(' · ')}</span>
        {unnamed(state).includes(charId) && <button type="button" className="vu-btn vu-btn--quiet pa-name-it" onClick={event => { setNaming(event.currentTarget.closest<HTMLElement>('[data-theme]')?.dataset.theme === 'night' ? 'night' : 'day') }}>{baby.name ? 'Change the name' : 'Name your baby'}</button>}
        {naming && <NamePanel theme={naming} arg={charId} onClose={() => { setNaming(undefined) }} />}
      </div>}
      {before && now && <Expecting charId={charId} along={Math.max(0, now.date - before.since - before.paused)} told={before.told} what={before.what} now={now} state={state} />}
      <div className="vu-contact-field">
        <h4 className="vu-contact-sub">Protection preference</h4>
        <strong>{choice ? labels[choice] : 'Unknown'}</strong>
        <span>{choice ? 'A preference alone doesn’t confirm protection was used.'
          : 'You haven’t learned their preference yet. Try asking about protection.'}</span>
      </div>
      <div className="vu-contact-field">
        <h4 className="vu-contact-sub">Last time together</h4>
        <strong>{last ? writtenOut(last, now) : 'Date unknown'}</strong>
        {last && state.outcomes[charId] && <span>{state.outcomes[charId].broke ? 'Condom broke' : state.outcomes[charId].removed ? 'Condom taken off' : condomLabels[state.outcomes[charId].condom]}{state.outcomes[charId].finish ? state.outcomes[charId].finish === 'out' ? ' · Pulled out' : ' · Finished inside' : ''}{state.outcomes[charId].assumed ? ' · Your default' : ''}</span>}
      </div>
      {npc && genderOf(npc) === "female" && <div className="vu-contact-field">
        <h4 className="vu-contact-sub">Birth control pills</h4>
        <strong>{!pills ? 'Not shared' : pills.covered === pills.taking ? pills.taking ? 'Active' : 'Inactive' : pills.taking ? 'Just started' : 'Just stopped'}</strong>
        {pillNote && <span>{pillNote}</span>}
      </div>}
      {away && <div className="vu-contact-field">
        <h4 className="vu-contact-sub">{state.away[charId].moved ? 'Where she lives' : 'Leaving VU'}</h4>
        <strong>{state.away[charId].moved ? 'Moved out' : 'Expelled'}</strong>
        <span>{away}</span>
      </div>}
      {over && <div className="vu-contact-field">
        <h4 className="vu-contact-sub">Pregnancy</h4>
        <strong>Ended</strong>
        <span>{writtenOut(over.date, now)}</span>
      </div>}
      {theirs && <div className="vu-contact-field">
        <h4 className="vu-contact-sub">Pregnancy</h4>
        <strong>{theirs.him ? `${theirs.him} is the father` : 'Father not known yet'}</strong>
        <span>{[`Week ${theirs.week}`, theirs.result !== undefined && `DNA result around ${longDate(theirs.result, now!.season)}`].filter(Boolean).join(' · ')}</span>
      </div>}
      {!pregnant && !before && !theirs && cycle && (state.sharedCycles[charId] === true
        ? <CycleTracker cycle={cycle} />
        : <div className="vu-contact-field"><h4 className="vu-contact-sub">Cycle tracker</h4><strong>Not shared</strong></div>)}
    </Card>
  )
}

export const privateTab: ContactTab = {
  id,
  label: 'Private Affairs',
  shown: ({ charId }) => characterInfo(charId)?.flags.hadSex === true,
  Panel: PrivatePanel
}

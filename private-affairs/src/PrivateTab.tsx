import { useState } from 'react'
import { genderOf } from '@vx/modkit/shared'
import { CycleTracker } from './CycleTracker'
import { Expecting } from './ExpectingCard'
import { shownCycle } from './expecting'
import { Card, Locked, useClock, useCharacterInfo, useCharacter, type ContactTab, type ContactTabProps, type ScreenTheme } from '@vx/modkit/renderer'
import { awayStanding } from './away'
import { shownOnPage } from './couples'
import { ageOf, unnamed } from './birth'
import { NamePanel } from './NamePanel'
import { BookingList, sharedFamily, upcoming } from './ProfileDetails'
import { dayOf, writtenOut } from './dates'
import { id } from './mod'
import { npcCovered } from './pills'
import { reasonLabel } from './pillReasons'
import { longDate } from './letters'
import { knownPreference, labels, lastTime, relationships } from './preferences'
import './private.css'

function LockedField({ label }: { label: string }) {
  return (
    <div className="vu-contact-field">
      <h4 className="vu-contact-sub">{label}</h4>
      <Locked>??? — Unlocked after adding</Locked>
    </div>
  )
}

function CyclePlaceholder({ locked }: { locked: boolean }) {
  return (
    <section className="pa-cycle" aria-label="Cycle tracker">
      <div className="vu-bb-section">Cycle tracker</div>
      {locked ? <Locked>??? — Unlocked after adding</Locked> : <strong>Not shared</strong>}
    </section>
  )
}

function LockedFields({ charId }: ContactTabProps) {
  const npc = useCharacter(charId)
  const female = npc && genderOf(npc) === 'female'
  return (
    <>
      {female && <CyclePlaceholder locked />}
      <div className="pa-columns">
        <section>
          <LockedField label="Protection preference" />
          {female && <LockedField label="Birth control pills" />}
        </section>
        <section><LockedField label="Your history" /></section>
      </div>
    </>
  )
}

function ContactDetails({ charId }: ContactTabProps) {
  const npc = useCharacter(charId)
  const state = relationships.use()
  const now = useClock()
  const [naming, setNaming] = useState<ScreenTheme>()
  const info = useCharacterInfo(charId)
  const cycle = npc && now && shownCycle(npc, info, now.date, state)
  const choice = npc && knownPreference(npc, state)
  const { pregnancy, baby } = now ? sharedFamily(charId, now.date, state) : {}
  const bookings = now ? upcoming(now, state).filter(row => row.people.includes(charId)) : []
  const theirs = now ? shownOnPage(charId, now.date, state) : undefined
  const away = now ? awayStanding(charId, now.date, state) : undefined
  const ending = state.endings[charId]
  const over = ending?.how === 'ended' && ending.knew && ending.known ? ending : undefined
  const pills = npc && now && state.sharedPills[charId] === true ? { taking: state.pills[charId] === true, covered: npcCovered(npc, now.date, state), why: reasonLabel(state.pillsWhy[charId]) } : undefined
  const pillNote = pills && now && [pills.covered !== pills.taking && `${pills.taking ? 'Works from' : 'Wears off on'} ${longDate(state.pillsFrom[charId], now.season)}`, pills.why].filter(Boolean).join(' · ')
  const last = Object.hasOwn(state.last, charId) ? state.last[charId] : null
  const history = [
    ...state.gifts.filter(gift => gift.to === charId).map(gift => {
      const date = Math.floor(gift.slot / 2)
      return {
        date: gift.term === state.term ? date : undefined,
        when: longDate(date, gift.season) + (gift.term === state.term ? '' : ' · Semester ' + (gift.term + 1)),
        title: gift.item === 'blindfold' ? 'Accepted your blindfold' : 'Accepted your vibrator',
        key: [gift.term, gift.slot, gift.item].join('/')
      }
    }).reverse(),
    { date: last ? dayOf(last, now) : undefined, when: last ? writtenOut(last, now) : info?.flags.hadSex ? 'Date unknown' : 'Not yet',
      title: 'Last time together', note: last && state.outcomes[charId] ? lastTime(state.outcomes[charId]) : '' },
    ...(pregnancy ? [{ date: dayOf(pregnancy.told, now), when: writtenOut(pregnancy.told, now), title: 'Told you about the pregnancy' }] : []),
    ...(over ? [{ date: dayOf(over.date, now), when: writtenOut(over.date, now), title: 'Pregnancy ended' }] : []),
    ...(baby && now && baby.on >= 0 ? [{ date: baby.on, when: longDate(baby.on, now.season), title: baby.name ? baby.name + ' was born' : 'Your baby was born' }] : [])
  ].sort((a, b) => (b.date ?? -1) - (a.date ?? -1))
  return (
    <>
      {pregnancy && now && <Expecting charId={charId} {...pregnancy} now={now} state={state} />}
      {!pregnancy && !theirs && cycle && (state.sharedCycles[charId] === true
        ? <CycleTracker cycle={cycle} />
        : <CyclePlaceholder locked={false} />)}
      {baby && now && <div className="vu-contact-field">
        <h4 className="vu-contact-sub">{now.date - baby.on >= 365 ? 'Your child' : 'Your baby'}</h4>
        <strong>{baby.name ?? 'No name yet'}</strong>
        <span>{[baby.sex && (baby.sex === 'boy' ? 'Boy' : 'Girl'), ageOf(baby.on, now.date), baby.on >= 0 && `born ${longDate(baby.on, now.season)}`].filter(Boolean).join(' · ')}</span>
        {unnamed(state).includes(charId) && <button type="button" className="vu-btn vu-btn--quiet pa-name-it" onClick={event => { setNaming(event.currentTarget.closest<HTMLElement>('[data-theme]')?.dataset.theme === 'night' ? 'night' : 'day') }}>{baby.name ? 'Change the name' : 'Name your baby'}</button>}
        {naming && <NamePanel theme={naming} arg={charId} onClose={() => { setNaming(undefined) }} />}
      </div>}
      {theirs && <div className="vu-contact-field">
        <h4 className="vu-contact-sub">Pregnancy</h4>
        <strong>{theirs.him ? `${theirs.him} is the father` : 'Father not known yet'}</strong>
        <span>{[`Week ${theirs.week}`, theirs.result !== undefined && `DNA result around ${longDate(theirs.result, now!.season)}`].filter(Boolean).join(' · ')}</span>
      </div>}
      <div className="pa-columns">
        <section>
          <div className="vu-contact-field">
            <h4 className="vu-contact-sub">Protection preference</h4>
            <strong>{choice ? labels[choice] : 'Unknown'}</strong>
            <span>{choice ? 'A preference alone doesn’t confirm protection was used.'
              : 'You haven’t learned their preference yet. Try asking about protection.'}</span>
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
        </section>
        <section>
          {now && <BookingList rows={bookings} now={now} />}
          <h4 className="vu-contact-sub">Your history</h4>
          <ol className="pa-history">
            {history.map(entry => <li key={'key' in entry ? entry.key : entry.title}>
              <b>{entry.when}</b>
              <div>{entry.title}</div>
              {'note' in entry && entry.note && <span>{entry.note}</span>}
            </li>)}
          </ol>
        </section>
      </div>
    </>
  )
}

function PrivatePanel(props: ContactTabProps) {
  return (
    <Card label="Private Affairs" className="vu-contact-card--profile pa-contact">
      {props.isContact ? <ContactDetails {...props} /> : <LockedFields {...props} />}
    </Card>
  )
}

export const privateTab: ContactTab = {
  id,
  label: 'Private Affairs',
  shown: () => true,
  Panel: PrivatePanel
}

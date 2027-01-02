import { useState } from 'react'
import { character, characterInfo, formatShortGameDate, useRosterIds, useCharacter, useCharacterInfo, useClock, useProfileImageUrl, type ProfileTab, type ProfileTabProps } from '@vx/modkit/renderer'
import { affectionFor, relationshipTagOf } from '@vx/modkit/shared'
import { PillStatus } from './PillStatus'
import { HabitSetting } from './HabitSetting'
import { PregnancyStatus } from './Pregnancy'
import { PlayerCycle } from './CycleTracker'
import { BookingList, sharedFamily, upcoming } from './ProfileDetails'
import { ageOf } from './birth'
import { dayOf, writtenOut } from './dates'
import { id } from './mod'
import { lastTime, relationships } from './preferences'
import { velvet } from './velvet'

const categories = [
  ['Protection', ['classic', 'premium']],
  ['Contraception and tests', ['pills', 'emergency', 'test']],
  ['Menstrual care', ['pads', 'tampons', 'liners', 'cup']],
  ['Intimate accessories', ['lubricant', 'oil', 'vibrator', 'blindfold']]
] as const

export function Inventory({ itemCount }: Pick<ProfileTabProps, 'itemCount'>) {
  const state = relationships.use()
  const items = velvet.items.flatMap(item => {
    const packs = itemCount(`mod:${id}:${item.id}`)
    const open = item.id === 'classic' || item.id === 'premium' ? state[item.id] : undefined
    const total = open === undefined ? packs : packs * 3 + open
    return total ? [{ ...item, total, packs, open }] : []
  })
  if (!items.length) return <p className="pa-empty">Nothing from Velvet yet.</p>
  return <>{categories.map(([label, keys]) => {
    const owned = items.filter(item => keys.some(key => key === item.id))
    return owned.length ? <section key={label}>
      <h4 className="vu-contact-sub">{label}</h4>
      <div className="vu-bb-tallies pa-owned">
        {owned.map(item => <div className="vu-item vu-paper" key={item.id}>
          <span className="vu-item-pocket" aria-hidden="true">{item.emoji}</span>
          <div className="vu-item-body">
            <span className="vu-item-name">{item.name}</span>
            <span className="vu-item-desc">×{item.total}{item.open !== undefined &&
              ` · ${item.packs} sealed ${item.packs === 1 ? 'pack' : 'packs'} · ${item.open} loose`}</span>
          </div>
        </div>)}
      </div>
    </section> : null
  })}</>
}

function Partner({ charId, details }: { charId: string; details: string[] }) {
  const npc = useCharacter(charId)
  const info = useCharacterInfo(charId)
  const face = useProfileImageUrl(charId)
  const now = useClock()
  if (!info?.flags.hadSex || !now) return null
  return <div className="vu-item vu-paper">
    <span className="vu-item-pocket" aria-hidden="true">
      <span className="vu-arch"><span className="vu-crop">{face ? <img className="vu-crop-img" src={face} alt="" /> :
        <span className="pa-initial">{info.nameKnown ? npc?.firstName[0] || '?' : '?'}</span>}</span></span>
    </span>
    <div className="vu-item-body">
      <span className="vu-item-name">{npc && info.nameKnown ? `${npc.firstName} ${npc.lastName}` : 'Name unknown'}</span>
      {npc && <small>{relationshipTagOf(info.flags, affectionFor(info, now.date, npc))}</small>}
      {details.map(detail => <span key={detail} className="vu-item-desc">{detail}</span>)}
    </div>
  </div>
}

const sections = ['Overview', 'Relationships', 'Inventory'] as const

function PlayerPanel({ itemCount }: ProfileTabProps) {
  const [section, select] = useState<typeof sections[number]>('Overview')
  const state = relationships.use()
  const now = useClock()
  const count = (item: string) => itemCount(`mod:${id}:${item}`)
  const roster = useRosterIds({ alumni: true })
  const bookings = now && section !== 'Inventory' ? upcoming(now, state) : []
  const partners = !now || section === 'Inventory' ? [] : roster.flatMap(key => {
    if (!characterInfo(key)?.flags.hadSex) return []
    const { pregnancy, baby } = sharedFamily(key, now.date, state)
    const last = state.last[key]
    const next = bookings.findIndex(row => row.people.includes(key))
    const family = [
      ...(pregnancy ? [`Expecting · Week ${Math.floor(pregnancy.along / 7) + 1}`] : []),
      ...(baby ? [`${baby.name || 'Your child'} · ${ageOf(baby.on, now.date)}`] : [])
    ]
    const details = [
      ...family,
      ...(next < 0 ? [] : [formatShortGameDate(bookings[next].date, now.season) + ' · ' + bookings[next].title]),
      last ? 'Last together · ' + writtenOut(last, now) : 'Last together · Date unknown',
      ...(last && state.outcomes[key] ? [lastTime(state.outcomes[key])] : [])
    ].filter(Boolean)
    return [{ key, family, details, order: next < 0 ? bookings.length : next, date: last ? dayOf(last, now) ?? -1 : -1 }]
  }).sort((a, b) => a.order - b.order || b.date - a.date)
  const pending = Object.entries(state.couples).filter(([, c]) => c.told && !c.over && c.doubt?.agreed && !c.doubt.solo && !c.doubt.independent && !c.doubt.dean)
  const family = partners.filter(person => person.family.length)
  return <div className="pa-player">
    <nav aria-label="Private Affairs" className="pa-nav">
      {sections.map(label => <button key={label} type="button" aria-pressed={section === label}
        className={'vu-contact-tab' + (section === label ? ' vu-contact-tab--on' : '')} onClick={() => select(label)}>{label}</button>)}
    </nav>
    {section === 'Overview' && <>
      <PlayerCycle />
      <PregnancyStatus />
      {(state.dnaOnFile['@reader'] || state.results.length > 0 || pending.length > 0) && <section className="vu-contact-field">
        <h4 className="vu-contact-sub">DNA tests</h4>
        {state.dnaOnFile['@reader'] && <strong>DNA on file at Student Health</strong>}
        {pending.map(([her, c]) => <span key={her}>{characterInfo(her)?.nameKnown ? character(her)?.firstName : 'Unknown'} · {c.doubt?.test === undefined
          ? 'Agreed · Awaiting visit' : 'Awaiting result'}</span>)}
        {state.results.slice().reverse().map(r => <span key={[r.term, r.her, r.mark].join('/')}>
          {characterInfo(r.her)?.nameKnown ? character(r.her)?.firstName : 'Unknown'} · {r.mine ? 'You are the father' : 'Ruled out'} · {writtenOut(r.date, now)}{r.term !== state.term && ' · Semester ' + (r.term + 1)}
        </span>)}
      </section>}
      {now && <BookingList rows={bookings} now={now} />}
      {family.length > 0 && <section>
        <h4 className="vu-contact-sub">My family</h4>
        <div className="vu-bb-tallies pa-encounters">
          {family.map(person => <Partner key={person.key} charId={person.key} details={person.family} />)}
        </div>
      </section>}
      <HabitSetting />
      <div className="pa-stock">Condoms available <b>{count('classic') * 3 + state.classic} classic</b> · <b>{count('premium') * 3 + state.premium} premium</b></div>
      <PillStatus itemCount={itemCount} />
    </>}
    {section === 'Relationships' && <div className="vu-bb-tallies pa-encounters">
      {partners.map(person => <Partner key={person.key} charId={person.key} details={person.details} />)}
    </div>}
    {section === 'Inventory' && <Inventory itemCount={itemCount} />}
  </div>
}

export const playerTab: ProfileTab = { id, label: 'Private Affairs', Panel: PlayerPanel }

import { PillStatus } from './PillStatus'
import { HabitSetting } from './HabitSetting'
import { PregnancyStatus } from './Pregnancy'
import { PlayerCycle } from './CycleTracker'
import { useCharacter, useCharacterInfo, useClock, useProfileImageUrl, type ProfileTab, type ProfileTabProps } from '@vx/modkit/renderer'
import { dayOf, writtenOut } from './dates'
import { id } from './mod'
import { relationships } from './preferences'
import { velvet } from './velvet'

function Encounter({ charId, day }: { charId: string; day: string }) {
  const npc = useCharacter(charId)
  const info = useCharacterInfo(charId)
  const face = useProfileImageUrl(charId)
  if (!info?.flags.hadSex) return null
  return (
    <div className="vu-item vu-paper">
      <span className="vu-item-pocket" aria-hidden="true">
        <span className="vu-arch"><span className="vu-crop">{face && <img className="vu-crop-img" src={face} alt="" />}</span></span>
      </span>
      <div className="vu-item-body">
        <span className="vu-item-name">{npc && info.nameKnown ? `${npc.firstName} ${npc.lastName}` : 'Name unknown'}</span>
        <p className="vu-item-desc">{day}</p>
      </div>
    </div>
  )
}

function PlayerPanel({ itemCount }: ProfileTabProps) {
  const { last, classic, premium } = relationships.use()
  const now = useClock()
  const count = (item: string) => itemCount(`mod:${id}:${item}`)
  const owned = velvet.items.filter(item => count(item.id) > 0)
  const open = [classic && `${classic} classic`, premium && `${premium} premium`].filter(Boolean)
  return (
    <>
      <HabitSetting />
      <PillStatus itemCount={itemCount} />
      <PregnancyStatus />
      <PlayerCycle />
      {open.length > 0 && <div className="vu-bb-section">Open packs · {open.join(' · ')} left</div>}
      <div className="vu-bb-section">Velvet · Packages owned</div>
      <div className="vu-bb-tallies pa-owned">
        {owned.map(item => (
          <div className="vu-item vu-paper" key={item.id}>
            <span className="vu-item-pocket" aria-hidden="true">{item.emoji}</span>
            <div className="vu-item-body">
              <span className="vu-item-name">{item.name}</span>
              <div className="vu-item-foot"><div className="vu-item-answers">
                <span className="vu-item-count">{`×${count(item.id)}`}</span>
                {(item.id === 'classic' || item.id === 'premium') && <span className="vu-item-from">3 per pack</span>}
              </div></div>
            </div>
          </div>
        ))}
      </div>
      <div className="vu-bb-section">Last time together</div>
      <div className="vu-bb-tallies pa-encounters">
        {Object.entries(last).map(([key, kept]) => ({ key, kept, date: dayOf(kept, now) }))
          .sort((a, b) => (b.date ?? -1) - (a.date ?? -1))
          .map(({ key, kept }) => <Encounter key={key} charId={key} day={writtenOut(kept, now)} />)}
      </div>
    </>
  )
}

export const playerTab: ProfileTab = { id, label: 'Private Affairs', Panel: PlayerPanel }

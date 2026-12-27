import { PillStatus } from './PillStatus'
import { HabitSetting } from './HabitSetting'
import { PregnancyStatus } from './Pregnancy'
import { PlayerCycle } from './CycleTracker'
import { useCharacter, useCharacterInfo, type ProfileTab, type ProfileTabProps } from '@vx/modkit/renderer'
import { id } from './mod'
import { relationships } from './preferences'
import { velvet } from './velvet'

function Encounter({ charId, date }: { charId: string; date: string }) {
  const npc = useCharacter(charId)
  const info = useCharacterInfo(charId)
  if (!info?.flags.hadSex) return null
  return (
    <div className="vu-bb-tally">
      <span className="vu-bb-tally-label">{npc && info.nameKnown ? `${npc.firstName} ${npc.lastName}` : 'Name unknown'}</span>
      <span className="vu-bb-tally-value">{date}</span>
    </div>
  )
}

function PlayerPanel({ itemCount }: ProfileTabProps) {
  const { last, classic, premium } = relationships.use()
  return (
    <>
      <HabitSetting />
      <PillStatus itemCount={itemCount} />
      <PregnancyStatus />
      <PlayerCycle />
      <div className="vu-bb-section">Open packs · {classic} classic · {premium} premium remaining</div>
      <div className="vu-bb-section">Velvet · Packages owned</div>
      <div className="vu-bb-tallies">
        {velvet.items.map(item => (
          <div className="vu-bb-tally" key={item.id}>
            <span className="vu-bb-tally-label">
              {item.name}{item.id === 'classic' || item.id === 'premium' ? ' · 3 per pack' : ''}
            </span>
            <span className="vu-bb-tally-value">{itemCount(`mod:${id}:${item.id}`)}</span>
          </div>
        ))}
      </div>
      <div className="vu-bb-section">Last recorded encounter by partner</div>
      <div className="vu-bb-tallies pa-encounters">
        {Object.entries(last).map(([key, date]) => <Encounter key={key} charId={key} date={date} />)}
      </div>
    </>
  )
}

export const playerTab: ProfileTab = { id, label: 'Private Affairs', Panel: PlayerPanel }

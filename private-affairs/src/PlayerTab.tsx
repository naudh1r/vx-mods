import { PillStatus } from './PillStatus'
import { HabitSetting } from './HabitSetting'
import { PregnancyStatus } from './Pregnancy'
import { PlayerCycle } from './CycleTracker'
import { formatNumericGameDate, useCharacter, useCharacterInfo, useClock, useProfileImageUrl, type ProfileTab, type ProfileTabProps } from '@vx/modkit/renderer'
import type { Season } from '@vx/modkit/shared'
import { longDate } from './letters'
import { id } from './mod'
import { relationships } from './preferences'
import { velvet } from './velvet'

const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
/** The days a semester's calendar runs to, the end of finals included. */
const semester = 126

/** The day of this semester a kept month and day stand for, or undefined for one before it. */
function dayOf(kept: string, today: number, season: Season): number | undefined {
  for (let date = Math.min(today, semester); date >= 0; date--) if (formatNumericGameDate(date, season) === kept) return date
  return undefined
}

function Encounter({ charId, kept, date, season }: { charId: string; kept: string; date?: number; season?: Season }) {
  const npc = useCharacter(charId)
  const info = useCharacterInfo(charId)
  const face = useProfileImageUrl(charId)
  if (!info?.flags.hadSex) return null
  const [month, day] = kept.split('/').map(Number)
  return (
    <div className="vu-item vu-paper">
      <span className="vu-item-pocket" aria-hidden="true">
        <span className="vu-arch"><span className="vu-crop">{face && <img className="vu-crop-img" src={face} alt="" />}</span></span>
      </span>
      <div className="vu-item-body">
        <span className="vu-item-name">{npc && info.nameKnown ? `${npc.firstName} ${npc.lastName}` : 'Name unknown'}</span>
        <p className="vu-item-desc">{date !== undefined && season ? longDate(date, season) : `${months[month - 1]} ${day}`}</p>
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
        {Object.entries(last).map(([key, kept]) => ({ key, kept, date: now ? dayOf(kept, now.date, now.season) : undefined }))
          .sort((a, b) => (b.date ?? -1) - (a.date ?? -1))
          .map(({ key, kept, date }) => <Encounter key={key} charId={key} kept={kept} date={date} season={now?.season} />)}
      </div>
    </>
  )
}

export const playerTab: ProfileTab = { id, label: 'Private Affairs', Panel: PlayerPanel }

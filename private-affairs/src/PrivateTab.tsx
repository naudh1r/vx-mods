import { Card, characterInfo, useCharacter, type ContactTab, type ContactTabProps } from '@vx/modkit/renderer'
import { id } from './mod'
import { knownPreference, labels, relationships } from './preferences'
import './private.css'

function PrivatePanel({ charId }: ContactTabProps) {
  const npc = useCharacter(charId)
  const state = relationships.use()
  const choice = npc && knownPreference(npc, state)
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
        <h4 className="vu-contact-sub">Last recorded encounter</h4>
        <strong>{last ?? 'Date unknown'}</strong>
      </div>
    </Card>
  )
}

export const privateTab: ContactTab = {
  id,
  label: 'Private Affairs',
  shown: ({ charId }) => characterInfo(charId)?.flags.hadSex === true,
  Panel: PrivatePanel
}

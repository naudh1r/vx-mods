import type { EditorField } from '@vx/modkit/renderer'
import { baseline, fallback, labels, valid, writeBaseline } from './preferences'

export const preferenceField: EditorField = {
  placement: 'more',
  read: baseline,
  write: writeBaseline,
  Field: ({ value, charId, onChange }) => (
    <div className="vu-field">
      <label className="vu-field" htmlFor="private-affairs-preference">
        <span className="vu-field-label">Protection preference</span>
        <select
          id="private-affairs-preference"
          className="vu-input vu-select"
          value={valid(value) ? value : fallback(charId)}
          onChange={(event) => onChange(event.target.value)}
          aria-describedby="private-affairs-note"
        >
          {Object.entries(labels).map(([key, label]) => (
            <option key={key} value={key}>{label}</option>
          ))}
        </select>
      </label>
      <span className="vu-check-note" id="private-affairs-note">
        Private Affairs · A preference alone doesn’t mean either partner uses protection.
      </span>
    </div>
  )
}

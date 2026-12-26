import { registerHooks } from '@vx/modkit/renderer'
import { id } from './mod'
import { velvet } from './velvet'
import { preferenceField } from './PreferenceField'
import { draw, writeBaseline } from './preferences'
import './velvet.css'

registerHooks(id, {
  shopVendor: velvet,
  editorField: preferenceField,
  characterFromDraft: () => writeBaseline(draw(Math.random()))
})

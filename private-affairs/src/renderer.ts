import { registerHooks } from '@vx/modkit/renderer'
import { id } from './mod'
import { velvet } from './velvet'
import './velvet.css'

registerHooks(id, { shopVendor: velvet })

import type { ModSpec } from '@vx/modkit/shared'

export const id = 'private-affairs'
export default {
  id,
  name: 'Private Affairs',
  game: '>=0.9.4 <=0.9.4',
  scope: 'anytime',
  defaultOn: false,
  blurb: 'Adds Velvet to BunnyShop, protection preferences and private profile tabs.',
  offNote: 'Purchases and character preferences stay saved while Private Affairs is off.'
} satisfies ModSpec

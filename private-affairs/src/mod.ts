import type { ModSpec } from '@vx/modkit/shared'

export const id = 'private-affairs'
export default {
  id,
  name: 'Private Affairs',
  game: '>=0.9.4 <=0.9.4',
  scope: 'anytime',
  defaultOn: false,
  blurb: 'Adds Velvet to BunnyShop for personal care and intimate accessories. Shopping only.',
  offNote: 'Velvet purchases stay saved and reappear in My stuff when enabled.'
} satisfies ModSpec

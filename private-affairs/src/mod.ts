import type { ModSpec } from '@vx/modkit/shared'

export const id = 'private-affairs'
export default {
  id,
  name: 'Private Affairs',
  game: '>=0.9.4 <=0.9.4',
  scope: 'anytime',
  defaultOn: false,
  blurb: 'Adds Velvet, scene items, contraception tracking and private profile tabs.',
  offNote: 'Purchases and preferences stay saved. Pill days pass without automatic refills while disabled.',
  options: [
    { id: 'landing-period', label: 'Show period on the landing',
      hint: 'Adds On period under the date on days 1–4 of your own cycle.', default: true }
  ]
} satisfies ModSpec

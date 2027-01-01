import type { ModSpec } from '@vx/modkit/shared'

export const id = 'private-affairs'
export default {
  id,
  name: 'Private Affairs',
  game: '>=0.9.4 <=0.9.4',
  scope: 'anytime',
  defaultOn: false,
  blurb: 'Needs the Private Affairs core patch for VE 0.9.4, from naudh1r’s releases page. Nights together have consequences: protection, pregnancy, rumours, the Dean and a life after campus. Comes with its own shop, and a private tab for everyone you know.',
  offNote: 'Purchases and preferences stay saved. Pill days pass without automatic refills while disabled.'
} satisfies ModSpec

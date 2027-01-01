import type { ModSpec } from '@vx/modkit/shared'

export const id = 'private-affairs'
export default {
  id,
  name: 'Private Affairs',
  game: '>=0.9.4 <=0.9.4',
  scope: 'playthrough',
  defaultOn: false,
  blurb: 'Install the Private Affairs core patch for VE 0.9.4 first: github.com/naudh1r/vx-mods/releases. Nights together have consequences: protection, pregnancy, rumours, the Dean and a life after campus. Comes with its own shop, and a private tab for everyone you know.',
  offNote: 'A playthrough started with it keeps it to the end. Switching it off only affects new playthroughs.'
} satisfies ModSpec

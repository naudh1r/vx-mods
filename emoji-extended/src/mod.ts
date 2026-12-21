import type { ModSpec } from '@vx/modkit/shared'

export default {
  id: 'emoji-extended',
  name: 'Emoji Extended',
  game: '>=0.9.2 <=0.9.4',
  scope: 'anytime',
  defaultOn: false,
  blurb:
    'OpenMoji artwork on the phone, with flags, search, recent and frequently used emoji. Pick a skin tone and send up to three emoji on their own to see them large. Works offline.',
  offNote: 'The phone goes back to its row of eight. What you sent stays as you sent it.'
} satisfies ModSpec

import { registerHooks } from '@vx/modkit/renderer'
import { EmojiText, emojiOnly } from './EmojiText'
import { EmojiButton } from './EmojiPicker'

registerHooks('emoji-extended', {
  emojiTool: EmojiButton,
  sentText: { Text: EmojiText, bare: emojiOnly }
})

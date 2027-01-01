import { useState } from 'react'
import { createPortal } from 'react-dom'
import { motion } from 'motion/react'
import { character, characterInfo, gestures, lift, panelUnderTab, press, quietLift, quietPress, TextField, TitleTab, useModalShell, veilIn, type ScreenTheme } from '@vx/modkit/renderer'
import { PRONOUNS, genderOf } from '@vx/modkit/shared'

const unsaid = 'You should see this.'

/** Whom the letter is shown to: a name the reader knows, "her" or "him" before that, or several. */
export function shownTo(present: readonly string[]): string {
  if (present.length !== 1) return 'everyone'
  const npc = character(present[0])
  return npc && characterInfo(present[0])?.nameKnown ? npc.firstName : PRONOUNS[genderOf(npc)].them
}

/** What the reader says with the letter, asked as the game asks for a gift. */
export function LetterMessage({ theme, to, onSend, onClose }: { theme: ScreenTheme; to: string; onSend: (said: string) => void; onClose: () => void }) {
  const [said, setSaid] = useState('')
  const send = () => { onSend(said.trim() || unsaid) }
  const { host, overlayProps, primaryProps } = useModalShell(onClose, 'panel', send)
  if (!host) return null
  return createPortal(<motion.div className="vu-veil" data-theme={theme} variants={veilIn} initial="hidden" animate="shown" exit="gone" {...overlayProps}>
    <motion.form className="vu-giftsay vu-paper" role="dialog" aria-modal="true" aria-label="Say something with the letter?" variants={panelUnderTab}
      onSubmit={event => { event.preventDefault(); send() }}
      // The scene behind takes no Enter pressed here.
      onKeyDown={event => { if (event.key === 'Enter') event.stopPropagation() }}
      {...primaryProps}>
      <TitleTab>Say something with the letter?</TitleTab>
      <TextField id="pa-letter-say" label="Your message" value={said} onChange={setSaid} placeholder={unsaid} maxLength={200} autoFocus />
      <div className="vu-foot">
        <motion.button className="vu-btn vu-btn--quiet" type="button" {...gestures(false, quietLift, quietPress)} onClick={onClose}>Cancel</motion.button>
        <motion.button className="vu-btn vu-btn--primary vu-btn--panel vu-paper" type="submit" {...gestures(false, lift, press)}>Show it to {to}</motion.button>
      </div>
    </motion.form>
  </motion.div>, host)
}

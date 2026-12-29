import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { motion } from 'motion/react'
import { character, conversation, currentRun, gestures, interludeNow, lift, openPanel, panelUnderTab, press, quietLift, quietPress, TextField, TitleTab, useClock, useModalShell, veilIn, type GameModalProps, type ScreenSlotProps } from '@vx/modkit/renderer'
import { longDate } from './letters'
import { babyOf, nameBaby, properName, unnamed } from './birth'
import { relationships } from './preferences'

export const namePanel = 'private-affairs-name'

/** The babies whose window the reader has put away, by run. A load is a run of its own, so it asks again. */
const later = new WeakMap<object, Set<string>>()
const keyOf = (charId: string) => `${charId}:${babyOf(charId)?.on}`

/** `arg` is whose baby it is. */
export function NamePanel({ theme, onClose, arg: charId }: Pick<GameModalProps, 'theme' | 'onClose' | 'arg'>) {
  const now = useClock()
  const state = relationships.use()
  const baby = charId === undefined ? undefined : babyOf(charId, state)
  const [typed, setTyped] = useState(baby?.name ?? '')
  const close = () => {
    if (charId !== undefined) later.set(currentRun(), new Set([...later.get(currentRun()) ?? [], keyOf(charId)]))
    onClose()
  }
  const name = properName(typed)
  const save = () => { if (charId !== undefined && name) { nameBaby(charId, name); close() } }
  const { host, overlayProps, primaryProps } = useModalShell(close, 'panel', save)
  if (!host || !now || charId === undefined || !baby) return null
  const her = character(charId)?.firstName ?? 'She'
  return createPortal(<motion.div className="vu-veil" data-theme={theme} variants={veilIn} initial="hidden" animate="shown" exit="gone" {...overlayProps}>
    <motion.form className="vu-giftsay vu-paper pa-naming" role="dialog" aria-modal="true" aria-label="Name your baby" variants={panelUnderTab}
      onSubmit={event => { event.preventDefault(); save() }}
      onKeyDown={event => { if (event.key === 'Enter') event.stopPropagation() }}
      {...primaryProps}>
      <TitleTab>Name your baby</TitleTab>
      <p>{her} had a {baby.sex ?? 'baby'}{baby.on >= 0 ? ` on ${longDate(baby.on, now.season)}` : ' over the break'}. The name is up to you, and it stays.</p>
      <TextField id="pa-baby-name" label="First name" value={typed} onChange={setTyped} maxLength={30} autoFocus />
      <div className="vu-foot">
        <motion.button className="vu-btn vu-btn--quiet" type="button" {...gestures(false, quietLift, quietPress)} onClick={close}>Decide later</motion.button>
        <motion.button className="vu-btn vu-btn--primary vu-btn--panel vu-paper" type="submit" disabled={!name} {...gestures(!name, lift, press)}>{name ? `Name ${baby.sex === 'boy' ? 'him' : baby.sex === 'girl' ? 'her' : 'the baby'} ${name}` : 'Name the baby'}</motion.button>
      </div>
    </motion.form>
  </motion.div>, host)
}

/** Opens the window by itself for a baby nobody has named, once the reader has met it or read her text about it. */
export function NameOpener({ sceneMode, cinematic, covered, uiHidden, blocked, awaitingInput }: ScreenSlotProps['stageLayer']) {
  useClock()
  const state = relationships.use()
  const due = unnamed(state).find(charId => !babyOf(charId, state)!.name && !later.get(currentRun())?.has(keyOf(charId)) && (['there', 'late'].includes(babyOf(charId, state)!.came) || !conversation(charId)?.unread))
  const free = awaitingInput && !sceneMode && !cinematic && !covered && !uiHidden && !blocked && !interludeNow()
  useEffect(() => {
    if (!free || due === undefined) return
    const timer = setTimeout(() => { openPanel(namePanel, due) }, 700)
    return () => clearTimeout(timer)
  }, [free, due])
  return null
}

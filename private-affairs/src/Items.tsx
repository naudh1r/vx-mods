import { isAccessory } from './accessories'
import { useState } from 'react'
import { createPortal } from 'react-dom'
import { scene, submitAction, takeTurnFromReply, useClock, useModalShell, useScene, type ScenePlay } from '@vx/modkit/renderer'
import { LetterMessage, shownTo } from './LetterMessage'
import { fileShown, letterId, shownLetter } from './letters'
import { relationships } from './preferences'
import { id } from './mod'
import { atHearing, stage as offer } from './stage'
import { velvet } from './velvet'

const products = velvet.items.filter(item => ['classic', 'premium', 'oil', 'lubricant', 'blindfold', 'vibrator'].includes(item.id))
/** The Dean's latest letter, shown rather than offered. */
const letter = 'letter'
const isCondom = (key: string | null) => key === 'classic' || key === 'premium'
export function clearOffer() {
  const { item, ...rest } = offer.read()
  if (item) offer.set({ ...rest, item: null })
}
/** As a turn goes out: a condom offered with it stays on the scene, so "Prefer without" cannot overrule it. */
export function sendOffer() {
  const { item, condom, ...rest } = offer.read()
  if (!isAccessory(item) && !isCondom(item)) return
  const at = Math.max(0, (scene()?.lines?.length ?? 0) - 1)
  if (isCondom(item) && condom === undefined) offer.set({ ...rest, item, condom: at })
  if (isAccessory(item) && !rest.offers?.some(o => o.at === at && o.item === item)) {
    offer.set({ ...offer.read(), offers: [...rest.offers ?? [], { at, item }] })
  }
}
/** Shows the letter with what is said, as a turn of its own. */
function showLetter(said: string, to: string, present: readonly string[], which: string) {
  if (!takeTurnFromReply()) return
  const now = offer.read()
  const at = scene()?.lines.length ?? 0
  offer.set({ ...now, item: letter, shown: [...now.shown ?? [], ...present.map(who => ({ who, which, at }))] })
  void submitAction(`"${said}" I show ${to} the letter from the Dean's office.`)
}
/** A turn taken back showed nobody anything, and offered nothing. */
export function cutOffer({ length }: { length: number }) {
  clearOffer()
  const { condom, ...kept } = offer.read()
  if (typeof condom === 'number' && condom >= length) offer.set(kept)
  const marks = offer.read().offers
  if (marks?.some(o => o.at >= length)) offer.set({ ...offer.read(), offers: marks.filter(o => o.at < length) })
  const { shown, ...rest } = offer.read()
  if (shown?.some(({ at }) => at >= length)) offer.set({ ...rest, shown: shown.filter(({ at }) => at < length) })
}
/** Files whom a finished scene showed a letter. */
export function settleShown() {
  const { shown } = offer.read()
  if (shown) fileShown(shown)
}
export const showsLetter = () => offer.read().item === letter
export function offeredCondom() {
  return offer.read().condom !== undefined
}

function quantity(key: string, packs: number) {
  return key === 'classic' || key === 'premium' ? packs * 3 + relationships.read()[key] : packs
}

export function offerLine(counts: Readonly<Record<string, number>> = {}) {
  const item = products.find(p => p.id === offer.read().item)
  if (!item || !quantity(item.id, counts['mod:' + id + ':' + item.id] ?? 0)) return ''
  return `For this reply only, the reader offers their own ${item.name} unless their latest action contradicts this. Let the partner decide freely. An offer does not mean use. If actually used, make the item and its owner clear in narration.`
}

export const items: ScenePlay = {
  Seat({ Seat, open, visible }) {
    const view = useScene(s => s)
    const { item } = offer.use()
    const selected = products.find(product => product.id === item)
    const shown = visible && view?.active && view.present.length && !view.created && !view.replay &&
      !view.quiz && !view.scripted && !view.activity && !atHearing() && !view.ending && !view.resolved
    return <Seat label={selected ? `Offering ${selected.name} next turn. Change or cancel offer` : 'Items'} state={!shown ? 'gone' : view.atTurn ? 'shown' : 'dim'} onClick={open}>
      {selected ? <span className="pa-offering" aria-live="polite"><small>Offering</small>{selected.name}</span> : <svg viewBox="0 0 24 24" width="30" height="30" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
        <path d="M4 8h16l1 13H3L4 8ZM8 11V6a4 4 0 0 1 8 0v5" />
      </svg>}
    </Seat>
  },
  Panel({ theme, onClose, itemCount }) {
    const { host, overlayProps } = useModalShell(onClose)
    const { item: selected, ...rest } = offer.use()
    const [showing, setShowing] = useState(false)
    const present = useScene(s => s?.present) ?? []
    const now = useClock()
    const mail = now && shownLetter(now.date, relationships.use())
    const which = mail ? letterId(mail.carrier, mail.at) : ''
    const knows = !!mail && present.every(who => mail.letter.seen?.includes(who) || rest.shown?.some(one => one.who === who && one.which === which))
    if (showing) {
      const to = shownTo(present)
      return <LetterMessage theme={theme} to={to} onClose={onClose} onSend={said => { onClose(); showLetter(said, to, present, which) }} />
    }
    if (!host) return null
    const available = products.map(item => ({
      ...item, count: quantity(item.id, itemCount?.('mod:' + id + ':' + item.id) ?? 0)
    })).filter(item => item.count > 0)
    return createPortal(<div className="vu-veil" data-theme={theme} {...overlayProps}>
      <section className="pa-items vu-paper" role="dialog" aria-modal="true" aria-label="Items">
        <h2>Items</h2>
        <p>{!available.length && mail ? 'Show it to whoever is with you.' : available.length
          ? 'Choose one item to offer with your next action. Only confirmed use counts when the scene ends.'
          : 'No scene items available. Visit Velvet in BunnyShop.'}</p>
        {mail && <button type="button" className="vu-btn vu-btn--quiet" disabled={knows} onClick={() => { setShowing(true) }}>
          <span>✉️ Letter from the Dean{knows && <small>You already showed this to {shownTo(present)}</small>}</span>
          {!knows && <span>Show</span>}
        </button>}
        {available.map(item => <button type="button" key={item.id} aria-pressed={selected === item.id}
          className="vu-btn vu-btn--quiet" onClick={() => { offer.set({ ...rest, item: selected === item.id ? null : item.id }); onClose() }}>
          <span>{item.emoji} {item.name}</span>
          <span>{selected === item.id ? 'Cancel offer' : '×' + item.count}</span>
        </button>)}
        <button className="vu-btn vu-btn--primary vu-paper" onClick={onClose}>Close</button>
      </section>
    </div>, host)
  }
}

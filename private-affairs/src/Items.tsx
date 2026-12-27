import { createPortal } from 'react-dom'
import { sceneField, useClock, useModalShell, useScene, type ScenePlay } from '@vx/modkit/renderer'
import { shownLetter } from './letters'
import { relationships } from './preferences'
import { id } from './mod'
import { velvet } from './velvet'

const products = velvet.items.filter(item => ['classic', 'premium', 'oil', 'lubricant', 'blindfold', 'vibrator'].includes(item.id))
type Offer = { item: string | null; condom?: true }
/** The Dean's latest letter, shown rather than offered. */
const letter = 'letter'
const isCondom = (key: string | null) => key === 'classic' || key === 'premium'
const offer = sceneField<Offer>(id, {
  empty: { item: null },
  // Saves from before the condom mark hold the item alone.
  normalize(value) {
    const { item, condom } = value && typeof value === 'object' ? value as Partial<Offer> : { item: value }
    return {
      item: typeof item === 'string' && (item === letter || products.some(p => p.id === item)) ? item : null,
      ...(condom === true ? { condom } : {})
    }
  }
})
export function clearOffer() {
  const { item, condom } = offer.read()
  if (item) offer.set({ item: null, ...(condom ? { condom } : {}) })
}
/** As a turn goes out: a condom offered with it stays on the scene, so "Prefer without" cannot overrule it. */
export function sendOffer() {
  const { item, condom } = offer.read()
  if (isCondom(item) && !condom) offer.set({ item, condom: true })
}
export const showsLetter = () => offer.read().item === letter
export function offeredCondom() {
  return offer.read().condom === true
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
    const selected = offer.use().item
    const shown = visible && view?.active && view.present.length && !view.created && !view.replay &&
      !view.quiz && !view.scripted && !view.activity && !view.ending && !view.resolved
    return <Seat label="Items" state={!shown ? 'gone' : view.atTurn ? 'shown' : 'dim'} onClick={open} badge={selected ? 1 : undefined}>
      <svg viewBox="0 0 24 24" width="30" height="30" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
        <path d="M4 8h16l1 13H3L4 8ZM8 11V6a4 4 0 0 1 8 0v5" />
      </svg>
    </Seat>
  },
  Panel({ theme, onClose, itemCount }) {
    const { host, overlayProps } = useModalShell(onClose)
    const { item: selected, ...rest } = offer.use()
    const now = useClock()
    const mail = now && shownLetter(now.date, relationships.use())
    if (!host) return null
    const available = products.map(item => ({
      ...item, count: quantity(item.id, itemCount?.('mod:' + id + ':' + item.id) ?? 0)
    })).filter(item => item.count > 0)
    return createPortal(<div className="vu-veil" data-theme={theme} {...overlayProps}>
      <section className="pa-items vu-paper" role="dialog" aria-modal="true" aria-label="Items">
        <h2>Items</h2>
        <p>{available.length || mail
          ? 'Choose one item to offer with your next action. Only confirmed use counts when the scene ends.'
          : 'No scene items available. Visit Velvet in BunnyShop.'}</p>
        {mail && <button type="button" aria-pressed={selected === letter} className="vu-btn vu-btn--quiet"
          onClick={() => { offer.set({ ...rest, item: selected === letter ? null : letter }); onClose() }}>
          <span>✉️ Letter from the Dean</span>
          <span>{selected === letter ? 'Put away' : 'Show'}</span>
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

import { createPortal } from 'react-dom'
import { sceneField, useModalShell, useScene, type ScenePlay } from '@vx/modkit/renderer'
import { relationships } from './preferences'
import { id } from './mod'
import { velvet } from './velvet'

const products = velvet.items.filter(item => ['classic', 'premium', 'oil', 'lubricant', 'blindfold', 'vibrator'].includes(item.id))
const offer = sceneField<string | null>(id, {
  empty: null,
  normalize: value => typeof value === 'string' && products.some(p => p.id === value) ? value : null
})
export function clearOffer() {
  if (offer.read()) offer.set(null)
}

function quantity(key: string, packs: number) {
  return key === 'classic' || key === 'premium' ? packs * 3 + relationships.read()[key] : packs
}

export function offerLine(counts: Readonly<Record<string, number>> = {}) {
  const item = products.find(p => p.id === offer.read())
  if (!item || !quantity(item.id, counts['mod:' + id + ':' + item.id] ?? 0)) return ''
  return `For this reply only, the reader offers their own ${item.name} unless their latest action contradicts this. Let the partner decide freely. An offer does not mean use. If actually used, make the item and its owner clear in narration.`
}

export const items: ScenePlay = {
  Seat({ Seat, open, visible }) {
    const view = useScene(s => s)
    const selected = offer.use()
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
    const selected = offer.use()
    if (!host) return null
    const available = products.map(item => ({
      ...item, count: quantity(item.id, itemCount?.('mod:' + id + ':' + item.id) ?? 0)
    })).filter(item => item.count > 0)
    return createPortal(<div className="vu-veil" data-theme={theme} {...overlayProps}>
      <section className="pa-items vu-paper" role="dialog" aria-modal="true" aria-label="Items">
        <h2>Items</h2>
        <p>{available.length
          ? 'Choose one item to offer with your next action. Only confirmed use counts when the scene ends.'
          : 'No scene items available. Visit Velvet in BunnyShop.'}</p>
        {available.map(item => <button type="button" key={item.id} aria-pressed={selected === item.id}
          className="vu-btn vu-btn--quiet" onClick={() => { offer.set(selected === item.id ? null : item.id); onClose() }}>
          <span>{item.emoji} {item.name}</span>
          <span>{selected === item.id ? 'Cancel offer' : '×' + item.count}</span>
        </button>)}
        <button className="vu-btn vu-btn--primary vu-paper" onClick={onClose}>Close</button>
      </section>
    </div>, host)
  }
}

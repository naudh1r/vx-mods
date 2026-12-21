import {
  memo,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type JSX
} from 'react'
import { createPortal } from 'react-dom'
import { motion } from 'motion/react'
import { gestures, quietLift, quietPress, useDismissLayer } from '@vx/modkit/renderer'
import { tonedEmoji, useEmojiPrefs, used, setTone, frequent } from './emojiPrefs'
import { Artwork } from './EmojiArt'
import {
  groups,
  search,
  alias,
  fromHistory,
  warmPicker,
  warmSmileys,
  type Entry
} from './catalogue'
import './EmojiPicker.css'

/** The tabs, in the catalogue's own order, each with its icon; recent comes first. */
const TABS: Array<{ id: string; label: string; icon: JSX.Element }> = [
  {
    id: 'recent',
    label: 'Recent',
    icon: (
      <>
        <circle cx="12" cy="12" r="10" />
        <polyline points="12 6 12 12 16 14" />
      </>
    )
  },
  {
    id: 'frequent',
    label: 'Frequently used',
    icon: <path d="M12 2l3 6 7 1-5 5 1 7-6-3-6 3 1-7-5-5 7-1z" />
  },
  {
    id: 'smileys',
    label: 'Smileys',
    icon: (
      <>
        <circle cx="12" cy="12" r="10" />
        <path d="M8 14s1.5 2 4 2 4-2 4-2" />
        <line x1="9" y1="9" x2="9.01" y2="9" />
        <line x1="15" y1="9" x2="15.01" y2="9" />
      </>
    )
  },
  {
    id: 'people',
    label: 'People',
    icon: (
      <>
        <path d="M18 11V6a2 2 0 0 0-4 0" />
        <path d="M14 10V4a2 2 0 0 0-4 0v2" />
        <path d="M10 10.5V6a2 2 0 0 0-4 0v8" />
        <path d="M18 8a2 2 0 1 1 4 0v6a8 8 0 0 1-8 8h-2c-2.8 0-4.5-.86-6-2.34l-3.6-3.6a2 2 0 0 1 2.83-2.82L7 15" />
      </>
    )
  },
  {
    id: 'nature',
    label: 'Animals and nature',
    icon: (
      <>
        <circle cx="11" cy="4" r="2" />
        <circle cx="18" cy="8" r="2" />
        <circle cx="20" cy="16" r="2" />
        <path d="M9 10a5 5 0 0 1 5 5v3.5a3.5 3.5 0 0 1-6.84 1.05Q6.52 17.48 4.46 16.84A3.5 3.5 0 0 1 5.5 10Z" />
      </>
    )
  },
  {
    id: 'food',
    label: 'Food and drink',
    icon: (
      <>
        <path d="M12 20.94c1.5 0 2.75 1.06 4 1.06 3 0 6-8 6-12.22A4.91 4.91 0 0 0 17 5c-2.22 0-4 1.44-5 2-1-.56-2.78-2-5-2a4.9 4.9 0 0 0-5 4.78C2 14 5 22 8 22c1.25 0 2.5-1.06 4-1.06Z" />
        <path d="M10 2c1 .5 2 2 2 5" />
      </>
    )
  },
  {
    id: 'activities',
    label: 'Activities',
    icon: (
      <>
        <path d="M6 9H4.5a2.5 2.5 0 0 1 0-5H6" />
        <path d="M18 9h1.5a2.5 2.5 0 0 0 0-5H18" />
        <path d="M4 22h16" />
        <path d="M10 14.66V17c0 .55-.47.98-.97 1.21C7.85 18.75 7 20.24 7 22" />
        <path d="M14 14.66V17c0 .55.47.98.97 1.21C16.15 18.75 17 20.24 17 22" />
        <path d="M18 2H6v7a6 6 0 0 0 12 0V2Z" />
      </>
    )
  },
  {
    id: 'travel',
    label: 'Travel and places',
    icon: (
      <>
        <path d="M19 17h2c.6 0 1-.4 1-1v-3c0-.9-.7-1.7-1.5-1.9C18.7 10.6 16 10 16 10s-1.3-1.4-2.2-2.3c-.5-.4-1.1-.7-1.8-.7H5c-.6 0-1.1.4-1.4.9l-1.4 2.9A3.7 3.7 0 0 0 2 12v4c0 .6.4 1 1 1h2" />
        <circle cx="7" cy="17" r="2" />
        <path d="M9 17h6" />
        <circle cx="17" cy="17" r="2" />
      </>
    )
  },
  {
    id: 'objects',
    label: 'Objects',
    icon: (
      <>
        <path d="M15 14c.2-1 .7-1.7 1.5-2.5 1-.9 1.5-2.2 1.5-3.5A6 6 0 0 0 6 8c0 1 .2 2.2 1.5 3.5.7.7 1.3 1.5 1.5 2.5" />
        <path d="M9 18h6" />
        <path d="M10 22h4" />
      </>
    )
  },
  {
    id: 'symbols',
    label: 'Symbols',
    icon: (
      <path d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z" />
    )
  },
  { id: 'flags', label: 'Flags', icon: <path d="M5 22V3h14l-3 5 3 5H5" /> }
]

/** The hand the tone button shows, and each tone is offered on. */
const TONE_HAND = '✋'

/** The grid's columns, and each row's height in pixels, as `EmojiPicker.css` lays them out. */
const COLUMNS = 8
const ROW = 42

/** Rows the grid shows at once, and the rows kept on either side so a quick scroll finds them. */
const ROWS_SHOWN = 7
const ROWS_SPARE = 3

function Icon({ children }: { children: JSX.Element }): JSX.Element {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      {children}
    </svg>
  )
}

/**
 * The smiley that opens the emoji panel over a composer, as a messenger's does: every emoji in
 * tabs, the ones he used last first, a search and one skin tone for every hand and person. A
 * pick goes to `onPick` toned and the panel stays open for the next; Escape, a right-click or a
 * press outside it closes it.
 */
export function EmojiButton({
  dead = false,
  onPick
}: {
  dead?: boolean
  onPick: (emoji: string) => void
}): JSX.Element {
  const [open, setOpen] = useState(false)
  const root = useRef<HTMLDivElement>(null)
  const layer = useRef<HTMLDivElement>(null)
  const shut = !open || dead
  useDismissLayer(() => setOpen(false), !shut)

  useEffect(() => {
    if (dead) {
      setOpen(false)
      return
    }
    let live = true
    let id = window.requestIdleCallback(
      () => {
        void warmPicker().then(() => {
          if (live) id = window.requestIdleCallback(warmSmileys)
        })
      },
      { timeout: 500 }
    )
    return () => {
      live = false
      window.cancelIdleCallback(id)
    }
  }, [dead])
  // A press anywhere outside the button and its panel closes it.
  useEffect(() => {
    if (shut) return
    const away = (event: MouseEvent): void => {
      const target = event.target as Node
      if (event.button !== 0 || root.current?.contains(target) || layer.current?.contains(target)) {
        return
      }
      setOpen(false)
    }
    window.addEventListener('mousedown', away, true)
    return () => window.removeEventListener('mousedown', away, true)
  }, [shut])

  // The panel stands on the stage itself, over the smiley's corner, so no box it sits in can clip
  // it; it is placed again whenever anything under it scrolls or the window resizes.
  const stage = document.getElementById('root')
  useLayoutEffect(() => {
    if (shut || !stage) return
    const place = (): void => {
      const button = root.current?.getBoundingClientRect()
      const panel = layer.current
      if (!button || !panel) return
      const box = stage.getBoundingClientRect()
      // The browser build zooms the stage rather than the page: a rect over the stage's own width.
      const scale = box.width / stage.offsetWidth || 1
      const x = (button.right - box.left) / scale - panel.offsetWidth
      const above = (button.top - box.top) / scale - panel.offsetHeight - 10
      const y = above >= 8 ? above : (button.bottom - box.top) / scale + 10
      panel.style.left = Math.max(8, Math.min(x, stage.offsetWidth - panel.offsetWidth - 8)) + 'px'
      panel.style.top = Math.max(8, Math.min(y, stage.offsetHeight - panel.offsetHeight - 8)) + 'px'
    }
    place()
    const moved = (event: Event) => {
      if (!(event.target instanceof Node && layer.current?.contains(event.target))) place()
    }
    const observer = new ResizeObserver(place)
    if (layer.current) observer.observe(layer.current)
    if (root.current?.parentElement) observer.observe(root.current.parentElement)
    window.addEventListener('scroll', moved, true)
    window.addEventListener('resize', place)
    return () => {
      observer.disconnect()
      window.removeEventListener('scroll', moved, true)
      window.removeEventListener('resize', place)
    }
  }, [shut, stage])
  // A portal inherits nothing, so it wears the half of the day the smiley stands in.
  const theme = root.current?.closest('[data-theme]')?.getAttribute('data-theme') ?? undefined

  return (
    <div className="vu-emoji" ref={root}>
      <motion.button
        type="button"
        className={`vu-square vu-emoji-open${open && !dead ? ' vu-emoji-open--on' : ''}`}
        aria-label="Emoji"
        aria-expanded={!shut}
        onFocus={warmPicker}
        onPointerEnter={warmPicker}
        disabled={dead}
        {...gestures(dead, quietLift, quietPress)}
        // The field being typed in keeps its caret through the press.
        onMouseDown={(e) => e.preventDefault()}
        onKeyDown={(event) => {
          if (event.key === 'ArrowDown') {
            event.preventDefault()
            setOpen(true)
            requestAnimationFrame(() => layer.current?.querySelector('input')?.focus())
          }
        }}
        onClick={() => setOpen((was) => !was)}
      >
        <Icon>{TABS[2].icon}</Icon>
      </motion.button>
      {!shut &&
        stage &&
        createPortal(
          <div className="vu-emoji-layer" ref={layer} data-theme={theme}>
            <EmojiPanel onPick={onPick} />
          </div>,
          stage
        )}
    </div>
  )
}

function EmojiPanel({ onPick }: { onPick: (emoji: string) => void }): JSX.Element {
  const { recent, tone } = useEmojiPrefs()
  const [hover, setHover] = useState<Entry | null>(null)
  const [active, setActive] = useState(0)
  const searchBox = useRef<HTMLInputElement>(null)
  const focusNext = useRef(false)
  const [tab, setTab] = useState('recent')
  const [query, setQuery] = useState('')
  const [toning, setToning] = useState(false)
  const grid = useRef<HTMLDivElement>(null)
  // The first row scrolled into view: only the rows around it are on the page.
  const [topRow, setTopRow] = useState(0)

  const words = query.trim().toLowerCase().replace(/^:|:$/g, '')
  const shown = useMemo(
    () =>
      words
        ? search(words)
        : tab === 'recent'
          ? fromHistory(recent)
          : tab === 'frequent'
            ? fromHistory(frequent())
            : groups[tab],
    [words, tab, recent]
  )
  const preview = hover ?? shown[active]

  // The rows around the one in view, whatever the tab's length; the rest stand as empty height.
  const rows = Math.ceil(shown.length / COLUMNS)
  const firstRow = Math.max(0, topRow - ROWS_SPARE)
  const lastRow = Math.min(rows, topRow + ROWS_SHOWN + ROWS_SPARE)
  const onPage = useMemo(
    () => shown.slice(firstRow * COLUMNS, lastRow * COLUMNS),
    [shown, firstRow, lastRow]
  )

  useLayoutEffect(() => {
    if (grid.current) grid.current.scrollTop = 0
    focusNext.current = false
    setTopRow(0)
    setActive(0)
    setHover(null)
  }, [tab, words])
  useLayoutEffect(() => {
    if (focusNext.current) {
      const button = grid.current?.querySelector<HTMLButtonElement>('[data-index="' + active + '"]')
      if (button) {
        focusNext.current = false
        button.focus({ preventScroll: true })
        button.scrollIntoView({ block: 'nearest' })
      }
    }
  })
  function move(next: number) {
    if (!shown.length || !grid.current) return
    const index = Math.max(0, Math.min(next, shown.length - 1))
    const row = Math.floor(index / COLUMNS)
    const box = grid.current
    if (row * ROW < box.scrollTop) box.scrollTop = row * ROW
    else if ((row + 1) * ROW + 30 > box.scrollTop + box.clientHeight)
      box.scrollTop = (row + 1) * ROW + 30 - box.clientHeight
    setTopRow(Math.floor(box.scrollTop / ROW))
    setHover(null)
    focusNext.current = true
    setActive(index)
    if (index === active) {
      const target = box.querySelector<HTMLButtonElement>('[data-index="' + index + '"]')
      if (target) {
        target.focus({ preventScroll: true })
        focusNext.current = false
      }
    }
  }
  const picked = useRef(onPick)
  picked.current = onPick
  const pick = useCallback(
    ([glyph]: Entry) => {
      used(glyph)
      picked.current(tonedEmoji(glyph, tone))
    },
    [tone]
  )

  return (
    <div className="vu-pop vu-emoji-pop" role="dialog" aria-label="Emoji">
      <div className="vu-emoji-head">
        <input
          className="vu-input vu-emoji-search"
          ref={searchBox}
          value={query}
          placeholder="Search emoji"
          aria-label="Search emoji"
          autoComplete="off"
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => {
            // Nothing typed here sends the message or turns the scene behind the phone.
            if (e.nativeEvent.isComposing || e.keyCode === 229) {
              e.stopPropagation()
              return
            }
            if (e.key === 'ArrowDown') {
              e.preventDefault()
              move(0)
            }
            if (e.key === 'Enter') {
              e.preventDefault()
              e.stopPropagation()
              if (shown[0]) pick(shown[0])
            }
          }}
        />
        {query && (
          <button
            type="button"
            aria-label="Clear search"
            className="vu-emoji-tone"
            onClick={() => {
              setQuery('')
              searchBox.current?.focus()
            }}
          >
            ×
          </button>
        )}
        <motion.button
          type="button"
          className={`vu-emoji-tone${toning ? ' vu-emoji-tone--on' : ''}`}
          aria-label="Skin tone"
          aria-expanded={toning}
          {...gestures(false, quietLift, quietPress)}
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => setToning((was) => !was)}
        >
          <Artwork glyph={tonedEmoji(TONE_HAND, tone)} />
        </motion.button>
      </div>

      {toning ? (
        <div className="vu-emoji-tones" role="radiogroup" aria-label="Skin tone">
          {[null, 0, 1, 2, 3, 4].map((one) => (
            <motion.button
              key={String(one)}
              type="button"
              role="radio"
              aria-label={
                one === null
                  ? 'Default tone'
                  : ['Light', 'Medium light', 'Medium', 'Medium dark', 'Dark'][one]
              }
              aria-checked={tone === one}
              className={`vu-emoji-cell${tone === one ? ' vu-emoji-cell--on' : ''}`}
              {...gestures(false, quietLift, quietPress)}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => {
                setTone(one)
                setToning(false)
              }}
            >
              <Artwork glyph={tonedEmoji(TONE_HAND, one)} />
            </motion.button>
          ))}
        </div>
      ) : (
        <div className="vu-emoji-tabs" role="tablist">
          {TABS.map((one) => (
            <motion.button
              key={one.id}
              type="button"
              role="tab"
              aria-label={one.label}
              aria-selected={!words && tab === one.id}
              className={`vu-emoji-tab${!words && tab === one.id ? ' vu-emoji-tab--on' : ''}`}
              {...gestures(false, quietLift, quietPress)}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => {
                setTab(one.id)
                setQuery('')
              }}
            >
              <Icon>{one.icon}</Icon>
            </motion.button>
          ))}
        </div>
      )}

      <div className="vu-emoji-scroll">
        <div
          className="vu-emoji-grid"
          data-recent={(!words && (tab === 'recent' || tab === 'frequent')) || undefined}
          ref={grid}
          onKeyDown={(e) => {
            const step = (
              { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -COLUMNS, ArrowDown: COLUMNS } as Record<
                string,
                number
              >
            )[e.key]
            if (step !== undefined) {
              e.preventDefault()
              e.stopPropagation()
              if (active < COLUMNS && e.key === 'ArrowUp') searchBox.current?.focus()
              else move(active + step)
            }
            if (e.key === 'Enter') e.stopPropagation()
          }}
          // Rows change as the grid passes each one, not on every pixel of the scroll.
          onScroll={(e) => {
            const row = Math.floor(e.currentTarget.scrollTop / ROW)
            setTopRow(row)
            if (
              active < (row - ROWS_SPARE) * COLUMNS ||
              active >= (row + ROWS_SHOWN + ROWS_SPARE) * COLUMNS
            ) {
              setActive(Math.min(shown.length - 1, row * COLUMNS))
              setHover(null)
            }
          }}
        >
          {firstRow > 0 && <div className="vu-emoji-gap" style={{ height: firstRow * ROW }} />}
          {onPage.map((entry, i) => {
            const index = firstRow * COLUMNS + i
            return (
              <EmojiCell
                key={entry[0]}
                entry={entry}
                index={index}
                current={index === active}
                glyph={tonedEmoji(entry[0], tone)}
                onPick={pick}
                onHover={setHover}
                onFocus={setActive}
              />
            )
          })}
          {lastRow < rows && (
            <div className="vu-emoji-gap" style={{ height: (rows - lastRow) * ROW }} />
          )}
          {shown.length === 0 && <p className="vu-empty vu-empty--flush">No emoji found</p>}
        </div>
        <div className="vu-scroll-fade" />
      </div>
      <div className="vu-emoji-preview">
        {preview && (
          <>
            <Artwork glyph={tonedEmoji(preview[0], tone)} />
            <div>
              <strong>{preview[1]}</strong>
              <small>:{alias(preview)}:</small>
            </div>
          </>
        )}
      </div>
    </div>
  )
}

const EmojiCell = memo(function EmojiCell({
  entry,
  index,
  current,
  glyph,
  onPick,
  onHover,
  onFocus
}: {
  entry: Entry
  index: number
  current: boolean
  glyph: string
  onPick: (entry: Entry) => void
  onHover: (entry: Entry | null) => void
  onFocus: (index: number) => void
}) {
  return (
    <button
      type="button"
      data-index={index}
      tabIndex={current ? 0 : -1}
      className="vu-emoji-cell"
      aria-label={entry[1]}
      onMouseEnter={() => onHover(entry)}
      onMouseLeave={() => onHover(null)}
      onFocus={() => {
        onHover(null)
        onFocus(index)
      }}
      onMouseDown={(e) => e.preventDefault()}
      onClick={() => onPick(entry)}
    >
      <Artwork glyph={glyph} />
    </button>
  )
})

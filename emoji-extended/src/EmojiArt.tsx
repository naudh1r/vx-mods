import { useLayoutEffect, useState, type JSX } from 'react'
import index from './emojiArt.json'

const tiles: Record<string, number> = index
export function tileOf(glyph: string): number | undefined {
  const key = glyph.replaceAll('\ufe0f', '')
  return Object.hasOwn(tiles, key) ? tiles[key] : undefined
}

// The release kit copies assets/ beside renderer.js. Hold a small warm set, leaving
// pages still in use to the browser's normal CSS image cache.
const warm = new Map<number, HTMLImageElement>()
const pending = new Map<number, Promise<boolean>>()
const pageOf = (tile: number) => Math.floor(tile / 9)
const url = (page: number) => 'vxmod://emoji-extended/assets/openmoji/page-' + page + '.webp'

function load(page: number): Promise<boolean> {
  const hit = warm.get(page)
  if (hit) {
    warm.delete(page)
    warm.set(page, hit)
    return Promise.resolve(true)
  }
  const waiting = pending.get(page)
  if (waiting) return waiting
  const image = new Image()
  image.src = url(page)
  const done = image
    .decode()
    .then(
      () => {
        warm.set(page, image)
        if (warm.size > 32) warm.delete(warm.keys().next().value!)
        return true
      },
      () => false
    )
    .finally(() => pending.delete(page))
  pending.set(page, done)
  return done
}

export function prepare(glyphs: string[]): Promise<boolean[]> {
  const pages = new Set<number>()
  for (const glyph of glyphs) {
    const tile = tileOf(glyph)
    if (tile !== undefined) pages.add(pageOf(tile))
  }
  return Promise.all([...pages].map(load))
}

export function Artwork({ glyph }: { glyph: string }): JSX.Element {
  const tile = tileOf(glyph)
  const page = tile === undefined ? -1 : pageOf(tile)
  const [ready, setReady] = useState(() => (warm.has(page) ? page : -1))
  const [failed, setFailed] = useState<number>()
  useLayoutEffect(() => {
    if (page < 0) return
    let live = true
    if (warm.has(page)) setReady(page)
    else
      void load(page).then((ok) => {
        if (live) {
          if (ok) setReady(page)
          else setFailed(page)
        }
      })
    return () => {
      live = false
    }
  }, [page])
  if (tile === undefined || (failed === page && ready !== page)) return <>{glyph}</>
  // Percentages align a whole 76px cell, including the two transparent edge pixels.
  return (
    <span
      className="vu-emoji-art"
      data-loading={ready !== page || undefined}
      style={
        ready === page
          ? {
              backgroundImage: 'url("' + url(page) + '")',
              backgroundPosition:
                ((tile % 3) * 100) / 2 + '% ' + ((Math.floor(tile / 3) % 3) * 100) / 2 + '%'
            }
          : undefined
      }
    >
      <span>{glyph}</span>
    </span>
  )
}

import { characterInfo, clock, gameFacts, type InventoryAction, type SlotSettled } from '@vx/modkit/renderer'
import { readerGenderOf, seededRand } from '@vx/modkit/shared'
import { delayOf, indexOf, npcDelayOf, playerOffset } from './cycle'
import { noteNear } from './doubt'
import { id } from './mod'
import { foundOut, relationships, semesterDays, type Chance, type State } from './preferences'

/** The reader among those who can conceive; no character's id can match it. */
export const reader = '@reader'

// Fictional game balance: the bands in cycle.ts, at half strength below her likeliest days, rolled once three days have passed.
export const scale = (percent: number) => percent >= 25 ? 1 : 0.5
/** What pulling out leaves of a chance. */
export const pulledOut = 0.25
const waitSlots = 6
const doses = [[2, 0.95], [4, 0.85], [waitSlots, 0.6]] as const

export const slotOf = (date: number, time: number) => date * 2 + time

/** One waiting chance per partner and half-day. Nobody already pregnant takes another. */
export function expose(slot: number, carrier: string, by: string, percent: number, out = false) {
  if (percent > 0 && by === reader) relationships.set(noteNear(relationships.read(), carrier, Math.floor(slot / 2)))
  const state = relationships.read()
  if (percent <= 0 || Object.hasOwn(state.pregnancies, carrier) || (Object.hasOwn(state.couples, carrier) && !state.couples[carrier].over)) return
  // Not for six weeks after a baby.
  if (Object.hasOwn(state.babies, carrier) && Math.floor(slot / 2) - state.babies[carrier].at(-1)!.on < 42) return
  if (state.chances.some(c => c.slot === slot && c.carrier === carrier && c.by === by)) return
  relationships.set({ ...state, chances: [...state.chances, { slot, carrier, by, percent, ...(out ? { out: true as const } : {}) }],
    ...(carrier === reader ? { risk: Math.floor(slot / 2) } : {}) })
}

type Season = SlotSettled['before']['calendar']['season']

/**
 * A chance as its own semester had it. Slots only go below zero over a break, whose days `skipped`
 * leaves out, so the same roll falls on the same day of term whichever side of it that is.
 */
function origin({ slot }: Chance, state: State, season: Season) {
  if (slot >= 0) return { slot, term: state.term, offset: state.offset, back: 0, skipped: 0 }
  const back = season === 'fall' ? 210 : 155
  const offset = state.offset === undefined ? undefined : indexOf(-back, state.offset)
  return { slot: slot + 2 * back, term: state.term - 1, offset, back, skipped: back - semesterDays }
}

/** A period that came since, one already due that day among them, means nothing took. */
function bledSince({ carrier }: Chance, { slot, term, offset }: ReturnType<typeof origin>, run: string): boolean {
  const date = Math.floor(slot / 2)
  const own = carrier === reader
  const cycle = own ? offset ?? playerOffset(run) : characterInfo(carrier)?.moodCycleOffset ?? 0
  const delay = (start: number) => own ? delayOf(run, term, start) : npcDelayOf(run, carrier, term, start)
  const due = date - indexOf(date, cycle)
  if (due + delay(due) > date) return true
  const last = date + waitSlots / 2
  const start = last - indexOf(last, cycle)
  return start > date && start + delay(start) <= last
}

/** Mends what earlier versions left: a break counted as days along, and rolls hung on a date that moves. */
export function mendPregnancies(season: Season) {
  const state = relationships.read()
  let changed = false
  const pregnancies = Object.fromEntries(Object.entries(state.pregnancies).map(([carrier, own]) => {
    const next = { ...own }
    // Every break adds to `paused`, so a day before this term without any was never paused.
    if (carrier === reader && own.since < 0 && own.paused === 0) next.paused = (season === 'fall' ? 210 : 155) - semesterDays
    if (carrier !== reader) {
      next.mark ??= String(own.since)
      next.day ??= indexOf(own.since, characterInfo(carrier)?.moodCycleOffset ?? 0)
    }
    changed ||= next.paused !== own.paused || next.mark !== own.mark || next.day !== own.day
    return [carrier, next]
  }))
  if (changed) relationships.set({ ...state, pregnancies })
}

/** Rolls each chance whose wait is over, once. The roll belongs to the encounter, so a reload repeats it. */
export function settleChances({ before }: Pick<SlotSettled, 'before'>) {
  const { season } = before.calendar
  mendPregnancies(season)
  const now = slotOf(before.date, before.time)
  rollChances(season, (c, skipped) => now - c.slot - 2 * skipped >= waitSlots)
}

/** Rolls whatever a semester leaves waiting on somebody else, before its break. */
export const rollLeft = (season: Season) => rollChances(season, ({ carrier }) => carrier !== reader)

function rollChances(season: Season, isDue: (chance: Chance, skipped: number) => boolean) {
  const run = gameFacts().playthroughId
  const state = relationships.read()
  const due = state.chances.filter(c => isDue(c, origin(c, state, season).skipped))
  if (!run || !due.length) return
  const pregnancies = { ...state.pregnancies }
  const couples = { ...state.couples }
  for (const chance of due) {
    const { carrier, by, percent, cut = 0, out } = chance
    const from = origin(chance, state, season)
    if (Object.hasOwn(pregnancies, carrier) || bledSince(chance, from, run)) continue
    const roll = seededRand(`${id}:conceive:v1:${run}:${from.term}:${from.slot}:${carrier}:${by}`)() * 100
    if (roll >= percent * scale(percent) * (out ? pulledOut : 1) * (1 - cut)) continue
    const date = Math.floor(from.slot / 2)
    // Another's, rolled on the night itself, stands unless the reader was first.
    // Of two on one night, either.
    const theirs = Object.hasOwn(couples, carrier) && !couples[carrier].over ? couples[carrier] : undefined
    if (theirs) {
      const day = date - from.back
      const stamp = /^(\d+):(\d+)$/.exec(theirs.mark)
      const order = stamp && Number.isSafeInteger(+stamp[1]) && Number.isSafeInteger(+stamp[2])
        ? from.term - Number(stamp[1]) || from.slot - Number(stamp[2])
        : day - theirs.on
      if (order < 0 || (order === 0 && seededRand(`${id}:couple:first:v1:${run}:${from.term}:${from.slot}:${carrier}`)() < 0.5)) {
        couples[carrier] = { with: theirs.with, on: day, mark: `${from.term}:${from.slot}`, ...(theirs.fling ? { fling: true } : {}), doubt: { mine: true, ...(theirs.fling ? { he: true } : {}) } }
      }
      continue
    }
    pregnancies[carrier] = { since: date - from.back, paused: carrier === reader ? from.skipped : 0, by, ...(carrier === reader ? {}
      : { day: indexOf(date, characterInfo(carrier)?.moodCycleOffset ?? 0), mark: `${from.term}:${from.slot}` }) }
  }
  relationships.set({
    ...state, pregnancies, couples, chances: state.chances.filter(c => !due.includes(c))
  })
}

/** Days along, the breaks between semesters left out. */
export function daysAlong(state: Pick<State, 'pregnancies'>, carrier: string, date: number): number | undefined {
  const own = Object.hasOwn(state.pregnancies, carrier) ? state.pregnancies[carrier] : undefined
  return own && Math.max(0, date - own.since - own.paused)
}

/** Blind before day 10, a coin toss until day 14, then sure. Never a false positive. */
function detects(state: State, date: number, run: string): boolean {
  const days = daysAlong(state, reader, date)
  if (days === undefined || days < 10) return false
  return days >= 14 || seededRand(`${id}:test:v1:${run}:${state.term}:${date}`)() < 0.5
}

/** What one of these does as it is used, or null where it does nothing now. */
export const careAction: InventoryAction = {
  offer({ id: item, date, time, count }) {
    const { playthroughId, readerPronouns } = gameFacts()
    if (count < 1 || !playthroughId || readerGenderOf(readerPronouns) !== 'female') return null
    const state = relationships.read()
    if (item === 'test') {
      if (state.known) return null
      const positive = detects(state, date, playthroughId)
      return { label: 'Take test', next: {
        ...state, test: { date, positive }, notice: positive ? 'positive' : 'negative', ...(positive ? foundOut(state) : {})
      } }
    }
    if (item !== 'emergency' || state.known) return null
    const now = slotOf(date, time)
    if (state.dose === now) return null
    const season = clock()?.season ?? 'spring'
    const chances = state.chances.map(chance => {
      const since = now - chance.slot - 2 * origin(chance, state, season).skipped
      const works = chance.carrier === reader && doses.find(([slots]) => since <= slots)
      return works ? { ...chance, cut: Math.max(chance.cut ?? 0, works[1]) } : chance
    })
    return { label: 'Take', next: { ...state, chances, dose: now, notice: 'dose' } }
  }
}

import { characterInfo, gameFacts, type InventoryAction, type SlotSettled } from '@vx/modkit/renderer'
import { readerGenderOf, seededRand } from '@vx/modkit/shared'
import { delayOf, indexOf, playerOffset } from './cycle'
import { id } from './mod'
import { relationships, type Chance, type State } from './preferences'

/** The reader among those who can conceive; no character's id can match it. */
export const reader = '@reader'

// Fictional game balance: the bands in cycle.ts at half strength, rolled once three days have passed.
const scale = 0.5
const waitSlots = 6
const doses = [[2, 0.95], [4, 0.85], [waitSlots, 0.6]] as const

export const slotOf = (date: number, time: number) => date * 2 + time

/** One waiting chance per partner and half-day. Nobody already pregnant takes another. */
export function expose(slot: number, carrier: string, by: string, percent: number) {
  const state = relationships.read()
  if (percent <= 0 || Object.hasOwn(state.pregnancies, carrier)) return
  if (state.chances.some(c => c.slot === slot && c.carrier === carrier && c.by === by)) return
  relationships.set({ ...state, chances: [...state.chances, { slot, carrier, by, percent }],
    ...(carrier === reader ? { risk: Math.floor(slot / 2) } : {}) })
}

/** A period that came within the wait means nothing took. */
function bledAfter({ carrier, slot }: Chance, state: State, run: string): boolean {
  const date = Math.floor(slot / 2)
  const own = carrier === reader
  const offset = own ? state.offset ?? playerOffset(run) : characterInfo(carrier)?.moodCycleOffset ?? 0
  const last = date + waitSlots / 2
  const start = last - indexOf(last, offset)
  return start > date && start + (own ? delayOf(run, state.term, start) : 0) <= last
}

/** Rolls each chance whose wait is over, once. The roll belongs to the encounter, so a reload repeats it. */
export function settleChances({ before }: SlotSettled) {
  const run = gameFacts().playthroughId
  const state = relationships.read()
  const now = slotOf(before.date, before.time)
  const due = state.chances.filter(c => now >= c.slot + waitSlots)
  if (!run || !due.length) return
  const pregnancies = { ...state.pregnancies }
  for (const chance of due) {
    const { carrier, by, slot, percent, cut = 0 } = chance
    if (Object.hasOwn(pregnancies, carrier) || bledAfter(chance, state, run)) continue
    const roll = seededRand(`${id}:conceive:v1:${run}:${state.term}:${slot}:${carrier}:${by}`)() * 100
    if (roll < percent * scale * (1 - cut)) {
      const since = Math.floor(slot / 2)
      pregnancies[carrier] = { since, paused: 0, by, ...(carrier === reader ? {}
        : { day: indexOf(since, characterInfo(carrier)?.moodCycleOffset ?? 0), mark: `${state.term}:${slot}` }) }
    }
  }
  relationships.set({ ...state, pregnancies, chances: state.chances.filter(c => !due.includes(c)) })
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
        ...state, test: { date, positive }, notice: positive ? 'positive' : 'negative', known: positive || undefined
      } }
    }
    if (item !== 'emergency' || state.known) return null
    const now = slotOf(date, time)
    if (state.dose === now) return null
    const chances = state.chances.map(chance => {
      const works = chance.carrier === reader && doses.find(([slots]) => now - chance.slot <= slots)
      return works ? { ...chance, cut: Math.max(chance.cut ?? 0, works[1]) } : chance
    })
    return { label: 'Take', next: { ...state, chances, dose: now, notice: 'dose' } }
  }
}

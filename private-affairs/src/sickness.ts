import { clock, gameFacts, type ModHooks } from '@vx/modkit/renderer'
import { seededRand, type Character } from '@vx/modkit/shared'
import { daysAlong, reader } from './conception'
import { resting } from './decide'
import { expecting } from './expecting'
import { id } from './mod'
import { relationships, type State } from './preferences'

// Mornings only. Anybody wakes up queasy now and then; for these days of a pregnancy it is one in three.
const spell = [18, 56] as const

export function queasy(who: string, date: number, state: State, run: string | null = gameFacts().playthroughId): boolean {
  if (!run) return false
  const days = daysAlong(state, who, date)
  const chance = days !== undefined && days >= spell[0] && days < spell[1] ? 1 / 3 : 1 / 30
  return seededRand(`${id}:queasy:v1:${run}:${state.term}:${date}:${who}`)() < chance
}

// Alone with her, what she knows or fears has a line of its own.
function reasonOf(charId: string, date: number, state: State, alone: boolean): string {
  const stage = expecting(charId, date, state)?.stage
  return !stage || stage === 'unaware' ? 'Nobody knows why, so do not suggest a cause.'
    : !alone ? 'She does not say why.' : stage === 'told' ? 'It is the pregnancy.' : ''
}

/** What a scene is told: how somebody feels this morning, and never why. */
export function queasyLines(cast: readonly Character[], date: number, time: number): string[] {
  const state = relationships.read()
  const rests = resting(date, state)
    ? ['The reader is tired and taking it easy for a few days. Nobody knows why unless the reader has told them, so do not suggest a cause.'] : []
  if (time !== 0) return rests
  const lines = cast.filter(npc => queasy(npc.charId, date, state)).map(npc =>
    `${npc.firstName} has felt queasy since waking up. It shows a little: no appetite, bothered by strong smells, a bit pale. ${reasonOf(npc.charId, date, state, cast.length === 1)}`.trim())
  if (rests.length) return [...lines, ...rests]
  if (queasy(reader, date, state)) {
    lines.push(state.known
      ? 'The reader has felt queasy since waking up, and knows it is their own pregnancy. Anybody else knows only if the reader has told them, or another line here says so.'
      : 'The reader has felt queasy since waking up. Nobody knows why, so do not suggest a cause.')
  }
  return lines
}

/** A queasy morning alone, or a day of rest, pays no bonus for focusing. Company, classes, shifts and grades pay as they do. */
export const settleSceneStats: ModHooks['settleSceneStats'] = (resolved, { ledger, ctx }) => {
  const now = clock()
  if (!now || ctx.sick || !ctx.solo) return resolved
  const state = relationships.read()
  const rests = resting(now.date, state)
  if (!rests && (now.time !== 0 || !queasy(reader, now.date, state))) return resolved
  const deltas = { ...resolved.deltas }
  let cut = false
  for (const key of ['brain', 'body', 'heart'] as const) {
    if (ledger?.[key] !== true || deltas[key] < 2) continue
    deltas[key] -= 1
    cut = true
  }
  if (!cut) return resolved
  return { deltas, lines: [
    ...resolved.lines.filter(line => !line.text.startsWith('You were able to really focus on your own.')),
    { text: `You felt too ${rests ? 'tired' : 'queasy'} to really focus...`, polarity: 'negative' }
  ] }
}

import { addMemory, character, characterInfo, clock, formatNumericGameDate, gameFacts, leaveCampus, scene, startStagedScene, type ModHooks, type SlotReport, type SlotSettled } from '@vx/modkit/renderer'
import { genderOf, globalSlotOf, PRONOUNS, seededRand, type Character, type SceneLine, type StructuredRequest } from '@vx/modkit/shared'
import { expecting } from './expecting'
import { longDate } from './letters'
import { id } from './mod'
import { relationships, semesterDays, type Away, type State } from './preferences'
import { atGoodbye, stage, type Choice } from './stage'

/** Somebody the Dean has expelled while the reader stays: their last days, the goodbye and what is left of it. */

export const goodbyePanel = 'private-affairs-goodbye'

/** How many days somebody has to pack. */
const packing = 3
/** A visit is on a Saturday, this many days after the last at the soonest. */
const between = 10
const saturday = 5

const has = (record: object, key: string) => Object.hasOwn(record, key)
const nameOf = (charId: string) => character(charId)?.firstName ?? 'Somebody'
const how = 'was expelled from Venus University after a hearing'
const fallback = 'living back home and looking for work'
const listed = (names: readonly string[]) => names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`

const awayOf = (charId: string, state: State): Away | undefined => has(state.away, charId) ? state.away[charId] : undefined

/** Whether the reader has heard from her of the pregnancy, which may be over by now. */
const knew = (charId: string, state: State) => has(state.told, charId) || (has(state.endings, charId) && state.endings[charId].knew)
/** Whether they still write to the reader and come by. */
const close = ({ stand }: Away) => stand === 'money' || stand === 'heart' || stand === 'seen'

/** Whether somebody means enough to the reader, and knows it, for a goodbye. */
function partsWith(charId: string, state: State): boolean {
  const flags = characterInfo(charId)?.flags
  return !!flags && !flags.blocked && characterInfo(charId)?.nameKnown === true && (knew(charId, state) || flags.isLover)
}

/** Whose tram goes tonight, while the evening is still the reader's to spend. */
export function leavingNow(state: State = relationships.read()): string | undefined {
  const now = clock()
  return now?.time === 1 ? Object.keys(state.away).find(charId => state.away[charId].last === now.date && !state.away[charId].stand && partsWith(charId, state)) : undefined
}

const says: Record<Choice, string> = {
  with: 'I’m not staying here without you. I’m coming with you, tonight.',
  money: 'I’m staying at VU, but I’ll send you money every week to help you out.',
  heart: 'I can’t send you money, but I’ll be there for you, whatever comes.',
  over: 'I can’t do this. I have to let you go.'
}

/** Goes to see them off, having made up their mind. */
export async function seeOff(charId: string, choice: Choice) {
  await startStagedScene(id, [charId], `I go to the tram stop to see ${nameOf(charId)} before she leaves, and tell her: "${says[choice]}"`,
    () => { stage.set({ item: null, goodbye: { who: charId, choice } }) }, () => leavingNow() === charId)
}

const settledAs: Record<Choice, (name: string) => string> = {
  with: name => `The reader gives up their seat at the university and leaves with ${name} tonight. She may argue, but she lets them. The scene ends with both of them on the tram.`,
  money: name => `The reader stays, and has promised to help ${name} with money every week.`,
  heart: name => `The reader stays, has no money to send, and has promised to be there for ${name} and keep in touch.`,
  over: name => `The reader stays and is letting ${name} go: whatever was between them ends tonight. She takes it in her own way, and does not beg.`
}

/** What the scene at the tram stop is told. */
export function goodbyeLines(): string[] {
  const goodbye = atGoodbye()
  if (!goodbye) return []
  const { who, choice } = goodbye
  const name = nameOf(who)
  return [
    `This scene is ${name}'s last evening in Veridan. She was expelled, her bags are packed, and she and the reader are at the tram stop, on the train_stop background from the first line. ${settledAs[choice](name)} Nothing else said tonight changes that.`,
    `${choice === 'with' ? 'Where the two of them go is hers to suggest' : 'Where she goes and what she means to do there is hers to say'}, once, in a sentence that fits her background and her family: somewhere other than Veridan. She is sad or angry as she really would be, but she has a plan, and is never helpless or pitiful.`,
    'The tram comes once the two have said what they have to say, not before the reader has answered her. Nobody brings in a birth or a due date, and nobody lets her stay.'
  ]
}

const nowField = 'privateAffairsNow'
/** Asks the ending of a goodbye where it leaves her. */
export function askNow(request: StructuredRequest): StructuredRequest {
  const goodbye = atGoodbye()
  const { properties, required } = request.schema.schema
  if (!goodbye || goodbye.choice === 'with' || !properties || typeof properties !== 'object' || !Array.isArray(required)) return request
  return {
    ...request,
    user: `${request.user}\nFor ${nowField}, write what ${nameOf(goodbye.who)} will be doing from tomorrow on, as SCENE SO FAR has it or else as fits her, as one short lowercase phrase that reads after "she is now" and starts with an -ing verb, like "living with her aunt by the sea and working at a bakery". It is somewhere other than Veridan and says nothing of the pregnancy.`,
    schema: { ...request.schema, schema: { ...request.schema.schema, properties: { ...properties, [nowField]: { type: 'string' } }, required: [...required, nowField] } }
  }
}
function nowOf(ledger: object | null): string | undefined {
  const raw = ledger ? (ledger as Record<string, unknown>)[nowField] : undefined
  const text = typeof raw === 'string' ? raw.trim().replace(/^(?:she is now|she is|now)\s+/i, '').replace(/[.\s]+$/, '') : ''
  return /^\w+ing\b/i.test(text) && text.length <= 140 && !/pregnan|\bbaby\b/i.test(text) ? text[0].toLowerCase() + text.slice(1) : undefined
}

type Slot = Pick<SlotReport, 'before' | 'closingCast'>
const ordinary = ({ before }: Slot) => !before.replaying && !before.createdScene
/** Whoever leaves this evening with no goodbye at the stop. */
const unseen = ({ before }: Slot, state: State): string[] => before.time !== 1 ? [] : Object.keys(state.away).filter(charId =>
  state.away[charId].last === before.date && !state.away[charId].stand && atGoodbye()?.who !== charId)
const beside = ({ closingCast }: Slot, charId: string) => closingCast.some(npc => npc.charId === charId)

const status = (text: string, polarity?: 'positive' | 'negative'): SceneLine => ({ speaker: '', text, status: { marks: [], ...(polarity ? { polarity } : {}) } })

/** What an evening's report says of whoever left on it. */
export function awayReport(ctx: SlotReport): SceneLine[] {
  const { date, time } = ctx.before
  if (!ordinary(ctx) || ctx.nextSlot === globalSlotOf(date, time)) return []
  const state = relationships.read()
  const goodbye = atGoodbye()
  const name = goodbye && nameOf(goodbye.who)
  return [
    ...(goodbye ? [goodbye.choice === 'with' ? status(`You gave up your seat at VU and left with ${name}.`)
      : status(`${name} took the last tram out of Veridan tonight.${goodbye.choice === 'over' ? ' You let her go.' : ' You promised to stay in touch.'}`, goodbye.choice === 'over' ? 'negative' : 'positive')] : []),
    ...unseen(ctx, state).filter(charId => characterInfo(charId)?.nameKnown).map(charId =>
      beside(ctx, charId) ? status(`${nameOf(charId)} took the last tram out of Veridan tonight, straight from being with you.`)
        : partsWith(charId, state) ? status(`${nameOf(charId)} left Veridan tonight. You never said goodbye.`, 'negative') : status(`${nameOf(charId)} has left VU for good.`))
  ]
}

/** The last day of each of those told on `date` that they have to leave, no two on the same one. */
export function lastDays(told: readonly string[], date: number, state: State = relationships.read()): Record<string, number> {
  const taken = new Set(Object.values(state.away).map(({ last }) => last))
  return Object.fromEntries(told.map(charId => {
    let last = date + packing
    while (taken.has(last)) last++
    taken.add(last)
    return [charId, last]
  }))
}

function change(charId: string, leaving: Parameters<typeof leaveCampus>[2]): boolean {
  const done = leaveCampus(id, charId, leaving)
  if (!done.ok) console.warn('[private-affairs] leaving campus failed:', done.error.message)
  return done.ok
}

/** The next Saturday they come by, or undefined where the semester has none left. */
function nextVisit(charId: string, date: number, term: number): number | undefined {
  let on = date + between
  while (on % 7 !== saturday) on++
  if (seededRand(`${id}:visit:v1:${gameFacts().playthroughId}:${term}:${charId}:${date}`)() < 0.5) on += 7
  return on < semesterDays - 7 ? on : undefined
}

/** After every slot: who has to leave starts packing, who left tonight is gone, and who still comes by has a day for it. */
export function settleAway(ctx: SlotSettled) {
  const { before, ledger } = ctx
  if (!ordinary(ctx)) return
  const { date, time } = before
  const { season } = before.calendar
  const goodbye = atGoodbye()
  if (goodbye?.choice === 'with') return relationships.set({ ...relationships.read(), fate: { kind: 'with', who: [goodbye.who] } })
  if (relationships.read().fate) return
  for (const [carrier, { verdict }] of Object.entries(relationships.read().cases)) {
    const state = relationships.read()
    if (!verdict || has(state.away, carrier) || !character(carrier)) continue
    const last = lastDays([carrier], date, state)[carrier]
    const name = nameOf(carrier)
    if (change(carrier, { how, now: fallback, here: { from: date, to: last, room: true, why: `${name} has until ${longDate(last, season)} to pack and leave, goes to no more classes, and lives in her dorm room until then.` } })) {
      relationships.set({ ...state, away: { ...state.away, [carrier]: { last } } })
    }
  }
  if (time !== 1) return
  if (goodbye) {
    const { who, choice } = goodbye as { who: string; choice: Exclude<Choice, 'with'> }
    const now = nowOf(ledger)
    if (awayOf(who, relationships.read())) {
      put(who, { stand: choice })
      if (now || choice === 'over') change(who, { ...(now ? { now } : {}), ...(choice === 'over' ? { parted: true, quiet: true } : {}) })
      addMemory(id, who, { date, ...(choice === 'over' ? { type: 'disliked' as const, desc: 'the reader let her go on the night she had to leave' }
        : { type: 'liked' as const, desc: `the reader came to the tram stop and promised to ${choice === 'money' ? 'help her out every week' : 'be there for her'}` }) })
    }
  }
  for (const charId of unseen(ctx, relationships.read())) {
    if (!partsWith(charId, relationships.read())) continue
    if (beside(ctx, charId)) {
      put(charId, { stand: 'seen' })
      continue
    }
    put(charId, { stand: 'missed' })
    addMemory(id, charId, { date, type: 'hated', desc: 'the reader never came to say goodbye on the night she had to leave' })
  }
  for (const [charId, one] of Object.entries(relationships.read().away)) {
    const { last, visit } = one
    if (date < last || (visit !== undefined && date < visit) || !close(one) || characterInfo(charId)?.flags.blocked) continue
    const next = nextVisit(charId, Math.max(date, last), relationships.read().term)
    if (next !== undefined && !change(charId, { here: { from: next, to: next, why: `${nameOf(charId)} has moved away from Veridan and is back only for today, to see the reader. She takes the last tram home tonight.` } })) continue
    put(charId, { visit: next ?? semesterDays })
  }
}
function put(charId: string, more: Partial<Away>) {
  const state = relationships.read()
  relationships.set({ ...state, away: { ...state.away, [charId]: { ...state.away[charId], ...more } } })
}

const standsAs: Record<NonNullable<Away['stand']>, string> = {
  money: 'The reader has promised to help her with money every week.',
  heart: 'The reader has no money to send, and has promised to be there for her.',
  over: 'The reader let her go the night she left, and she expects nothing of them.',
  seen: 'She spent her last evening with the reader. Nothing was promised, and she would like to stay in touch.',
  missed: 'The reader never came to say goodbye, and she has not forgotten it.'
}

/** What a scene or a text of theirs is told of it, or undefined for anybody who has nothing to leave. */
export function awayLine(npc: Character, date: number, state: State = relationships.read(), group = false): string | undefined {
  const away = awayOf(npc.charId, state)
  if (!away) return undefined
  const name = npc.firstName
  const { They } = PRONOUNS[genderOf(npc)]
  const why = knew(npc.charId, state) ? 'The hearing was over her pregnancy, which was never registered, and the reader knows it.'
    : group ? 'She has not told the reader or anybody else here why. If asked, she says she would rather not talk about it.'
    : 'The hearing was over her pregnancy, which was never registered. Until she has told the reader of it herself, she says only that she would rather not talk about why.'
  return `${why} ${date <= away.last ? `She leaves on ${longDate(away.last, clock()?.season ?? 'spring')}, in the evening.` : `${away.stand ? standsAs[away.stand] : ''} She knows best what her days are like now.`} Being expelled is final: nobody can appeal it, and ${name} never studies at Venus University again. ${They} may be sad, angry or relieved, but has a plan of her own and is never helpless or pitiful.`
}

/** The same for a scene or a text that says nothing of her pregnancy, which would have brought it. */
export const awayLines = (npc: Character, date: number, group = false): string[] =>
  expecting(npc.charId, date)?.stage === 'told' ? [] : [awayLine(npc, date, relationships.read(), group) ?? []].flat()

/** What a post or a text sent unasked is told. */
export const awayNote = (npc: Character, date: number, state: State = relationships.read()): string[] => {
  const away = awayOf(npc.charId, state)
  return !away ? [] : [`  ${npc.firstName} ${date <= away.last ? 'is packing up to leave the university' : 'writes from her new life away from Veridan, not from campus'}. She says nothing of why she had to leave.`]
}

/** Whether the reader is letting somebody go this very evening. */
export const partingWith = (charId: string): boolean => { const goodbye = atGoodbye(); return goodbye?.who === charId && goodbye.choice === 'over' }

/** What somebody who has left texts the reader about by themself, if this is a day for it. */
export function awayNews(charId: string, date: number, time: number, state: State): string | undefined {
  const away = awayOf(charId, state)
  // The morning after is written while the last evening is still being settled.
  const goodbye = atGoodbye()
  const tonight = !away || away.stand ? undefined : goodbye?.who === charId ? goodbye.choice : !goodbye && scene()?.cast.includes(charId) && partsWith(charId, state) ? 'seen' : undefined
  if (!away || !close(tonight && tonight !== 'with' ? { ...away, stand: tonight } : away)) return undefined
  if (date === away.last + 1) return 'letting the reader know that she got there last night, and what it is like so far'
  return away.visit === date && time === 0 ? 'telling the reader that she is in Veridan just for today, and that she wants to see them' : undefined
}

/** What an opening is told of whoever leaves, or left last night. */
export function awayBlock(date: number, time: number): string {
  const state = relationships.read()
  const on = (day: number) => Object.keys(state.away).filter(charId => state.away[charId].last === day && partsWith(charId, state)).map(nameOf)
  const tonight = time === 1 ? on(date) : []
  // The evening before is still being settled as its morning is written.
  const goodbye = atGoodbye()
  const gone = time === 0 ? on(date - 1) : []
  return tonight.length ? `LEAVING TONIGHT\n${listed(tonight)} has to leave Veridan for good on the last tram tonight. It has not happened yet, and the reader has not said goodbye. Let the narration touch on it in a line.\n\n`
    : gone.length ? `GONE\n${listed(gone)} left Veridan for good last night${goodbye ? `, and the reader was there to see it. ${settledAs[goodbye.choice](nameOf(goodbye.who))}` : '.'} The narration may touch on her being gone.\n\n` : ''
}

/** Where it stands, as the reader's own page has it. */
export function awayStanding(charId: string, date: number, state: State): string | undefined {
  const away = awayOf(charId, state)
  const now = clock()
  if (!away || !now) return undefined
  const day = away.last < 0 ? 'last semester' : `on ${formatNumericGameDate(away.last, now.season)}`
  return date <= away.last && !away.stand ? `Leaves ${day}` : `Left ${day}${away.stand ? ` · ${standing[away.stand]}` : ''}`
}
const standing: Record<NonNullable<Away['stand']>, string> = {
  money: 'You promised to help her with money', heart: 'You promised to be there for her', over: 'You let her go', seen: 'You were with her until her tram', missed: 'You never said goodbye'
}

/** Leaving with somebody ends the reader's time at the university as well. */
export const goesToo: NonNullable<ModHooks['slotExpels']> = ({ before }) => !before.replaying && !before.createdScene && atGoodbye()?.choice === 'with' ? true : undefined

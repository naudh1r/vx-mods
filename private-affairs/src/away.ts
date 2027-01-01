import { addMemory, character, characterInfo, clock, leaveCampus, scene, startStagedScene, type ModHooks, type SlotReport, type SlotSettled } from '@vx/modkit/renderer'
import { genderOf, PRONOUNS, type Character, type SceneLine, type StructuredRequest } from '@vx/modkit/shared'
import { babyOf } from './birth'
import { expecting } from './expecting'
import { longDate } from './letters'
import { id } from './mod'
import { goingWith } from './endings'
import { taken } from './family'
import { breakVow, lifeNow } from './kin'
import { relationships, type Away, type State } from './preferences'
import { missedNews, settleSaturday } from './saturdays'
import { atGoodbye, stage, type Choice } from './stage'

/** Somebody the Dean has expelled while the reader stays: their last days, the goodbye and what is left of it. */

export const goodbyePanel = 'private-affairs-goodbye'

/** How many days somebody has to pack. */
const packing = 3

const has = (record: object, key: string) => Object.hasOwn(record, key)
const nameOf = (charId: string) => character(charId)?.firstName ?? 'Somebody'
const how = 'was expelled from Venus University after a hearing'
const fallback = 'living back home and looking for work'
const listed = (names: readonly string[]) => names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`

const awayOf = (charId: string, state: State): Away | undefined => has(state.away, charId) ? state.away[charId] : undefined

/** Whether the reader has heard from her of the pregnancy, which may be over by now. */
export const knew = (charId: string, state: State) => has(state.told, charId) || (has(state.endings, charId) && state.endings[charId].knew) || babyOf(charId, state)?.knows === true
/** Whether somebody has only just come to live out of town, and has not written to the reader from there. */
const justMoved = (charId: string, date: number, state: State) => {
  const away = awayOf(charId, state)
  // No break is a hundred days long, and the days of a semester before the last are further off still.
  return !!away?.moved && away.moved !== 'home' && away.last < 0 && away.last > -100 && date <= 6 && !has(state.texted, charId)
}

/** What somebody who has moved out writes to the reader as the new semester begins, all of them at once. One who has yet to tell the reader why does that instead. */
export const greetings = (date: number, state: State): { charId: string; about: string }[] => Object.keys(state.away)
  .filter(charId => justMoved(charId, date, state) && has(state.told, charId)).map(charId => ({ charId, about: greeting(charId, date, state) }))

function greeting(charId: string, date: number, state: State): string {
  const at = expecting(charId, date, state)
  const why = `she ${state.away[charId].moved === 'graduated' ? 'graduated and moved' : 'gave up campus over the break and moved'} to a small town up the tram line${at ? ` to have the baby, and is in week ${at.week}` : ''}`
  if (state.away[charId].stand === 'parted') return `letting the reader know, this once, how her life goes on after what the two settled: over the break she left campus, and she is ${state.partings[charId]?.now ?? 'doing fine'}. There are no hard feelings, and she wants nothing from them`
  return state.away[charId].stand === 'over' ? `letting the reader know, this once, that ${why}. She is doing fine and wants nothing from them`
    : `how the break was and how she is doing: ${why}. She would like to see the reader there some Saturday${has(state.vows, charId) ? ', and is counting on what they promised her' : at ? ', and asks them plainly what they mean to be to her and the baby' : ''}`
}
/** She wanted that said and nothing more. */
export function greeted(charId: string, date: number) {
  const state = relationships.read()
  if (!justMoved(charId, date, state)) return
  const { stand } = state.away[charId]
  if (stand === 'over' || stand === 'parted') change(charId, { quiet: true })
  else relationships.set({ ...state, asks: { ...state.asks, [charId]: state.term } })
}

/** Whether they still write to the reader, and would have them come out. */
const close = ({ stand }: Away) => stand === 'heart' || stand === 'seen'

/** Whether somebody means enough to the reader, and knows it, for a goodbye. */
export function partsWith(charId: string, state: State = relationships.read()): boolean {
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
  heart: 'I’m staying at VU, but every Saturday I’ll be on that tram. You’re not doing this alone.',
  over: 'I can’t do this. I have to let you go.'
}

/** Goes to see them off, having made up their mind. */
export async function seeOff(charId: string, choice: Choice) {
  await startStagedScene(id, [charId], `I go to the tram stop to see ${nameOf(charId)} before she leaves, and tell her: "${says[choice]}"`,
    () => { stage.set({ item: null, goodbye: { who: charId, choice } }) }, () => leavingNow() === charId)
}

const settledAs: Record<Choice, (name: string) => string> = {
  with: name => `The reader gives up their seat at the university and leaves with ${name} tonight. She may argue, but she lets them. The scene ends with both of them on the tram.`,
  heart: name => `The reader stays, and has promised to come out to see ${name} every Saturday and to be there for her.`,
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
  if (!ordinary(ctx)) return []
  const state = relationships.read()
  const goodbye = atGoodbye()
  const name = goodbye && nameOf(goodbye.who)
  return [
    ...(goodbye ? [goodbye.choice === 'with' ? status(`You gave up your seat at VU and left with ${name}.`)
      : status(`${name} took the last tram out of Veridan tonight.${goodbye.choice === 'over' ? ' You let her go.' : ' You promised to come on Saturday.'}`, goodbye.choice === 'over' ? 'negative' : 'positive')] : []),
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

/** After every slot: who has to leave starts packing, and who left tonight is gone. */
export function settleAway(ctx: SlotSettled) {
  const { before, ledger } = ctx
  if (!ordinary(ctx)) return
  const { date, time } = before
  const { season } = before.calendar
  const goodbye = atGoodbye()
  if (goodbye?.choice === 'with') return relationships.set({ ...relationships.read(), fate: goingWith(goodbye.who) })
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
  settleSaturday(ctx)
  if (time !== 1) return
  if (goodbye) {
    const { who, choice } = goodbye as { who: string; choice: Exclude<Choice, 'with'> }
    const now = nowOf(ledger)
    if (awayOf(who, relationships.read())) {
      put(who, { stand: choice, ...(choice === 'over' ? { left: date } : {}) })
      if (choice === 'over') breakVow(who, date)
      if (now || choice === 'over') change(who, { ...(now ? { now } : {}), ...(choice === 'over' ? { parted: true, quiet: true } : {}) })
      addMemory(id, who, { date, ...(choice === 'over' ? { type: 'disliked' as const, desc: 'the reader let her go on the night she had to leave' }
        : { type: 'liked' as const, desc: 'the reader came to the tram stop and promised to be there for her' }) })
    }
  }
  for (const charId of unseen(ctx, relationships.read())) {
    if (!partsWith(charId, relationships.read())) continue
    if (beside(ctx, charId)) {
      put(charId, { stand: 'seen' })
      continue
    }
    put(charId, { stand: 'missed', left: date })
    breakVow(charId, date)
    addMemory(id, charId, { date, type: 'hated', desc: 'the reader never came to say goodbye on the night she had to leave' })
  }
  for (const [charId, { word, left }] of Object.entries(relationships.read().away)) {
    // Whoever gave up and never got a last text through is gone all the same.
    if (word !== undefined && left !== undefined && date >= word) finishWith(charId)
  }
}
/** Her last word is said: a relationship ends with it, and she writes no more. */
export function finishWith(charId: string) {
  const { word, ...away } = relationships.read().away[charId]
  if (word === undefined) return
  change(charId, { parted: true, quiet: true })
  relationships.set({ ...relationships.read(), away: { ...relationships.read().away, [charId]: away } })
}
function put(charId: string, more: Partial<Away>) {
  const state = relationships.read()
  relationships.set({ ...state, away: { ...state.away, [charId]: { ...state.away[charId], ...more } } })
}

const standsAs: Record<NonNullable<Away['stand']>, string> = {
  heart: 'The reader has promised to be there for her.',
  over: 'The reader has let her go, and she expects nothing of them.',
  seen: 'She spent her last evening with the reader. Nothing was promised, and she would like to stay in touch.',
  missed: 'The reader never came to say goodbye, and she has not forgotten it.',
  parted: 'The two have settled that they go separate ways, and nobody is to blame.'
}

/** The same for whoever her family has fetched home, from campus or from where she lived by then. */
function fetchedLine({ charId, firstName: name }: Character, { stand, moved }: Away, state: State, group: boolean): string {
  const before = moved === 'home' ? 'her place on campus is gone' : moved ? `she had ${moved === 'graduated' ? 'graduated' : 'given up campus'} before that` : 'she had been expelled before that'
  return `${name}'s family fetched her home over the pregnancy, and ${before}${group ? '. Nobody here says why aloud unless it is already known to everybody' : ''}. ${taken(charId, state) ? `She lives at home with them now. ${stand === 'parted' ? standsAs.parted : ''}` : `She has walked out on them since and lives in a small place of her own up the tram line. ${stand ? standsAs[stand] : ''}`} She has a mind of her own and is never helpless or pitiful.`
}

/** The same for whoever moved out to have the baby. */
function movedLine(npc: Character, { stand, moved }: Away, state: State, group: boolean): string {
  const name = npc.firstName
  const why = knew(npc.charId, state) ? group ? `${name} moved away over the pregnancy, which nobody here says aloud unless it is already known to everybody.` : 'She moved there to have the baby, and the reader knows it.'
    : group ? 'She has not told the reader or anybody else here why she moved. If asked, she says she needed some quiet.' : 'She moved there over the pregnancy. Until she has told the reader of it herself, she says only that she needed some quiet.'
  return `${name} lives in a small town up the tram line since the break${moved === 'graduated' ? ', having graduated' : ', and finishes her degree from home. Nobody made her leave, and she does not come back to live or take classes on campus'}. ${why} ${stand === 'parted' ? standsAs.parted : stand === 'over' ? 'It is over between the two, and she expects nothing of the reader.' : stand === 'heart' ? standsAs.heart : 'Nothing is promised between the two, and she would like the reader to come out and see her.'} She knows best what her days are like now, has made her own mind up about this and is never helpless or pitiful.`
}

/** What a scene or a text of theirs is told of it, or undefined for anybody who has nothing to leave. */
export function awayLine(npc: Character, date: number, state: State = relationships.read(), group = false): string | undefined {
  const away = awayOf(npc.charId, state)
  if (!away) return undefined
  if (away.moved === 'home' || taken(npc.charId, state)) return fetchedLine(npc, away, state, group)
  if (away.moved) return movedLine(npc, away, state, group)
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
  return !away ? [] : [`  ${npc.firstName} ${date <= away.last ? 'is packing up to leave the university' : 'writes from her new life away from Veridan, not from campus'}. She says nothing of why she ${away.moved ? 'moved' : 'had to leave'}.`]
}

/** Whether the reader is letting somebody go this very evening. */
export const partingWith = (charId: string): boolean => { const goodbye = atGoodbye(); return goodbye?.who === charId && goodbye.choice === 'over' }

/** What somebody who has left texts the reader about by themself, if this is a day for it. */
export function awayNews(charId: string, date: number, state: State): string | undefined {
  const away = awayOf(charId, state)
  // The morning after is written while the last evening is still being settled.
  const goodbye = atGoodbye()
  const tonight = !away || away.stand ? undefined : goodbye?.who === charId ? goodbye.choice : !goodbye && scene()?.cast.includes(charId) && partsWith(charId, state) ? 'seen' : undefined
  if (away?.word !== undefined) return `${characterInfo(charId)?.flags.isLover ? 'ending things with the reader for good' : 'telling the reader that this is the last they hear from her'}, as they stopped coming and stopped writing`
  if (!away || !close(tonight && tonight !== 'with' ? { ...away, stand: tonight } : away)) return undefined
  if (justMoved(charId, date, state) && has(state.told, charId)) return greeting(charId, date, state)
  if (date === away.last + 1 && away.moved !== 'home') return 'letting the reader know that she got there last night, and what it is like so far'
  return missedNews(charId, date, state)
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
  if (away.stand === 'parted') return lifeNow(charId, state) ?? 'You went separate ways'
  if (taken(charId, state)) return 'Her family took her home'
  if (away.moved) return movedAs[away.stand === 'heart' ? 'heart' : away.stand === 'over' ? 'over' : 'seen']
  const day = away.last < 0 ? 'last semester' : `on ${longDate(away.last, now.season)}`
  return date <= away.last && !away.stand ? `Leaves ${day}` : `Left ${day}${away.stand ? ` · ${standing[away.stand]}` : ''}`
}
const movedAs = { heart: 'You promised her your Saturdays', over: 'She’s doing this without you', seen: 'Up the tram line · You haven’t visited yet' }
const standing: Record<NonNullable<Away['stand']>, string> = {
  heart: 'You promised her your Saturdays', over: 'You let her go', seen: 'You were with her until her tram', missed: 'You never said goodbye', parted: 'You went separate ways'
}

/** Leaving with somebody ends the reader's time at the university as well. */
export const goesToo: NonNullable<ModHooks['slotExpels']> = ({ before }) => !before.replaying && !before.createdScene && atGoodbye()?.choice === 'with' ? true : undefined

import { confirmedUse } from './encounters'
import { atHome, supplies } from './stock'
import { charCommitment, character, characterInfo, clock, gameFacts, leaveCampus, npcRelationships, rosterIds, scene, type SceneView, type SlotReport, type SlotSettled } from '@vx/modkit/renderer'
import { affectionFor, charKeyOf, dispositionOf, genderOf, npcPairOf, PRONOUNS, seededRand, type Character, type Season, type StructuredRequest } from '@vx/modkit/shared'
import { pulledOut, reader, scale as oneNight, slotOf } from './conception'
import { doubtLines, heLearns, noteNear, raiseDoubts, resultIn, resultOver, settleFather, settleKnown, settleTest, testable, testsAlone } from './doubt'
import { cycleAt, cycleLength, indexOf } from './cycle'
import { hearingDay, lastDay, longDate, officeDay } from './letters'
import { sampleBy } from './proof'
import { id } from './mod'
import { othersIn } from './partners'
import { npcCovered } from './pills'
import { stage } from './stage'
import { currentPreference, relationships, type Case, type Couple, type Effects, type Of, type State, type What } from './preferences'

/**
 * A pregnancy between two characters, with the reader no part of it. It begins off screen between two who are
 * dating, or in a scene between any two; the two settle it among themselves, and the reader is told, hears of it on campus or reads it on the feed.
 */

// Fictional game balance: what a night in is worth beside the bands in cycle.ts, and what is left of it.
const scale = 1.5
const onPill = 0.05
const withCondoms = 0.3
/** How often her closest friend hears from her that it could be the reader's, and it goes round with the rest. */
const herFriend = 0.35
/** How long after another has ended nothing begins. */
const apart = 30
/** Days to a birth, and days it is talked of once it is over. */
const term = 266
const oldNews = 28
const fresh = 14
const quietSlots = 4

const has = (record: object, key: string) => Object.hasOwn(record, key)
const nameOf = (charId: string) => character(charId)?.firstName ?? 'somebody'
const roll = (what: string, { mark }: Pick<Couple, 'mark'>, her: string) => seededRand(`${id}:couple:${what}:v1:${gameFacts().playthroughId}:${her}:${mark}`)()
const span = (from: number, to: number, at: number) => from + Math.floor(at * (to - from + 1))

/** Whether somebody carries another student's child. */
export const carriesAnothers = (charId: string, state: State = relationships.read()): boolean => has(state.couples, charId) && !state.couples[charId].over

/** The day she finds out on, and tells him. */
function foundOn(her: string, own: Couple): number {
  const start = indexOf(own.on, characterInfo(her)?.moodCycleOffset ?? 0)
  return own.on + cycleLength - start + span(4, 9, roll('found', own, her))
}

type Shared = { her: string; own: Couple }
/**
 * Every pregnancy `charId` is one of the two in, once they know of it and until it is old news. He may have
 * more than one: first whichever still has something open, and last those that are over.
 */
function allShared(charId: string, date: number, state: State = relationships.read()): Shared[] {
  const open = ({ over, doubt, what, told, out }: Couple) => over ? 0 : doubt && !doubt.he ? 4 : !what ? 3 : !told && out === undefined ? 2 : 1
  return Object.entries(state.couples).flatMap(([her, own]) => (her === charId || own.with === charId) && date >= foundOn(her, own) && !(own.over && date - own.over.on > fresh) ? [{ her, own }] : [])
    .sort((a, b) => open(b.own) - open(a.own))
}
const sharedBy = (charId: string, date: number, state?: State): Shared | undefined => allShared(charId, date, state)[0]

export const knowsOfTheirs = (charId: string, date: number): boolean => { const at = sharedBy(charId, date); return !!at && !at.own.over }

/** Whether the two have never been a couple. */
const apartNow = (her: string, own: Couple) => !!own.fling && npcPairOf(npcRelationships(), her, own.with)?.dating === undefined
/** Whether campus has nobody but her to talk of: nobody has said whose it is, and he is not who anybody would think of. */
const unsaid = (own: Couple) => !!own.fling && !own.told && !own.verdict && !own.doubt?.named

/** Whoever she is dating instead, whom campus takes for the father while nobody says otherwise. */
const boyfriend = (her: string, own: Couple) => unsaid(own) ? rosterIds().find(one => one !== own.with && genderOf(character(one)!) === 'male' && npcPairOf(npcRelationships(), her, one)?.dating !== undefined) : undefined

export function paternityFor(him: string, date: number, state: State) {
  return allShared(him, date, state).flatMap(({ her, own }) => {
    if (own.with !== him || own.over || unsaid(own) || (!own.told && own.out === undefined)) return []
    if (own.doubt && !own.told && !(own.doubt.named && own.out !== undefined)) return []
    return [{ her, mother: shown(her), week: Math.floor((date - own.on) / 7) + 1,
      status: own.doubt ? 'Possible father' : 'Father' }]
  })
}

/** What her page shows of it once the reader knows. */
export function shownOnPage(charId: string, date: number, state: State): { him?: string; week: number; result?: number } | undefined {
  const at = sharedBy(charId, date, state)
  return at && at.her === charId && !at.own.over && (at.own.told || at.own.out !== undefined) ? { ...(at.own.doubt ? at.own.doubt.test === undefined || !at.own.told || at.own.doubt.solo || at.own.doubt.independent ? {} : { result: at.own.doubt.test + 7 } : unsaid(at.own) ? {} : { him: shown(at.own.with) }), week: Math.floor((date - at.own.on) / 7) + 1 } : undefined
}

/** Two who sit in the waiting room on a morning the reader comes in for something else. */
export function waitingCouple(date: number, state: State): [string, string] | undefined {
  const rand = seededRand(`${id}:couple:waiting:v1:${gameFacts().playthroughId}:${date}`)
  if (rand() >= 0.4) return undefined
  const found = Object.entries(state.couples).filter(([her, own]) => !own.over && date >= foundOn(her, own) && rosterIds().includes(own.with)
    && npcPairOf(npcRelationships(), her, own.with)?.dating !== undefined)
  const pair = found[Math.floor(rand() * found.length)]
  return pair && [pair[0], pair[1].with]
}

function put(her: string, more: Partial<Couple>) {
  const state = relationships.read()
  if (has(state.couples, her)) relationships.set({ ...state, couples: { ...state.couples, [her]: { ...state.couples[her], ...more } } })
}

/** A half-day two who are dating have kept to one of their rooms, rolled there and then. */
function nightIn({ before }: Pick<SlotSettled, 'before'>, inventory: ReturnType<typeof supplies>) {
  const { date, time, npcOverlay: overlay, npcRelationships: pairs } = before
  const run = gameFacts().playthroughId
  if (!run || !overlay || overlay.date !== date || overlay.time !== time) return
  const roster = rosterIds()
  for (const { location, members, host } of overlay.groups) {
    if (location !== 'room' || members.length !== 2 || members.some(one => before.cast.includes(one) || !roster.includes(one))) continue
    const her = members.find(one => genderOf(character(one)!) === 'female')
    const him = members.find(one => genderOf(character(one)!) === 'male')
    if (!her || !him || npcPairOf(pairs, her, him)?.dating === undefined) continue
    const npc = character(her)!
    const covered = npcCovered(npc, date)
    const pair = [npc, character(him)!]
    const careful = pair.some(one => currentPreference(one) === 'condoms')
    if (careful && !pair.sort((a, b) => Number(currentPreference(b) === 'condoms') - Number(currentPreference(a) === 'condoms'))
      .some(one => inventory.take(one.charId, one.charId === host))) continue
    // Off-screen nights keep their original peak bands before the campus multiplier.
    const cycle = cycleAt(date, characterInfo(her)?.moodCycleOffset ?? 0)
    const base = cycle.day === 15 ? 30 : cycle.day === 13 || cycle.day === 14 ? 25 : cycle.percent
    const percent = base * scale * (covered ? onPill : 1) * (careful ? withCondoms : 1)
    maybe(her, him, date, time, percent, !covered && !careful)
  }
}

/** One roll for two who slept with each other. `near` is that he could be the father, whatever comes of it. */
function maybe(her: string, him: string, date: number, time: number, percent: number, near: boolean, each = '') {
  const state = relationships.read()
  const fling = npcPairOf(npcRelationships(), her, him)?.dating === undefined
  const mark = `${state.term}:${slotOf(date, time)}`
  // Of several men on one night, each has luck of his own.
  const took = roll('conceive', { mark: mark + each }, her) * 100 < percent
  if (took || near) relationships.set(noteNear(state, her, date, him, fling))
  if (!took || has(state.couples, her) || has(state.pregnancies, her) || has(state.babies, her) || has(state.away, her) || has(state.away, him)
    || state.pregnancies[reader]?.by === him || date - (state.endings[her]?.on ?? -apart) < apart) return
  relationships.set({ ...relationships.read(), couples: { ...state.couples, [her]: { with: him, on: date, mark, ...(fling ? { fling: true } : {}) } } })
}

// A quoted kiss alone cannot establish a pregnancy. Keep indirect accounts of the night.
const beyondKissing = /\b(?:sex|intercourse|made love|slept together|hooked up|spent the night|went further|one thing led to another|fade\w* to black|lights? (?:out|went out)|went to bed together|between the sheets|(?:finish\w*|came|deep) inside|thrust\w*|penetrat\w*|undress\w*|afterglow|next morning)\b/i

/** What two of the cast did in a scene, at the odds the reader has. */
function sceneNights({ before, ledger, closingCast }: Pick<SlotSettled, 'before' | 'ledger' | 'closingCast'>, inventory: ReturnType<typeof supplies>) {
  const { date, time } = before
  const used = new Set<string>()
  if (!ledger || !gameFacts().playthroughId) return
  const by = (key: string) => closingCast.find(npc => charKeyOf(npc.firstName, npc.lastName) === key)
  // Whose turn comes first is the save's to say, not the order they were told in.
  const turn = ({ man, woman }: { man: string; woman: string }) => roll('turn', { mark: `${date}:${time}:${man}` }, woman)
  for (const { man, woman, condom, finish, supplier, proof, line } of othersIn(ledger).sort((a, b) => turn(a) - turn(b))) {
    const [him, her] = [by(man), by(woman)]
    if (!him || !her) continue
    if (/\bkiss\w*\b/i.test(line) && !beyondKissing.test(line)) {
      const together = ledger.acts?.some(act => act.kind === 'sex' && act.chars.includes(man) && act.chars.includes(woman))
      const more = [...before.sceneLog, ...before.pendingLines].some(({ status, speaker, text }) => {
        if (status || !beyondKissing.test(text) || (speaker && speaker !== man && speaker !== woman)) return false
        const names = text.toLowerCase()
        const both = [him, her].every(npc => names.includes(npc.firstName.toLowerCase()))
        return both || (!/\b(?:you|your|reader)\b/i.test(text) &&
          !closingCast.some(npc => npc !== him && npc !== her && names.includes(npc.firstName.toLowerCase())))
      })
      if (!together && !more) continue
    }
    if (condom === 'worn') {
      const owner = supplier === man ? him : supplier === woman ? her : undefined
      if (!owner || typeof proof !== 'string' || !confirmedUse(proof) || used.has(proof.trim())) continue
      const lines = [...before.sceneLog, ...before.pendingLines].filter(l => !l.status)
      if (!lines.some(l => (!l.speaker || l.speaker === supplier) && l.text.trim() === proof.trim())) continue
      const other = owner === him ? her : him
      if (proof.toLowerCase().replaceAll('’', "'").includes(other.firstName.toLowerCase() + "'s")) continue
      used.add(proof.trim())
      inventory.take(owner.charId, atHome(owner, lines, proof), /\bpremium\b/i.test(proof) ? 'premium' : /\bclassic\b/i.test(proof) ? 'classic' : undefined)
      continue
    }
    if ((condom === 'unclear' && finish === 'unclear') || npcCovered(her, date)) continue
    if (condom === 'unclear' && [him, her].some(one => currentPreference(one) === 'condoms')) continue
    const { percent } = cycleAt(date, characterInfo(her.charId)?.moodCycleOffset ?? 0)
    maybe(her.charId, him.charId, date, time, percent * oneNight(percent) * (finish === 'outside' ? pulledOut : 1), true, `:${him.charId}`)
  }
}

/** Whether somebody is close enough to the reader to come to them with it. */
function closeTo(charId: string, date: number): boolean {
  const npc = character(charId)
  const info = characterInfo(charId)
  return !!npc && !!info && !info.flags.blocked && (info.flags.isLover || ['friendly', 'trusted', 'devoted'].includes(dispositionOf(affectionFor(info, date, npc))))
}
/** Which of the two would come to the reader. Where it may be the reader's, that is hers to say. */
const teller = (her: string, own: Couple, date: number): string | undefined => own.doubt ? characterInfo(her)?.flags.blocked ? undefined : her : [her, own.with].find(one => closeTo(one, date))

/** What the two settle on by themselves. */
function settledAlone(her: string, own: Couple, date: number): What {
  const at = roll('decide', own, her)
  return at < 0.4 ? 'hide' : at < 0.75 || date - own.on > 63 ? 'register' : 'end'
}

/** Word gets out, with the reader named or without. */
function name(her: string, date: number, both: boolean) {
  const { out, doubt } = relationships.read().couples[her]
  put(her, { out: out ?? date, news: both ? 'doubted' : 'out', ...(both && doubt ? { doubt: { ...doubt, named: true } } : {}) })
  if (both) heLearns(her, date)
}

/** Whether she tells the Dean that it could be the reader, the sooner the less she thinks of them. */
function namesReader(her: string, own: Couple, date: number): boolean {
  const info = characterInfo(her)
  const feels = info && dispositionOf(affectionFor(info, date, character(her)!))
  const chance = info?.flags.isLover || feels === 'devoted' || feels === 'trusted' ? 0.25 : feels === 'annoyed' || feels === 'hostile' ? 0.85 : 0.5
  return roll('names', own, her) < chance
}

/** One of the two the Dean sends away over a hearing the reader was at, with a few days to pack. */
export function sentAway(her: string, _him: string, date: number) {
  const season = clock()?.season ?? 'spring'
  const last = date + 3
  const done = leaveCampus(id, her, { how, now, here: { from: date, to: last, room: true, why: `${nameOf(her)} has until ${longDate(last, season)} to pack and leave, goes to no more classes, and lives in her dorm room until then.` } })
  if (!done.ok) return console.warn('[private-affairs] leaving campus failed:', done.error.message)
  put(her, { verdict: 'her', hearing: date })
}

const how = 'was expelled from Venus University after a hearing'
const now = 'living back home and looking for work'
/** Has those the Dean has decided against leave, and says who did. */
function expel(who: readonly string[]): string[] {
  return who.filter(charId => {
    const done = leaveCampus(id, charId, { how, now })
    if (!done.ok) console.warn('[private-affairs] leaving campus failed:', done.error.message)
    return done.ok
  })
}

/** What a day brings to the two. */
function evening(her: string, date: number, season: Season) {
  const own = () => relationships.read().couples[her]
  const start = own()
  const known = !!start.told || start.out !== undefined
  if (start.over) {
    if (date - start.over.on <= oldNews) return
    const state = relationships.read()
    const { [her]: _over, ...couples } = state.couples
    return relationships.set({ ...state, couples })
  }
  if (date - start.on >= term) return put(her, { over: { how: 'born', on: date }, say: undefined, ...(known ? { news: 'born' as const } : {}) })
  const found = foundOn(her, start)
  if (date < found) return
  if (start.doubt) {
    if (testsAlone(start, date)) put(her, { doubt: { ...start.doubt, agreed: true, solo: true, test: date } })
    // Once the Dean has written of it there is nothing left for her to tell.
    const written = relationships.read().cases[her]?.letters.some(({ kind, on }) => (kind === 'result' || kind === 'found') && on <= date)
    if (resultIn(start, date) && written || resultOver(start, date)) {
      settleFather(her, date, season, true)
      if (!has(relationships.read().couples, her)) return
    }
  }
  // Somebody they mean to ask is given the time to answer.
  if (!start.what) {
    if (date >= found + (teller(her, start, date) ? span(6, 9, roll('wait', start, her)) : span(2, 5, roll('wait', start, her)))) settle(her, settledAlone(her, start, date), date)
    return
  }
  const roster = rosterIds()
  if (start.what === 'end') {
    if (date >= start.since! + 3) put(her, { over: { how: 'ended', on: date }, ...(start.told ? { say: true as const } : {}) })
    return
  }
  const gossip = roll('out', start, her) < 0.8 ? start.since! + span(3, 12, roll('when', start, her)) : start.on + 90
  // Her closest friend may have heard both names from her, and he keeps nothing to himself once he knows.
  if (own().out === undefined && date >= gossip) name(her, date, !!own().doubt && roll('friend', start, her) < herFriend)
  if (own().doubt && !own().doubt!.named && date >= (own().doubt!.loud ?? Infinity)) name(her, date, true)
  if (own().trial !== undefined) {
    if (date < own().trial!) return
    const gone = roll('trial', start, her) < 0.5 && roster.includes(start.with) ? expel([start.with]) : []
    return put(her, { trial: undefined, hearing: date, verdict: gone.length ? 'him' : 'warned', news: gone.length ? 'him' : 'cleared' })
  }
  if (own().what !== 'hide' || own().out === undefined || own().verdict) return
  // With the reader named as well, the office writes to them and hears them.
  if (own().doubt?.named) return
  if (own().hearing === undefined) {
    const hearing = hearingDay(officeDay(officeDay(date + 2, season) + 7, season) + 3, season)
    if (hearing <= lastDay) put(her, { hearing, ...(start.told ? { say: true as const } : {}) })
    return
  }
  const hearing = own().hearing!
  if (date === hearing - 4 && roll('late', start, her) < 0.2) return put(her, { what: 'register', hearing: undefined, news: 'registered', say: undefined })
  if (date < hearing) return
  // Asked for the father, she may name the reader, which leaves everything open until there is a test.
  if (own().doubt && namesReader(her, start, date) && hearingDay(officeDay(sampleBy(date, season) + 7, season) + 1, season) <= lastDay) {
    put(her, { what: 'register', since: date, hearing: undefined, say: undefined, news: 'held', doubt: { ...own().doubt, named: true, agreed: true, dean: true } })
    const state = relationships.read()
    relationships.set({ ...state, cases: { ...state.cases, [her]: { until: date, letters: [{ kind: 'test', on: officeDay(date + 1, season), reader: true }], test: { on: date, by: sampleBy(date, season), other: own().with, asked: true } } } })
    return
  }
  const at = roll('verdict', start, her)
  const against = at < 0.4 ? [] : at < 0.65 ? [start.with] : at < 0.85 ? [her, start.with] : [her]
  // Whoever has gone already, or answers for the reader's child as well, is not sent away here.
  const gone = expel(against.filter(one => roster.includes(one) && relationships.read().pregnancies[reader]?.by !== one))
  const verdict = gone.length === 2 ? 'both' : gone[0] === her ? 'her' : gone.length ? 'him' : 'warned'
  put(her, { what: 'register', verdict, news: verdict, say: undefined })
}

function settle(her: string, what: What, date: number, aloud = false) {
  put(her, { what, since: date, say: relationships.read().couples[her].told && !aloud ? true : undefined })
}

// Give the reader a week to arrange a test first. The offer survives a busy morning.
export function independentTests(date: number, occupied: readonly string[]) {
  const busy = new Set(occupied)
  const roster = rosterIds()
  for (const [her, own] of Object.entries(relationships.read().couples)) {
    const state = relationships.read()
    const { doubt, with: him } = own
    if (!doubt?.he || doubt.agreed || doubt.test !== undefined || doubt.dean || doubt.named ||
        own.over || own.what === 'end' || own.verdict || own.hearing !== undefined || state.cases[her] ||
        date - own.on < testable || !roster.includes(her) || !roster.includes(him)) continue
    if (!Number.isSafeInteger(doubt.offer)) {
      put(her, { doubt: { ...doubt, offer: date + 7 + Math.floor(roll('offer', own, her) * 7) } })
      continue
    }
    if (date < doubt.offer! || [her, him].some(key => busy.has(key) || charCommitment(key, date, 0)) ||
        Object.values(state.couples).some(c => c.with === him && c.doubt?.independent && c.doubt.test === date)) continue
    busy.add(him)
    busy.add(her)
    relationships.set({ ...state, dnaOnFile: { ...state.dnaOnFile, [him]: true },
      couples: { ...state.couples, [her]: { ...own, doubt: { ...doubt, independent: true, test: date } } } })
  }
}

/** After every slot: what a night in came to, and each evening what has become of it. */
export function settleCouples({ before, ledger, closingCast }: Pick<SlotSettled, 'before' | 'ledger' | 'closingCast'>) {
  if (ledger) {
    for (const [her, { news }] of Object.entries(relationships.read().couples)) if (news) put(her, { news: undefined })
    if (relationships.read().fathers.length) relationships.set({ ...relationships.read(), fathers: [] })
    // With more than one there, nothing else reads what was said of it.
    if (closingCast.length > 1) {
      const npc = speakerOf(closingCast, before.date)
      if (npc) applyCouple(npc.charId, { couple: coupleSaid(npc, ledger, before.date), dna: doubtSaid(npc, ledger, before.date).dna, of: coupleOf(npc.charId, before.date) }, before.date)
      // Whoever was asked after learns of it, and nobody else of his own.
      const asked = askedOf(closingCast, before.date)
      const at = asked && sharedBy(asked.charId, before.date)
      if (at && !at.own.over && saysHeKnows(ledger) && closingCast.some(({ charId }) => charId === at.own.with)) heLearns(at.her, before.date)
    }
  }
  settleTest(before.date)
  settleKnown(before.date, before.calendar.season)
  if (before.time === 0 && Object.values(relationships.read().couples).some(c => c.doubt?.he)) {
    const overlay = before.npcOverlay
    const occupied = [...before.cast, ...closingCast.map(c => c.charId),
      ...before.events.filter(e => e.date === before.date && e.time === 0).flatMap(e => e.charIds)]
    if (overlay?.date === before.date && overlay.time === 0) occupied.push(...overlay.wentOut, ...overlay.groups.flatMap(g => g.members))
    independentTests(before.date, occupied)
  }
  if (before.time === 1) for (const her of Object.keys(relationships.read().couples)) {
    // Whoever graduated or left for another reason takes it along.
    if (!rosterIds().includes(her) && !relationships.read().couples[her].verdict) {
      const state = relationships.read()
      const { [her]: _gone, ...couples } = state.couples
      relationships.set({ ...state, couples })
    } else evening(her, before.date, before.calendar.season)
  }
  const nightSlot = before.date + '/' + before.time
  if (relationships.read().nightSlot !== nightSlot) {
    const inventory = supplies(relationships.read(), before.date)
    for (const who of rosterIds()) inventory.get(who)
    sceneNights({ before, ledger, closingCast }, inventory)
    nightIn({ before }, inventory)
    relationships.set({ ...relationships.read(), stock: inventory.stock, nightSlot })
  }
  raiseDoubts(before.date, foundOn)
}

const headlines: Record<NonNullable<Couple['news']>, (her: string, him: string) => readonly [string, 'positive' | 'negative' | undefined]> = {
  out: (her, him) => [`Campus can’t stop talking about ${her} and ${him}. She’s pregnant...`, undefined],
  registered: (her, him) => [`${her} and ${him} registered the pregnancy just in time. There won’t be a hearing.`, 'positive'],
  warned: (her, him) => [`${her} and ${him} had their hearing with the Dean. They both get to stay.`, 'positive'],
  him: (her, him) => [`${her} and ${him} had their hearing with the Dean. ${him} was expelled.`, 'negative'],
  her: (her, him) => [`${her} and ${him} had their hearing with the Dean. ${her} was expelled.`, 'negative'],
  both: (her, him) => [`${her} and ${him} had their hearing with the Dean. They were both expelled.`, 'negative'],
  born: (her, him) => [`${her} and ${him} had their baby.`, 'positive'],
  doubted: (her, him) => [`Campus can’t stop talking about ${her}. She’s pregnant, and nobody knows if it’s yours or ${him}’s...`, 'negative'],
  held: (her, him) => [`${her} and ${him} had their hearing with the Dean. Nothing has been decided yet...`, 'negative'],
  cleared: (_her, him) => [`${him} had to answer to the Dean. He gets to stay.`, undefined],
  mine: her => [`${her}’s DNA test came back. You’re the father.`, undefined],
  his: (her, him) => [`${her}’s DNA test came back. ${him} is the father.`, undefined]
}
const shown = (charId: string) => characterInfo(charId)?.nameKnown ? nameOf(charId) : '???'

/** The closing report's lines on them: what campus says, and what one of the two has just let the reader know. */
export function coupleReport({ before, ledger, closingCast }: Pick<SlotReport, 'before' | 'ledger' | 'closingCast'>): { text: string; polarity?: 'positive' | 'negative' }[] {
  if (!ledger) return []
  const { couples } = relationships.read()
  const lines = Object.entries(couples).flatMap(([her, own]) => {
    if (!own.news || (!characterInfo(her)?.nameKnown && !characterInfo(own.with)?.nameKnown)) return []
    const [all, polarity] = headlines[own.news](shown(her), shown(own.with))
    // He may have gone over another before this one was heard.
    const text = own.news === 'out' && own.fling ? boyfriend(her, own) ? headlines.out(shown(her), shown(boyfriend(her, own)!))[0] : `Campus can’t stop talking about ${shown(her)}. She’s pregnant, and nobody knows who the father is...` : own.news === 'warned' && !rosterIds().includes(own.with) ? `${shown(her)} had her hearing with the Dean. She gets to stay.` : own.news === 'registered' && unsaid(own) ? `${shown(her)} registered the pregnancy just in time. There won’t be a hearing.` : all
    return [{ text, ...(polarity ? { polarity } : {}) }]
  })
  for (const [her, him] of relationships.read().fathers) lines.push({ text: headlines.mine(shown(her), shown(him))[0] })
  const npc = speakerOf(closingCast, before.date)
  const said = npc && coupleSaid(npc, ledger, before.date)
  const at = npc && sharedBy(npc.charId, before.date)
  if (stage.read().dna) lines.push({ text: `You and ${nameOf(stage.read().dna!)} gave your samples. The result takes about a week.` })
  if (at && npc && doubtSaid(npc, ledger, before.date).dna) lines.push({ text: `You and ${nameOf(at.her)} agreed on a DNA test at Student Health.` })
  if (!said || !at || !npc) return lines
  const { her, own } = at
  if (own.doubt && resultIn(own, before.date)) return [...lines, { text: headlines[own.doubt.mine ? 'mine' : 'his'](nameOf(her), nameOf(own.with))[0] }]
  if (own.doubt && !own.told && npc.charId === her) lines.push({ text: `${nameOf(her)} told you she’s pregnant, and that it’s yours or ${nameOf(own.with)}’s.`, polarity: 'negative' })
  else if (!own.told && own.out === undefined) lines.push({ text: her === npc.charId ? `${nameOf(her)} told you she’s pregnant, and that ${nameOf(own.with)} is the father.` : `${nameOf(own.with)} told you that ${nameOf(her)} is pregnant with his baby.` })
  else if (unsaid(own)) lines.push({ text: her === npc.charId ? `${nameOf(her)} told you that ${nameOf(own.with)} is the father.` : `${nameOf(own.with)} told you that ${nameOf(her)}’s baby is his.` })
  if (said !== 'told') lines.push({ text: `${nameOf(her)} and ${nameOf(own.with)} decided to ${said === 'register' ? 'register the pregnancy with Student Health' : said === 'hide' ? 'keep the pregnancy hidden' : 'end the pregnancy'}.` })
  return lines
}

/** Whoever of the two a scene is asked about: the one alone with the reader, or her with him beside her. */
function speakerOf(cast: readonly Character[], date: number): Character | undefined {
  if (cast.length < 2) return cast[0]
  const at = cast.length === 2 ? allShared(cast[0].charId, date).find(({ her, own }) => cast.every(({ charId }) => charId === her || charId === own.with)) : undefined
  // A private result cannot be announced by the group report or filed as told.
  if (at?.own.doubt && resultIn(at.own, date)) return undefined
  return at && cast.find(({ charId }) => charId === at.her)
}
export function theirSpeaker(view: SceneView | null, date: number): Character | undefined {
  if (!view || view.created || view.replay || !view.cast?.length) return undefined
  const cast = view.cast.flatMap(charId => character(charId) ?? [])
  return askedOf(cast, date)
}
/** Failing her, whoever is there that he could learn it in front of. */
const askedOf = (cast: readonly Character[], date: number) => speakerOf(cast, date) ?? cast.find(({ charId }) => sharedBy(charId, date)?.own.with === charId)
/** Which pregnancy a reply of theirs is about. */
export function coupleOf(charId: string, date: number): Of | undefined {
  const at = sharedBy(charId, date)
  return at && { her: at.her, mark: at.own.mark }
}

/** The other of the two, as somebody would speak of them now. */
function otherOf(charId: string, her: string, own: Couple): string {
  const p = PRONOUNS[genderOf(character(charId)!)]
  const other = charId === her ? own.with : her
  const still = npcPairOf(npcRelationships(), her, own.with)?.dating !== undefined
  if (apartNow(her, own)) return nameOf(other)
  return `${p.their} ${still ? '' : 'ex-'}${charId === her ? 'boyfriend' : 'girlfriend'} ${nameOf(other)}`
}
const fact = (charId: string, her: string, own: Couple) => apartNow(her, own) ? charId === her ? `${nameOf(her)} is pregnant${own.doubt ? '' : ` by ${nameOf(own.with)}, whom she slept with and is not dating`}`
  : `${nameOf(her)}, whom ${nameOf(charId)} slept with and is not dating, is pregnant${own.doubt ? '' : ' with his baby'}` : own.doubt ? `${charId === her ? `${nameOf(her)}, whose boyfriend is ${nameOf(own.with)},` : `${nameOf(charId)}'s girlfriend ${nameOf(her)}`} is pregnant` : charId === her ? `${nameOf(her)} is pregnant by ${otherOf(her, her, own)}` : `${nameOf(charId)} got ${otherOf(charId, her, own)} pregnant`

/** When whoever is called to a hearing read of it, so that nobody has known for longer. */
function cameOn({ letters }: Case): string {
  const now = clock()
  const on = letters.findLast(({ kind }) => kind === 'notice')?.on
  return !now || on === undefined ? '' : `The letters that say so came ${on === now.date ? 'only this morning' : `on ${longDate(on, now.season)}`}, and nobody knew of a hearing before that.`
}

/** How things stand between the two and the university. */
function standing(her: string, own: Couple, season: Season): string {
  const { with: him, what, out, verdict } = own
  // Where the reader is called in as well, the office goes by its letters.
  const called = own.doubt?.named ? relationships.read().cases[her] : undefined
  const hearing = called ? called.letters.some(({ kind, on }) => kind === 'notice' && on <= (clock()?.date ?? 0)) && !called.test ? called.hearing : undefined : own.hearing
  if (verdict) return `Final decision, overriding earlier messages and summaries. ${verdict !== 'warned' && !(verdict === 'her' && relationships.read().cases[her]) && !rosterIds().includes(verdict === 'her' ? her : him) ? 'Anyone expelled has already left VU. ' : ''}At a hearing over it the Dean ${verdict === 'warned' ? `let ${rosterIds().includes(him) ? 'both of them' : nameOf(her)} stay` : `expelled ${verdict === 'both' ? 'both of them' : `${nameOf(verdict === 'him' ? him : her)}, but not ${nameOf(verdict === 'him' ? her : him)}`}`}.`
  if (!called && hearing === clock()?.date && hearing !== undefined) return 'The hearing is today. The verdict comes after evening activities. Do not invent an outcome or a later deadline.'
  if (!what) return 'The two have not decided what to do.'
  if (what === 'end') return 'They have decided to end the pregnancy.'
  if (what === 'register') return 'They have registered it with Student Health, as the university requires, and have nothing to fear from the Dean.'
  return `They have not registered it with Student Health, as the university requires, and mean to keep it from the Dean${out === undefined ? '' : ', but it is all over campus'}.${hearing === undefined ? '' : ` There is a hearing over it on ${longDate(hearing, season)}, ${called ? 'to which the reader is called as well, and which could end in expulsion' : 'and either could be expelled'}.${called ? ` ${cameOn(called)} The Dean hears ${nameOf(him)} on another day, not at this one.` : ''}`}`
}

/** What a scene or a text with somebody is told of it: the two themselves, and whoever has reason to speak of them. */
export function coupleLines(npc: Character, date: number, text: string, where: 'scene' | 'group' | 'dm', cast: readonly string[] = []): string[] {
  const state = relationships.read()
  const season = clock()?.season ?? 'spring'
  const name = npc.firstName
  const theirs = allShared(npc.charId, date, state).flatMap(({ her, own }) => {
    // Even the two possible fathers together are not a private conversation.
    // Neither participant's context may supply the result or invite disclosure.
    if (where === 'group' && own.doubt && resultIn(own, date) && !own.over) {
      if ((!own.told && own.out === undefined) || (npc.charId !== her && cast.includes(her))) return []
      return [`${nameOf(her)} is pregnant. Keep paternity and test results private here.`]
    }
    // With nobody but the two there, it is told once and as if to one of them.
    if (cast.length === 2 && cast.includes(her) && cast.includes(own.with)) { if (npc.charId !== her) return []; where = 'scene' }
    const known = !!own.told || own.out !== undefined
    if (where === 'group' && !known) return []
    if (own.over) return !known ? [] : [own.over.how === 'born' ? `${nameOf(her)} has had her baby, and ${nameOf(own.with)} is the father.` : `${nameOf(her)} was pregnant${own.doubt && npc.charId === her ? `, by the reader or by ${nameOf(own.with)},` : ` by ${nameOf(own.with)}`} and ended it a few days ago.${own.out === undefined ? ` Besides the two, only the reader knows${where === 'group' ? `, and ${name} does not mention it here` : ''}.` : ''}`]
    return [`${fact(npc.charId, her, own)}, in week ${Math.floor((date - own.on) / 7) + 1}. ${own.doubt ? doubtLines(npc.charId, her, own, date, season) : 'The reader has nothing to do with it.'} ${standing(her, own, season)} ${known && unsaid(own) && !own.over && where !== 'group' ? `The reader has heard on campus that ${nameOf(her)} is pregnant, but not by whom, unless ${where === 'dm' ? 'RECENT MESSAGES already show' : 'SCENE SO FAR already shows'} otherwise. Whether ${name} says so is up to ${name}.`
      : known ? unsaid(own) ? `The reader and everybody else here know that ${nameOf(her)} is pregnant, but not by whom, and ${name} does not say it in front of them.` : `The reader knows ${nameOf(her)} is pregnant${own.doubt && own.told ? ' and that the reader may be the father' : ''}${own.out === undefined && where === 'group' ? `, but nobody else here does, and ${name} does not mention it` : ''}.`
      : `The reader does not know, unless ${where === 'dm' ? 'RECENT MESSAGES already show' : 'SCENE SO FAR already shows'} otherwise. Whether ${name} says so is up to ${name}.`}${!own.what && where !== 'group' ? ` What the reader has to say about it may sway ${name}.` : ''}`]
  })
  // Anybody else has it from campus, and only while it is news or somebody asks.
  const exclusions = where === 'group' ? [] : state.results.filter(r => r.informed && r.mine && r.him === npc.charId &&
    state.pregnancies[r.her]?.mark === r.mark).map(r => `${name} knows the DNA result for ${nameOf(r.her)}. The reader is the father. ${name} is ruled out.`)
  return [...theirs, ...exclusions, ...Object.entries(state.couples).flatMap(([her, own]) => {
    const him = boyfriend(her, own)
    if (him === npc.charId && own.out !== undefined && !own.over) return [`${name} has heard that ${PRONOUNS[genderOf(npc)].their} girlfriend ${nameOf(her)} is pregnant, and campus takes ${name} for the father.${state.near[her]?.with === him ? '' : ` ${name} knows that it cannot be so.`}`]
    if (own.out === undefined || npc.charId === her || npc.charId === own.with || date - (own.over?.on ?? (own.verdict ? own.hearing : undefined) ?? own.out) > fresh || !new RegExp(`\\b(?:${nameOf(her)}|${nameOf(own.with)})\\b`, 'i').test(text)) return []
    return [`${name} knows what all of campus does: ${own.doubt?.named ? `${nameOf(her)} is pregnant, and nobody can say whether by ${nameOf(own.with)}${own.fling ? '' : ', her boyfriend,'} or by the reader` : unsaid(own) ? `${nameOf(her)} is pregnant, and has not said by whom${him ? `, so campus takes her boyfriend ${nameOf(him)} for the father` : ''}` : `${nameOf(own.with)} got ${nameOf(her)} pregnant`}.${own.verdict ? ` ${standing(her, own, season)}` : ''}`]
  })]
}

/** The same for a chat, which goes by what the reader has just written. */
export function tellCouple(request: StructuredRequest, npc: Character, date: number, text: string): StructuredRequest {
  const lines = coupleLines(npc, date, text, 'dm')
  return lines.length ? { ...request, user: [request.user, ...lines].join('\n') } : request
}

const field = 'privateAffairsCouple'
const testField = 'privateAffairsDnaTest'
const heField = 'privateAffairsHeKnows'
const testTopic = /\b(?:dna|paternity|tests?|swabs?|father|dad|whose|yours|mine)\b/i
/** Asks whether one of the two let the reader know, or settled it in front of them, and what has been said of the father. */
export function askCouple(request: StructuredRequest, npc: Character | undefined, date: number, dm: boolean, visible = ''): StructuredRequest {
  const at = npc && sharedBy(npc.charId, date)
  const { properties, required } = request.schema.schema
  if (!at || at.own.over || !properties || typeof properties !== 'object' || field in properties || !Array.isArray(required)) return request
  const { firstName: name } = npc
  const { her, own } = at
  const where = dm ? `${name}'s new reply` : 'SCENE SO FAR'
  const several = allShared(npc.charId, date).length > 1
  const asks: Record<string, object> = {}
  const rules: string[] = []
  const due = !!own.doubt && resultIn(own, date) && npc.charId === her
  // Where he is only one of several, nothing but what he learned is asked.
  const alone = dm || !scene()?.cast || scene()!.cast!.length < 2 || npc.charId === her
  if (alone && (due || !own.what || (!own.told && (own.out === undefined || own.fling || (own.doubt && npc.charId === her))))) {
    const what = due ? 'the result of the DNA test' : `${several ? `${nameOf(her)}'s` : 'the'} pregnancy${own.doubt && npc.charId === her ? ', and that the reader may be the father' : ''}`
    asks[field] = { type: 'string', enum: ['none', 'told', ...(own.what || due ? [] : ['register', 'hide', 'end'])] }
    rules.push(`For ${field}, go by ${where}: ${own.what || due ? '' : `"register", "hide" or "end" where ${name} says in plain words that this is what they will do about ${several ? `${nameOf(her)}'s` : 'the'} pregnancy, a maybe not counting, `}"told" where ${name} has ${own.what || due ? '' : 'only '}let the reader know of ${what}, and otherwise "none".`)
  }
  if (own.doubt && npc.charId === her && !own.doubt.agreed && own.doubt.test === undefined && testTopic.test(visible)) {
    asks[testField] = { type: 'boolean' }
    rules.push(`For ${testField}, return true only if, in ${dm ? `RECENT MESSAGES and ${where}` : where}, the reader and ${name} have both agreed to a DNA test. Otherwise return false.`)
  }
  const he = own.doubt && !own.doubt.he && (npc.charId === own.with || (!dm && scene()?.cast?.includes(own.with)))
  if (he) {
    asks[heField] = { type: 'boolean' }
    rules.push(`For ${heField}, return true only if, in ${dm ? `RECENT MESSAGES and ${where}` : where}, ${nameOf(own.with)} has learned that the reader may be the father of ${nameOf(her)}'s baby. Otherwise return false.`)
  }
  if (!rules.length) return request
  return { ...request, user: [request.user, ...rules].join('\n'),
    schema: { ...request.schema, schema: { ...request.schema.schema, properties: { ...properties, ...asks }, required: [...required, ...Object.keys(asks)] } } }
}

export function coupleSaid(npc: Character, response: object, date: number): Effects['couple'] {
  const value = (response as Record<string, unknown>)[field]
  const at = sharedBy(npc.charId, date)
  if (!at || at.own.over) return undefined
  return value === 'told' ? 'told' : (value === 'register' || value === 'hide' || value === 'end') && !at.own.what ? value : undefined
}
const saysHeKnows = (response: object) => (response as Record<string, unknown>)[heField] === true
export function doubtSaid(npc: Character, response: object, date: number): Pick<Effects, 'dna' | 'he'> {
  const at = sharedBy(npc.charId, date)
  if (!at?.own.doubt || at.own.over) return {}
  const said = response as Record<string, unknown>
  return { ...(said[testField] === true && npc.charId === at.her ? { dna: true } : {}), ...(saysHeKnows(response) && npc.charId === at.own.with ? { he: true } : {}) }
}
export function applyCouple(charId: string, { couple: said, dna, he, of }: Pick<Effects, 'couple' | 'dna' | 'he' | 'of'>, date: number) {
  if (!said && !dna && !he) return
  // A reply from before it was kept whose it is counts where there is no doubt of it.
  const all = allShared(charId, date).filter(({ own }) => !own.over)
  const at = of ? all.find(({ her, own }) => her === of.her && own.mark === of.mark) : all.length === 1 ? all[0] : undefined
  if (!at) return
  const { her, own } = at
  const disclosure = own.told ? {} : { disclosedOn: date }
  if (said) put(her, { told: true, ...disclosure })
  if (said && said !== 'told' && !own.what) settle(her, said, date, true)
  if (dna && own.doubt && own.doubt.test === undefined && !own.doubt.agreed) put(her, { told: true, ...disclosure, doubt: { ...own.doubt, agreed: true } })
  if (he) heLearns(her, date)
  if (said === 'told' && charId === her && own.doubt && resultIn(own, date)) put(her, { doubt: { ...own.doubt, said: true } })
}

/** Whether there is something the reader has yet to be told of by whoever would tell them. */
const owed = (her: string, own: Couple, date: number): boolean => date > foundOn(her, own)
  && !!(own.say || (own.doubt && !own.over && (!own.told || resultIn(own, date))) || (!own.told && own.out === undefined && !own.over))

/** Whichever of the two has something to tell the reader, and what. */
export function coupleText(date: number, time: number, canText: (charId: string) => boolean): { charId: string; about: string } | undefined {
  const state = relationships.read()
  const season = clock()?.season ?? 'spring'
  for (const [her, own] of Object.entries(state.couples)) {
    const charId = teller(her, own, date)
    if (!charId || !owed(her, own, date)) continue
    if ((has(state.texted, charId) && slotOf(date, time) - state.texted[charId] < quietSlots) || !canText(charId)) continue
    if (own.over) return { charId, about: charId === her ? `letting the reader know that the pregnancy is over: she and ${nameOf(own.with)} have ended it` : `letting the reader know that the pregnancy is over: he and ${nameOf(her)} have ended it` }
    if (own.doubt) {
      const he = nameOf(own.with)
      const both = `she is pregnant, and that the father is either the reader or ${own.fling ? he : `her boyfriend ${he}`}, as she was with both around then`
      if (resultIn(own, date)) return { charId, about: `${own.doubt.independent ? he + ' and she tested without the reader. She is ' : ''}telling the reader ${own.told ? '' : `that ${both}, and `}what the DNA test says: ${own.doubt.mine ? `the reader is the father, and not ${he}` : `${he} is the father, and not the reader`}` }
      if (!own.told) return { charId, about: `telling the reader that ${both}. ${own.doubt.he ? `${he} knows` : `${he} takes it for his`}, and she does not know what to do` }
      return { charId, about: `letting the reader know where things stand with the pregnancy. ${standing(her, own, season).slice(0, -1)}` }
    }
    const news = charId === her ? `she is pregnant and that ${otherOf(her, her, own)} is the father${own.fling ? ', though the two are no couple' : ''}` : `${otherOf(charId, her, own)} is pregnant and that he is the father${own.fling ? ', though the two are no couple' : ''}`
    return { charId, about: own.told ? `letting the reader know where things stand with the pregnancy the reader was told of. ${standing(her, own, season).slice(0, -1)}`
      : `telling the reader, as a friend, that ${news}. The reader has nothing to do with it. ${own.what ? standing(her, own, season).slice(0, -1) : 'The two do not know what to do, and the reader is asked what they think'}` }
  }
  return undefined
}
/** One of the two has said so in a text. */
export function toldByText(charId: string, date: number) {
  // The one the text was asked for, which comes first in the save as it did there.
  const due = Object.entries(relationships.read().couples).find(([her, own]) => teller(her, own, date) === charId && owed(her, own, date))
  const at = due ? { her: due[0], own: due[1] } : sharedBy(charId, date)
  if (!at) return
  put(at.her, { told: true, ...(at.own.told ? {} : { disclosedOn: date }), say: undefined })
  if (at.own.doubt && !at.own.over && resultIn(at.own, date)) settleFather(at.her, date, clock()?.season ?? 'spring')
}

/** What somebody posting knows of their own. What becomes of it is theirs to say. */
export function couplePosterNote({ charId, firstName }: Character, date: number): string[] {
  return allShared(charId, date).filter(({ own }) => own.over?.how !== 'ended').map(({ her, own }) => `  ${own.over ? `${nameOf(her)} has just had her baby, and ${nameOf(own.with)} is the father` : own.doubt && (charId === her || own.doubt.he) ? `${fact(charId, her, own)}, by ${nameOf(own.with)} or by the reader` : `${fact(charId, her, own)}${own.doubt ? ', and he takes it for his' : ''}`}${own.over || own.verdict || !own.what ? '' : own.what === 'register' ? ', and it is registered with the university' : own.what === 'hide' ? ', and the two have kept it from the university' : ', and the two mean to end it'}. Whether any of that goes into this post is up to ${firstName}.`)
}

/** Takes a post of either that gives it away for the news it is. */
export function couplePosted(charId: string, texts: readonly string[], date: number) {
  const all = allShared(charId, date)
  const at = all.find(({ her, own }) => own.with === charId && texts.some(text => new RegExp(`\\b${nameOf(her)}\\b`, 'i').test(text))) ?? all.find(({ own }) => !own.over && own.out === undefined) ?? all[0]
  // Hers may name the reader too.
  const reads = gameFacts().readerName
  if (at && !at.own.over && at.own.doubt && !at.own.doubt.named && charId === at.her && reads && texts.some(text => new RegExp(`@reader\\b|\\b${reads.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i').test(text))) return name(at.her, date, true)
  if (at && !at.own.over && at.own.out === undefined) put(at.her, { out: date, news: 'out' })
}

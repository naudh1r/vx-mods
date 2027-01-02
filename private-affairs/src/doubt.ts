import { addMemory, character, characterInfo, charCommitment, clock, formatNumericGameDate, freeForInvitation, gameFacts, rosterIds, startStagedScene, type RelaxRow } from '@vx/modkit/renderer'
import { readerGenderOf, type Season } from '@vx/modkit/shared'
import { doctor } from './checkups'
import { clinic, clinicExam } from './clinic'
import { reader } from './conception'
import { cycleLength, indexOf } from './cycle'
import { expecting } from './expecting'
import { heldOn } from './hearing'
import { hearingDay, lastDay, longDate, officeDay } from './letters'
import { id } from './mod'
import { pace, turnsIn } from './pace'
import { relationships, type Couple, type State } from './preferences'
import { stage } from './stage'

/**
 * A pregnancy whose father could be the reader or somebody else: whoever she is dating, or a man who shared a
 * night with the two of them and knows as much as the reader does. The save knows which from the
 * start, and nobody else until a DNA test says so. Until then it is kept with those of other couples;
 * one that turns out to be the reader's then goes on as any other of theirs.
 */

/** Days along from which a test can tell, those the result takes, and when she has it done by herself. */
export const testable = 49
const wait = 7
const byHerself = 245
/** What it costs the reader where the Dean has not asked for it. */
export const testCosts = (state = relationships.read()) => state.dnaOnFile[reader] ? 100 : 200

const has = (record: object, key: string) => Object.hasOwn(record, key)
const nameOf = (charId: string) => character(charId)?.firstName ?? 'somebody'

/** Whether `day` falls in the cycle a pregnancy that began `on` did. */
function sameCycle(her: string, on: number, day: number | undefined): boolean {
  const start = on - indexOf(on, characterInfo(her)?.moodCycleOffset ?? 0)
  return day !== undefined && day >= start && day < start + cycleLength
}

/** After a slot: where both could be the father, and she has yet to find out that she is pregnant at all. */
export function raiseDoubts(date: number, foundOn: (her: string, own: Couple) => number) {
  if (readerGenderOf(gameFacts().readerPronouns) === 'female') return
  for (const [her, near] of Object.entries(relationships.read().near)) {
    const state = relationships.read()
    const own = state.pregnancies[her]
    if (has(state.couples, her)) {
      const theirs = state.couples[her]
      if (!theirs.doubt && !theirs.over && date < foundOn(her, theirs) && sameCycle(her, theirs.on, near.mine)) relationships.set({ ...state, couples: { ...state.couples, [her]: { ...theirs, doubt: theirs.fling ? { he: true } : {} } } })
    } else if (own?.by === reader && near.with && !has(state.told, her) && !has(state.decisions, her) && !has(state.away, her)
      && expecting(her, date, state)?.stage === 'unaware' && sameCycle(her, own.since, near.his)) {
      const { [her]: _own, ...pregnancies } = state.pregnancies
      const { [her]: _asked, ...checkups } = state.checkups
      relationships.set({ ...state, pregnancies, checkups, couples: { ...state.couples, [her]: { with: near.with, on: own.since, mark: own.mark ?? String(own.since), ...(near.fling ? { fling: true } : {}), doubt: { mine: true, ...(near.fling ? { he: true } : {}) } } } })
    }
  }
}

/** The day the result of a test is in. */
const resultOn = ({ doubt }: Couple) => doubt?.test === undefined ? undefined : doubt.test + wait
export const resultIn = (own: Couple, date: number): boolean => date >= (resultOn(own) ?? Infinity)
/** Whether she has kept it from the reader for so long that it comes out anyway. */
export const resultOver = (own: Couple, date: number): boolean => date >= (resultOn(own) ?? Infinity) + 2
/** Whether it is late enough that she goes for a test on her own. */
export const testsAlone = (own: Couple, date: number): boolean => own.doubt?.test === undefined && date - own.on >= byHerself

/** The result is known: one of the reader's becomes theirs in every way, any other stays what it is. */
export function settleFather(her: string, date: number, season: Season, reported = false) {
  const current = relationships.read()
  const { [her]: own, ...couples } = current.couples
  if (!own?.doubt) return
  const state = { ...current }
  if (own.doubt.test !== undefined && resultIn(own, date) && (own.told || own.doubt.said || (reported && own.out !== undefined && (!own.fling || own.doubt.named)))) {
    state.results = [...state.results, { her, him: own.with, mark: own.mark, mine: !!own.doubt.mine, informed: !!own.doubt.he,
      term: state.term, tested: formatNumericGameDate(own.doubt.test, season), date: formatNumericGameDate(date, season) }]
  }
  const disclosed = Number.isInteger(own.disclosedOn) ? own.disclosedOn! : undefined
  const { doubt, ...rest } = own
  const trial = doubt.dean && !doubt.mine ? hearingDay(date + 3, season) : Infinity
  const known = reported && (!!own.told || own.out !== undefined)
  // The office closes a case it has written to the reader about in writing, whoever had the test done.
  const open = state.cases[her]
  const clears = !doubt.mine || (!!open?.test && (!!open.test.unsure || !!open.test.asked))
  const cases = open && !open.closed && !open.test?.found && clears && open.letters.some(({ reader: sent }) => sent)
    ? { ...state.cases, [her]: { ...open, test: { ...(open.test ?? { on: date, by: date, other: own.with }), found: doubt.mine ? 'reader' as const : 'other' as const },
      letters: [...open.letters, { kind: 'found' as const, on: officeDay(date + 1, season), reader: true as const }] } } : state.cases
  if (!doubt.mine) return relationships.set({ ...state, cases, couples: { ...couples, [her]: { ...rest, say: undefined, ...(trial <= lastDay ? { trial } : {}), ...(known ? { news: 'his' as const } : {}) } } })
  const { [her]: _ended, ...endings } = state.endings
  relationships.set({ ...state, cases, couples, endings, ...(known ? { fathers: [...state.fathers, [her, own.with] as [string, string]] } : {}),
    pregnancies: { ...state.pregnancies, [her]: { since: own.on, paused: 0, by: reader, day: indexOf(own.on, characterInfo(her)?.moodCycleOffset ?? 0), mark: own.mark } },
    ...(own.told ? { told: { ...state.told, [her]: disclosed === undefined ? 'Date unknown' : formatNumericGameDate(disclosed, season) }, toldAt: { ...state.toldAt, [her]: date - own.on } } : {}),
    ...(own.what ? { decisions: { ...state.decisions, [her]: { what: own.what, along: own.since! - own.on, known: !!own.told } } } : {}),
    ...(own.out === undefined ? {} : { rumors: { ...state.rumors, [her]: { who: {}, out: own.out, aired: true as const } } }) })
  if (doubt.he && !own.fling) addMemory(id, own.with, { date, type: 'hated', desc: `the baby his girlfriend ${nameOf(her)} is having turned out to be the reader's` })
}

/** Before a break, over which nobody would hear of it, every one is settled. */
export function settleDoubts(date: number, season: Season) {
  for (const her of Object.keys(relationships.read().couples)) settleFather(her, date, season, true)
}

/** Files that he has learned of it. */
export function heLearns(her: string, date: number) {
  const state = relationships.read()
  const own = state.couples[her]
  if (!own?.doubt || own.doubt.he) return
  relationships.set({ ...state, couples: { ...state.couples, [her]: { ...own, doubt: { ...own.doubt, he: true, sore: true, loud: date + 2 } } } })
}
/** What the half-day's replies let be known for good, now that none of them can be written again. */
export function settleKnown(date: number, season: Season) {
  for (const her of Object.keys(relationships.read().couples)) {
    const state = relationships.read()
    const own = state.couples[her]
    if (own.doubt?.sore) {
      const { sore: _sore, ...doubt } = own.doubt
      relationships.set({ ...state, couples: { ...state.couples, [her]: { ...own, doubt } } })
      addMemory(id, own.with, { date, type: 'hated', desc: `found out that the reader could be the father of the baby his girlfriend ${nameOf(her)} is having` })
    }
    if (own.doubt?.said) settleFather(her, date, season)
  }
}

/** Whether the hearing over it comes before any morning a test could still be done on. */
function lateFor(her: string, date: number): boolean {
  const own = relationships.read().cases[her]
  const from = (clock()?.time ?? 0) === 0 ? date : date + 1
  return !!own && !own.test && own.hearing !== undefined && own.hearing >= date && from >= own.hearing
}

/** What everybody in on it knows of the father, as told to one of the two. */
export function doubtLines(charId: string, her: string, own: Couple, date: number, season: Season): string {
  const { with: him, doubt, told } = own
  const [she, he] = [nameOf(her), nameOf(him)]
  if (!doubt) return ''
  if (charId === him && !doubt.he) return `${he} has no doubt that it is his.${told ? ` ${she} has told the reader that it may be the reader's instead, which ${he} does not suspect.` : ''}`
  if (stage.read().dna === her && charId === her && doubt.test === undefined) return `Either the reader or ${he} could be the father. This visit is to find out. No result today.`
  const filed = relationships.read().dnaOnFile[reader]
  const known = resultIn(own, date) && charId === her
  if (charId === him && resultIn(own, date)) return `The lab sends the result to ${she}. Until she shares it, ${he} cannot say who the father is.`
  // What a letter has told the reader before she did.
  const written = !!doubt.named && !!relationships.read().cases[her]?.letters.some(({ reader: sent, read }) => sent && read)
  return [
    known ? `The result of the DNA test is in: ${doubt.mine ? `the reader is the father, and not ${he}` : `${he} is the father, and not the reader`}. She has it, and the reader does not yet, unless already told in this very exchange. She tells the reader when there is a moment for it, in her own way.`
      : `The father is either the reader or ${he}, as she was with both around then. Nobody knows which, so nothing decides it or hints at it.`,
    doubt.he ? `${he} knows that it may be the reader's.` : `${he} takes it for his, and ${she} has not told him otherwise.`,
    ...(told || known || charId === him ? [] : [written ? `She has never told the reader that it may be theirs. The reader has it from a letter of the Dean's, and may well ask her why.` : 'She has not told the reader that it may be theirs.']),
    ...(known ? [] : [doubt.test !== undefined ? `${doubt.solo ? she + ' arranged this alone. ' : doubt.independent ? she + ' and ' + he + ' went without the reader. ' + (relationships.read().dnaOnFile[him] ? he + ' now has DNA on file. ' : '') : ''}The samples for a DNA test have been taken, and the result is due around ${longDate(resultOn(own)!, season)}.`
      : Number.isSafeInteger(doubt.offer) && !doubt.agreed && !doubt.dean && !doubt.named && own.hearing === undefined && !relationships.read().cases[her]
        ? `${he} has offered a test with ${she} at his expense. ${relationships.read().dnaOnFile[him] ? 'His DNA is on file. No repeat swab.' : 'He would give a cheek swab.'} No test yet. They wait until at least ${longDate(doubt.offer!, season)}. An agreement with the reader takes priority.`
      : charId === him ? 'No test has happened for this pregnancy. Do not invent samples or results.'
      : doubt.dean ? 'Student Health is handling the Dean’s test at no charge. Do not arrange another.'
      : `${doubt.agreed ? `They have agreed on a DNA test at Student Health, ${date - own.on < testable ? 'which can be done from week 8 on' : 'on a morning that suits both'}.`
        : 'A DNA test at Student Health can tell from week 8 on, and takes both of them agreeing to it.'} They must attend together. No samples submitted for this test yet. ${filed ? 'Reuse the reader’s DNA on file without another swab.' : 'The reader gives a cheek swab there.'} The reader pays $${testCosts()}. Where the Dean asks for it, it is free.${lateFor(her, date) ? ' No morning is left for one before the hearing, but either of them can ask the Dean for it there.' : ''}`])
  ].join(' ')
}

/** The way to the test, on a morning she is free. */
export function testRow({ date, time }: { date: number; time: number }): RelaxRow[] {
  // Nobody is offered a way to miss their own hearing.
  if (time !== 0 || heldOn(date, true).length) return []
  const due = (on: number) => Object.entries(relationships.read().couples).find(([her, { doubt, told, over, on: since }]) =>
    doubt?.agreed && told && !over && doubt.test === undefined && !relationships.read().cases[her]?.test && on - since >= testable && rosterIds().includes(her) && !charCommitment(her, on, 0) && freeForInvitation(her))?.[0]
  const her = due(date)
  if (her === undefined) return []
  return [{
    label: `Go for the DNA test with ${nameOf(her)} ($${testCosts()})`, due: 'DNA TEST', opens: true,
    onPick: () => {
      startStagedScene(id, [her], `I go to Student Health with ${nameOf(her)} for the DNA test.`, () => { stage.set({ item: null, dna: her }) },
        () => { const now = clock(); return now?.time === 0 && due(now.date) === her })
        .catch(error => console.warn('[private-affairs] going to the DNA test failed:', error))
    }
  }]
}

/** What the scene of that morning is told. */
export function testLines(cast: readonly string[]): string[] {
  const her = stage.read().dna
  if (!her || !cast.includes(her)) return []
  const name = nameOf(her)
  return [`This scene is at Student Health this morning, where the reader and ${name} attend the DNA test. ${relationships.read().dnaOnFile[reader] ? 'The reader already has DNA on file. No new swab.' : 'The reader gives a cheek swab.'} ${pace(`the reader and ${name} meet on the way or at the door and go in together`)} The waiting room is on the ${clinic.name} background.${turnsIn()
    ? ` Blood is taken in the exam room, on ${clinicExam.name}, by ${doctor} from ${name}'s arm. The doctor has no character key, so narration tells what she does and quotes what she says. On the way out the reader pays $${testCosts()} for it at the front desk, in a line of narration and no more. The result takes about a week and goes to ${name}. Nobody can say or guess today what it will be.` : ''}`]
}

/** Files the samples once that scene is over. */
export function settleTest(date: number): void {
  const her = stage.read().dna
  const state = relationships.read()
  const own = her === undefined ? undefined : state.couples[her]
  if (her !== undefined && own?.doubt?.agreed && !own.over && own.doubt.test === undefined) relationships.set({ ...state, dnaOnFile: { ...state.dnaOnFile, [reader]: true }, couples: { ...state.couples, [her]: { ...own, doubt: { ...own.doubt, test: date } } } })
}

/** Remembers that somebody and the reader, or another man, had a real chance of a child. The first other man of a cycle is the one in doubt. */
export function noteNear(state: State, her: string, date: number, him?: string, fling = false): State {
  const { fling: was, ...near } = state.near[her] ?? {}
  const kept = him && near.with !== undefined && near.with !== him && sameCycle(her, date, near.his)
  return { ...state, near: { ...state.near, [her]: { ...near, ...(him && !kept ? { his: date, with: him, ...(fling ? { fling: true } : {}) } : { ...(him ? {} : { mine: date }), ...(was ? { fling: true } : {}) }) } } }
}

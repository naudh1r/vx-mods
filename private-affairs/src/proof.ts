import { addMemory, character, clock, gameFacts, type SceneStats } from '@vx/modkit/renderer'
import { readerGenderOf, type Season } from '@vx/modkit/shared'
import { reader } from './conception'
import { hearingDay, lastDay, longDate, officeDay } from './letters'
import { id } from './mod'
import { inDoubt } from './named'
import { relationships, type Case, type Letter, type State } from './preferences'

/** The DNA test a hearing puts its decision off for, once the reader has denied being the father: the sample, the wait and what it calls. */

export const proofPanel = 'private-affairs-proof'

/** How many mornings there are for a sample, and how many days the result takes. */
const mornings = 3
const wait = 7

/** The last morning on which a test agreed to on `date` takes a sample. */
export function sampleBy(date: number, season: Season): number {
  let day = date
  for (let i = 0; i < mornings; i++) day = hearingDay(day + 1, season)
  return day
}

const resultOn = (given: number, season: Season) => officeDay(given + wait, season)

/** Whether a hearing on `date` can still wait for a test: over one pregnancy, the reader's doing, and in time for the end of classes. */
export function mayTest(carriers: readonly string[], date: number, state: State = relationships.read()): boolean {
  const now = clock()
  if (!now || carriers.length !== 1 || carriers[0] === reader || state.cases[carriers[0]]?.test || readerGenderOf(gameFacts().readerPronouns) === 'female') return false
  return hearingDay(resultOn(sampleBy(date, now.season), now.season) + 1, now.season) <= lastDay
}

/** A case whose hearing has been put off for the test, with the letter that says so. */
export function putOff(own: Case, date: number, season: Season, backed: boolean, doubt: { other?: string; unsure?: true; asked?: true; given?: number } = {}): Case {
  return { ...own, test: { on: date, by: sampleBy(date, season), ...(backed ? { backed: true as const } : {}), ...doubt }, letters: [...own.letters, { kind: 'test', on: officeDay(date + 1, season), reader: true }] }
}

/** Each evening: calls the second hearing once there is a sample, or nobody has given one in time. */
export function stepTest(own: Case, date: number, season: Season, taken: readonly number[], mine = true): Case {
  const { test, letters } = own
  // It clears the reader, or bears out what they never denied, and nobody has to come back over it.
  if (test?.given !== undefined && test.hearing === undefined && !test.found && (!mine || test.unsure || test.asked)) {
    return { ...own, test: { ...test, found: mine ? 'reader' : 'other' }, letters: [...letters, { kind: 'found', on: Math.max(resultOn(test.given, season), officeDay(date + 1, season)), reader: true }] }
  }
  if (!test || test.found || test.hearing !== undefined || (test.given === undefined && !test.refused && date < test.by)) return own
  const on = test.given === undefined ? officeDay(date + 1, season) : Math.max(resultOn(test.given, season), officeDay(date + 1, season))
  let hearing = hearingDay(on + 1, season)
  while (taken.includes(hearing)) hearing = hearingDay(hearing + 1, season)
  return { ...own, test: { ...test, hearing, ...(test.given === undefined ? { refused: true as const } : {}) }, letters: [...letters, { kind: 'result', on, reader: true }] }
}

/** The case a sample can be given for on the morning of `date`. */
export function sampleDue(date: number, state: State = relationships.read()): string | undefined {
  const now = clock()
  return now ? Object.keys(state.cases).find(carrier => {
    const { test, closed } = state.cases[carrier]
    return test && !closed && test.given === undefined && !test.refused && date > test.on && date <= test.by && hearingDay(date, now.season) === date
  }) : undefined
}

function change(carrier: string, more: Partial<NonNullable<Case['test']>>) {
  const state = relationships.read()
  const own = state.cases[carrier]
  if (own?.test) relationships.set({ ...state, cases: { ...state.cases, [carrier]: { ...own, test: { ...own.test, ...more } } } })
}

export const giveSample = (carrier: string, date: number) => {
  const state = relationships.read()
  const pending = state.cases[carrier]
  if (!pending?.test || pending.closed || pending.test.given !== undefined || pending.test.refused) return
  const own = inDoubt(carrier, state)
  relationships.set({ ...state, dnaOnFile: { ...state.dnaOnFile, [reader]: true },
    cases: { ...state.cases, [carrier]: { ...pending, test: { ...pending.test, given: date } } },
    couples: own && own.doubt.test === undefined ? { ...state.couples, [carrier]: { ...own, doubt: { ...own.doubt, agreed: true, test: date } } } : state.couples })
}
export const refuseSample = (carrier: string) => { change(carrier, { refused: true }) }

/** Whether the reader can still write back to the Dean and own up: until what the test came to is in the post. */
export function mayOwnUp({ test, closed, letters }: Case, date: number): boolean {
  // Nobody can own up to what they do not know.
  return !!test && !test.other && !closed && !letters.some(({ kind, on }) => kind === 'result' && on <= date)
}

/** Owns up to the Dean by letter, which calls everything else off. He answers the next day his office is open. */
export function ownUp(carrier: string, date: number) {
  const state = relationships.read()
  const own = state.cases[carrier]
  if (!own?.test || !mayOwnUp(own, date)) return
  const now = clock()
  if (!now) return
  const { hearing: _hearing, ...test } = own.test
  relationships.set({ ...state, honest: true, cases: { ...state.cases, [carrier]: { ...own, closed: true, test: { ...test, told: true }, letters: [...own.letters.filter(({ on }) => on <= date), { kind: 'thanks', on: officeDay(date + 1, now.season), reader: true }] } } })
  addMemory(id, carrier, { date, type: 'liked', desc: `the reader wrote to the Dean and owned up to being the father after all${test.backed ? ', asking him not to hold it against her that she had backed the denial' : ''}` })
}

/** Pays the Heart that writing to him took, with whatever the slot it was sent in comes to. */
export const letterHeart = (resolved: SceneStats): SceneStats => !relationships.read().honest ? resolved
  : { deltas: { ...resolved.deltas, heart: resolved.deltas.heart + 1 }, lines: [...resolved.lines, { text: 'It took courage to write to the Dean. Heart went up by 1.', polarity: 'positive' }] }

/** The slot is over, and that has been paid. */
export function settleHonest() {
  const { honest, ...state } = relationships.read()
  if (honest) relationships.set(state)
}

/** What the landing says of it. */
export function testStatus({ test, closed, letters }: Case, date: number, season: Season): ['DNA test by' | 'Result' | 'Hearing', number] | undefined {
  if (!test || closed) return undefined
  const result = letters.find(({ kind }) => kind === 'result')
  if (test.hearing !== undefined && result && result.on <= date) return test.hearing >= date ? ['Hearing', test.hearing] : undefined
  if (letters.some(({ kind, on }) => kind === 'found' && on <= date)) return undefined
  if (test.given !== undefined) return ['Result', result?.on ?? letters.find(({ kind }) => kind === 'found')?.on ?? resultOn(test.given, season)]
  return test.refused || date <= test.on ? undefined : ['DNA test by', test.by]
}

/** How the Dean writes of her, who sat before him at the hearing. */
const formal = (carrier: string) => `Ms. ${character(carrier)?.lastName ?? 'Doe'}`

/** What the reader writes back to own up, a paragraph each. */
export function reply(carrier: string, { test }: Case): string[] {
  const her = formal(carrier)
  return [
    `At the hearing I told you that I am not the father of ${her}’s child. That was a lie. I am the father, and I knew it when I said it.`,
    test?.backed ? `${her} only backed me up for my sake. Please don’t hold it against her.` : `I said it right in front of ${her}, and she deserved better than that. So did you.`,
    'There is no need for the test anymore. Whatever this means for me, I would rather you heard it from me than from Student Health.'
  ]
}

/** What the letters over a test say, a paragraph each. By then her name has been said in his office, so they use it. */
export function testParagraphs(carrier: string, { kind }: Letter, { test }: Case, season: Season): string[] {
  if (!test) return []
  const her = formal(carrier)
  if (kind === 'thanks') {
    return [
      `Thank you for writing to me. I would have preferred to hear it at the hearing, but I am glad to have heard it from you.`,
      'The test has been called off, and there will be no second hearing. What you said in my office stays on your record.',
      `I hope that you will tell ${her} the same.`
    ]
  }
  if (kind === 'found') {
    return [
      `Student Health has sent me the result of the DNA test. ${test.found === 'reader' ? `It shows that you are the father of ${her}’s child.` : `It shows that you are not the father of ${her}’s child.`}`,
      test.found === 'reader' ? test.asked ? 'The pregnancy is registered, and this office needs nothing more from you.' : 'You told me honestly that you could not be sure. The pregnancy is registered, and this office needs nothing more from you.'
        : 'As far as you are concerned, the matter is closed. Nothing of it goes on your record.',
      test.found === 'reader' ? `I hope that you will be there for ${her}.` : 'Thank you for your cooperation.'
    ]
  }
  if (kind === 'test' && test.given !== undefined && test.given <= test.on) {
    return [
      `At the hearing you told me that you ${test.unsure ? 'cannot be sure whether you are' : 'are not'} the father of ${her}’s child. The pregnancy itself is registered and needs nothing more.`,
      `Student Health has confirmed that samples were submitted for a DNA test on ${longDate(test.given, season)}. I will wait for that result, and you do not have to give another sample.`,
      'I will write to you as soon as I have it.'
    ]
  }
  if (kind === 'test' && test.asked) {
    return [
      `At a hearing in this office, ${her} named you as a possible father of her child. The pregnancy itself is registered.`,
      `Please provide or authorize a DNA sample at Student Health on any weekday morning until ${longDate(test.by, season)}. The university pays for it. ${her} has given hers. The result takes about a week and will be sent to me.`,
      'If you do not give one, you will be asked to explain yourself in person.'
    ]
  }
  if (kind === 'test') {
    return [
      `At the hearing you told me that you ${test.unsure ? 'cannot be sure whether you are' : 'are not'} the father of ${her}’s child, and you both agreed to a DNA test. The pregnancy itself is registered and needs nothing more.`,
      `Please provide or authorize your sample at Student Health on any weekday morning until ${longDate(test.by, season)}. ${her}’s is taken care of. The result takes about a week and will be sent to me.`,
      ...(test.other ? [] : ['If there is anything you would like to tell me before then, you can write back. I would rather hear it from you.'])
    ]
  }
  return [
    test.given !== undefined ? `Student Health has sent me the result of the DNA test you both agreed to. It shows that you are the father of ${her}’s child. In my office, you told me that you were not.`
      : test.asked ? `You were asked for a sample for a DNA test, as ${her} has named you as a possible father of her child, and did not give one. I can only draw my own conclusions.`
      : `You agreed to a DNA test and did not give your sample. In my office, you told me that you ${test.unsure ? 'cannot be sure whether you are' : 'are not'} the father of ${her}’s child. I can only draw my own conclusions.`,
    `You are required to attend a ${test.asked ? '' : 'second '}hearing on ${longDate(test.hearing!, season)} at 10:00 a.m. in my office. You may explain yourself there, and you may bring one person to speak for you.`,
    'If you do not attend, a decision will be made without you. That decision may include expulsion.'
  ]
}

/** What somebody who has read the letters over a test would say of it. */
export function testGist({ test, letters }: Case, date: number, season: Season): string | undefined {
  if (!test) return undefined
  const came = letters.some(({ kind, on }) => kind === 'result' && on <= date)
  if (letters.some(({ kind, on }) => kind === 'found' && on <= date)) return `the DNA test shows that the reader is ${test.found === 'reader' ? '' : 'not '}the father; the pregnancy is registered, and the Dean needs nothing more from the reader`
  if (test.asked) return `at a hearing on ${longDate(test.on, season)}, which the reader was not at, she named the reader as a possible father, and the Dean has asked the reader for a DNA test; ${came ? `the reader never gave a sample, and there is a hearing over it in the Dean's office on ${longDate(test.hearing!, season)} at 10 in the morning, which may end in the reader's expulsion` : test.given === undefined ? `the reader has until ${longDate(test.by, season)} to give a sample` : 'the result is not in yet'}`
  return `at the hearing on ${longDate(test.on, season)} the reader told the Dean that they ${test.unsure ? 'cannot be sure whether they are' : 'are not'} the father${test.backed ? ', and she backed them in it' : ''}, and both agreed to a DNA test at Student Health; the pregnancy is registered and her own place is safe. ${!came
    ? `${test.given !== undefined && test.given <= test.on ? 'Samples had already been submitted' : 'She has given her sample'}, and ${test.given === undefined ? test.refused ? 'the reader will not give one' : `the reader has until ${longDate(test.by, season)} to give one` : 'the result is not in yet'}`
    : test.hearing! < date ? 'The second hearing has been held'
      : `${test.given === undefined ? 'The reader never gave a sample' : 'The result shows that the reader is the father'}, and there is a second hearing in the Dean's office on ${longDate(test.hearing!, season)} at 10 in the morning, which may end in the reader's expulsion`}`
}

/** The day a case has the reader in the Dean's office, the second hearing taking over from the first. */
export const calledFor = (own: Case): number | undefined => own.test ? own.test.hearing : own.hearing
/** Whether a letter is the one that calls the reader in as things stand. */
export const calls = ({ kind }: Letter, own: Case): boolean => own.test ? kind === 'result' : kind === 'notice'

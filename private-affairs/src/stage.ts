import { isAccessory, type Accessory } from './accessories'
import { sceneField } from '@vx/modkit/renderer'
import { id } from './mod'

/** What the mod keeps with the scene being played. */

/** Who has seen which letter in this scene, and the line of it that showed them. */
export type Shown = { who: string; which: string; at: number }

export const questions = ['knew', 'why', 'hush'] as const
export type Question = typeof questions[number]
export const marks = ['honest', 'dodged', 'lie'] as const
export type Mark = typeof marks[number]
export const hersWays = ['open', 'evasive'] as const
export type Hers = typeof hersWays[number]
export const blames = ['self', 'her'] as const
export type Blame = typeof blames[number]
/** Where the reader's word that they are not the father, or cannot be sure, stands, with the test the Dean offers for it, and how she took it. */
export const denials = ['owned', 'unsure', 'denied', 'agreed', 'refused', 'hers'] as const
export type Denial = typeof denials[number]
export const sides = ['backs', 'against', 'silent'] as const
export type Side = typeof sides[number]
export const moods = ['stern', 'angry', 'soft'] as const
export type Mood = typeof moods[number]
/**
 * What one reply of a hearing left behind: the line it starts at, how the Dean looks through it and
 * what it made of the reader's answers. `turn` is a reply to something the reader said, `read` one
 * that did say what it made of them, `last` one in which he asked for their last word. `hers` is how
 * whoever was called in with the reader has answered him, and `blame` whom the reader put it on, `denial` what came of their saying that they are not the father.
 */
export type Note = { at: number; mood: Mood; turn?: true; read?: true; last?: true; hers?: Hers; blame?: Blame; denial?: Denial; side?: Side; answers: { question: Question; mark: Mark }[] }
/** A hearing being played: over whose pregnancies, whom the reader has brought to speak for them, and what has been said. */
export type Hearing = { carriers: string[]; with?: string; notes: Note[] }

/** What a family wants to know of the reader, and how they take the answers. */
export const tableQuestions = ['plan', 'care', 'her'] as const
export type TableQuestion = typeof tableQuestions[number]
export const manners = ['good', 'weak', 'dodged'] as const
export type Manner = typeof manners[number]
/** A dinner with somebody's family being played, and what each reply made of the reader. */
export type Dinner = { who: string; notes: { at: number; answers: { question: TableQuestion; manner: Manner }[]; rude?: true }[] }

export const choices = ['with', 'heart', 'over'] as const
export type Choice = typeof choices[number]
/** Somebody expelled being seen off, and what the reader has decided to do about it. */
export type Goodbye = { who: string; choice: Choice }

/** `sick` is that the reader went to see the doctor themselves, `checkup` whose check-up the reader went to in it, `dna` with whom they went for a DNA test, and `birth` whom they went to the hospital for. `condom` is that the reader has offered one, and the line of the scene that did; saves from before the line hold only the first. */
export type Stage = { offers?: { at: number; item: Accessory }[]; item: string | null; condom?: true | number; shown?: Shown[]; sick?: true; checkup?: string; dna?: string; birth?: string; hearing?: Hearing; goodbye?: Goodbye; dinner?: Dinner }

const one = <T extends string>(list: readonly T[], v: unknown): v is T => (list as readonly unknown[]).includes(v)

function note(v: unknown): v is Note {
  if (!v || typeof v !== 'object') return false
  const { at, mood, answers, hers, blame, denial, side } = v as Note
  return Number.isSafeInteger(at) && one(moods, mood) && (hers === undefined || one(hersWays, hers)) && (blame === undefined || one(blames, blame)) && (denial === undefined || one(denials, denial)) && (side === undefined || one(sides, side)) && Array.isArray(answers) && answers.every(a => one(questions, a?.question) && one(marks, a.mark))
}

function hearingOf(v: unknown): Hearing | undefined {
  if (!v || typeof v !== 'object') return undefined
  const { carriers, with: by, notes } = v as Hearing
  return Array.isArray(carriers) && carriers.length && carriers.every(c => typeof c === 'string') && Array.isArray(notes) && notes.every(note) && (by === undefined || typeof by === 'string')
    ? { carriers, ...(by ? { with: by } : {}), notes } : undefined
}

function dinnerOf(v: unknown): Dinner | undefined {
  if (!v || typeof v !== 'object') return undefined
  const { who, notes } = v as Dinner
  return typeof who === 'string' && Array.isArray(notes) && notes.every(one => Number.isSafeInteger(one?.at) && (one.rude === undefined || one.rude === true) && Array.isArray(one.answers)
    && one.answers.every(answer => tableQuestions.includes(answer?.question) && manners.includes(answer?.manner))) ? { who, notes } : undefined
}

export const stage = sceneField<Stage>(id, {
  empty: { item: null },
  // Saves from before the condom mark hold the item alone.
  normalize(value) {
    const { item, offers, condom, shown, sick, checkup, dna, birth, hearing, goodbye, dinner } = (value && typeof value === 'object' ? value : { item: value }) as Record<string, unknown>
    const held = hearingOf(hearing)
    const table = dinnerOf(dinner)
    const { who, choice } = (goodbye && typeof goodbye === 'object' ? goodbye : {}) as Partial<Goodbye>
    return {
      item: typeof item === 'string' ? item : null,
      ...(Array.isArray(offers) && offers.every(o => isAccessory(o?.item) && Number.isSafeInteger(o.at) && o.at >= 0) ? { offers } : {}),
      ...(condom === true || (typeof condom === 'number' && Number.isSafeInteger(condom)) ? { condom } : {}),
      ...(Array.isArray(shown) && shown.every(s => typeof s?.who === 'string' && typeof s.which === 'string' && Number.isSafeInteger(s.at)) ? { shown } : {}),
      ...(sick === true ? { sick } : {}),
      ...(typeof checkup === 'string' ? { checkup } : {}),
      ...(typeof dna === 'string' ? { dna } : {}),
      ...(typeof birth === 'string' ? { birth } : {}),
      ...(held ? { hearing: held } : {}),
      ...(table ? { dinner: table } : {}),
      ...(typeof who === 'string' && one(choices, choice) ? { goodbye: { who, choice } } : {})
    }
  }
})

/** The goodbye being played, if the scene is one. */
export const atGoodbye = () => stage.read().goodbye
/** The hearing being played, if the scene is one. */
export const atHearing = () => stage.read().hearing
/** The dinner being played, if the scene is one. */
export const atDinner = () => stage.read().dinner

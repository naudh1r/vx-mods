import { character, clock, scene, submitAction, type ModHooks, type RelaxRow, type SlotSettled } from '@vx/modkit/renderer'
import { READER_SPEAKER, type SceneLine } from '@vx/modkit/shared'
import { doctor } from './checkups'
import { clinicExam } from './clinic'
import { stillRecent } from './hearing'
import { relationships } from './preferences'
import { giveSample, sampleDue } from './proof'

/** The morning the reader gives a sample for the DNA test, a scene they have to themselves. */

const reuse = 'I go to Student Health to authorize use of my DNA on file for the test.'
const filed = () => relationships.read().dnaOnFile['@reader']
const action = 'I go to Student Health to give my sample for the DNA test.'

export function sampleRow({ date, time }: { date: number; time: number }): RelaxRow[] {
  if (time !== 0 || sampleDue(date) === undefined) return []
  return [{
    label: filed() ? 'Authorize your DNA on file at Student Health' : 'Give your sample at Student Health', due: 'DNA TEST', opens: true,
    // Not in public, so nobody is run into on the way.
    onPick: () => { void submitAction(filed() ? reuse : action, false, { mentioned: [], mentionedOnly: [], actionType: '', inPublic: false, sceneLocation: '' }) }
  }]
}

/** What that scene is told. */
export function sampleLines(query: string, date: number, time: number): string[] {
  const carrier = time === 0 && (query === action || query === reuse) ? sampleDue(date) : undefined
  if (carrier === undefined) return []
  const her = character(carrier)?.firstName ?? 'the student'
  const { test } = relationships.read().cases[carrier]
  const why = test?.asked ? `${her} has told the Dean at a hearing that the reader may be the father of her child, and he has asked the reader for a DNA test.`
    : `The reader told the Dean at a hearing that they ${test?.unsure ? 'cannot be sure whether they are' : 'are not'} the father of ${her}'s child, ${test?.other ? 'which nobody can know yet' : 'which they know to be a lie'}, and agreed to a DNA test.`
  if (filed()) return [`${why} At Student Health this morning the reader authorizes reuse of their DNA on file. No swab or payment. ${her} is absent. Results go to the Dean in a week. End after authorization.`]
  return [`${why} This morning ${doctor}, takes their sample in the exam room (background "${clinicExam.name}"), once they have come in and given their name at the front desk: a swab along the inside of the cheek. The result takes about a week and goes to the Dean. She does not know what it will show and does not guess at it, and ${her} is not there. The Dean has no name here, only his title. What she says stands in quotation marks. The scene is over once the sample is taken and the reader has left.`]
}

const opensOnIt = (lines: readonly SceneLine[]) => [action, reuse].includes(lines.find(({ speaker }) => speaker === READER_SPEAKER)?.text ?? '')

/** Whether the scene on screen is that one. */
function giving(): boolean {
  const now = clock()
  const view = scene()
  return !!now && now.time === 0 && !!view && !view.created && !view.replay && !view.cast.length && opensOnIt(view.lines) && sampleDue(now.date) !== undefined
}

/** Going through with it takes heart, whatever the ledger made of the hour. */
export const sampleStats: NonNullable<ModHooks['exercisedStats']> = (ledger, { solo }) => solo && giving() ? { brain: false, body: false, heart: true } : ledger

/** What the openings that still read of it are told, the first of them written while the morning is being settled. */
export function sampleBlock(date: number, time: number): string {
  const now = time === 1 && giving()
  if (!now && !Object.values(relationships.read().cases).some(({ test }) => stillRecent(test?.given, date, time))) return ''
  return 'DNA TEST\nThat the reader provided or authorized a sample for a DNA test at Student Health is confidential, and nobody saw them there. The narration may show how it left the reader. No post and no text may mention or hint at it.\n\n'
}

/** Files the sample once the scene that gave it is over. */
export function settleSample({ before, closingCast }: SlotSettled) {
  if (before.time !== 0 || closingCast.length || !opensOnIt(before.sceneLog)) return
  const carrier = sampleDue(before.date)
  if (carrier !== undefined) giveSample(carrier, before.date)
}

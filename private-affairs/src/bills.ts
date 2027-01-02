import { clock, scene } from '@vx/modkit/renderer'
import type { StructuredRequest } from '@vx/modkit/shared'
import { turns } from './birth'
import { slotOf } from './conception'
import { birthCosts, hospital } from './hospital'
import { relationships } from './preferences'
import { testCosts } from './doubt'
import { atDoctor, visitCosts } from './sick'
import { stage } from './stage'

/** What the scene being closed is owed for, which the game takes as money spent in it. */
function owed(cast: readonly string[]): { what: string; costs: number } | undefined {
  if (atDoctor()) return { what: 'seeing the doctor at Student Health', costs: visitCosts }
  if (stage.read().dna) return { what: 'the DNA test at Student Health', costs: testCosts() }
  const now = clock()
  const births = now ? turns(slotOf(now.date, now.time), cast, relationships.read()).filter(({ how }) => how === 'there' || how === 'late').length : 0
  return births ? { what: `the birth at ${hospital}`, costs: births * birthCosts } : undefined
}

/** Has the end of a scene count its bill into what the reader spent, shown being paid or not. */
export function askBills(request: StructuredRequest): StructuredRequest {
  const view = scene()
  const { properties } = request.schema.schema as { properties?: Record<string, unknown> }
  const { spent } = properties ?? {}
  if (!view || view.created || view.replay || !spent || typeof spent !== 'object') return request
  const bill = owed(view.cast)
  return bill ? { ...request, user: `${request.user}\nThe reader has paid $${bill.costs} for ${bill.what}, whether or not SCENE SO FAR shows it. Count it once in spent, with anything else the reader bought on top.`,
    schema: { ...request.schema, schema: { ...request.schema.schema, properties: { ...properties, spent: { ...spent, minimum: bill.costs } } } } } : request
}

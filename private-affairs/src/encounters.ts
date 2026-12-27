import { characterInfo, type SlotSettled } from '@vx/modkit/renderer'
import { charKeyOf, genderOf, readerGenderOf, type Character, type StructuredRequest } from '@vx/modkit/shared'
import { relationships, type Outcome } from './preferences'
import { remaining, npcPills } from './pills'
import { cycleAt, npcCycle } from './cycle'
import { id } from './mod'

export const field = 'privateAffairsEncounters'
const accessoryField = 'privateAffairsItems'
const brands = ['classic', 'premium'] as const
type Brand = typeof brands[number]

export function supply(counts: Readonly<Record<string, number>> = {}) {
  const stock = brands.map(b => b + ' ' + (3 * (counts['mod:' + id + ':' + b] ?? 0) + relationships.read()[b]))
  return 'Reader condoms at scene start: ' + stock.join(', ') +
    '. Respect available quantities. Only if actually used, make the supplier and type clear in narration. An offer is not consent or use. Do not assume anyone has supplies.'
}

export function classify(request: StructuredRequest, keys: readonly string[]) {
  const schema = request.schema.schema
  const { properties, required } = schema
  if (!keys.length || !properties || typeof properties !== 'object' || field in properties || !Array.isArray(required)) return request
  const fields = {
    partner: { type: 'string', enum: keys },
    kind: { type: 'string', enum: ['vaginal', 'other', 'nonpenetrative', 'unclear'] },
    condom: { type: 'string', enum: ['classic', 'premium', 'reader', 'partner', 'unknown_source', 'none', 'unclear'] },
    actLine: { type: 'string' }, condomLine: { type: 'string' }
  }
  const rows = { type: 'array', items: {
    type: 'object', properties: fields, required: Object.keys(fields), additionalProperties: false
  } }
  const extra = /\b(?:massage oil|lubricant|lube)\b/i.test(request.user.split("SCENE SO FAR\n'''\n")[1]?.split("\n'''")[0] ?? '') && !(accessoryField in properties)
  const items = { type: 'array', items: {
    type: 'object', additionalProperties: false, required: ['item', 'quote'],
    properties: { item: { type: 'string', enum: ['oil', 'lubricant'] }, quote: { type: 'string' } }
  } }
  const rule = `For ${field} return [] unless acts records sex with the reader. One row per partner and distinct completed encounter. Copy a complete narration or partner line verbatim (no speaker prefix) from SCENE SO FAR for actLine, and similarly for condomLine or empty if unknown. vaginal requires explicit vaginal penetration, other means other penetration. For confirmed condom use report supplier (classic/premium for reader's known type, reader for unspecified type, partner for partner's own, unknown_source if unclear). none requires explicit absence during the act. Otherwise unclear. Ignore plans, offers, refusals, memories and preferences.`
    + (extra ? ` For ${accessoryField}, return [] unless the reader's own massage oil or lubricant was actually applied. Report one per opened bottle, with a complete verbatim narration line confirming use and ownership. Ignore offers.` : '')
  return { ...request, user: request.user + '\n' + rule, schema: { ...request.schema, schema: {
    ...schema, properties: { ...properties, [field]: rows, ...(extra ? { [accessoryField]: items } : {}) },
    required: [...required, field, ...(extra ? [accessoryField] : [])]
  } } }
}

function spend(ctx: SlotSettled, source: string): Brand | undefined {
  const state = relationships.read()
  const order = state.premium && !state.classic ? [...brands].reverse() : brands
  for (const brand of order) {
    if (source !== 'reader' && source !== brand) continue
    if (state[brand]) {
      relationships.set({ ...state, [brand]: state[brand] - 1 })
      return brand
    }
    if (ctx.consumeItem?.(brand, { ...state, [brand]: 2 })) return brand
  }
  return undefined
}

function exposure({ before }: SlotSettled, npc: Character, kind: Outcome['kind'], condom: Outcome['condom']): number | null {
  const player = readerGenderOf(before.playerPronouns)
  const partner = genderOf(npc)
  if (condom !== 'none' && condom !== 'unclear') return 0
  if (kind === 'other' || kind === 'nonpenetrative' || player === partner) return 0
  if (kind !== 'vaginal' || condom === 'unclear') return null
  if (player === 'female' && partner === 'male') {
    const { offset } = relationships.read()
    return remaining(before.date) ? 0 : offset === undefined ? null : cycleAt(before.date, offset).percent
  }
  if (player === 'male' && partner === 'female') {
    return npcPills(npc) ? 0 : npcCycle(npc, characterInfo(npc.charId), before.date)?.percent ?? null
  }
  return null
}

const uncertain = /\?|\b(?:might|maybe|could|would|should|will|if|want|please|refused|declined|almost|pretend|remember|tomorrow|yesterday)\b/i
const negative = /\b(?:no|never|not|without|didn['’]t|don['’]t|won['’]t|wasn['’]t|isn['’]t)\b/i

function owned(ctx: SlotSettled, text: string) {
  const name = ctx.before.playerFirstName.toLowerCase()
  return /\b(?:your|reader['’]s)\b/i.test(text) || !!name && text.toLowerCase().replaceAll('’', "'").includes(name + "'s")
}

function protection(ctx: SlotSettled, source: unknown, line: string): Outcome['condom'] {
  if (!line || uncertain.test(line)) return 'unclear'
  if (source === 'none' && !/\b(?:never|not|didn['’]t|refuse|avoid|insist)\b/i.test(line) && /\b(?:without (?:a |any )?(?:condoms?|protection)|unprotected|condomless|no condoms?)\b/i.test(line)) return 'none'
  if (negative.test(line) || !/\b(?:condoms?|rubbers?)\b/i.test(line) ||
    !/\b(?:used|using|wore|wearing|put on|rolled|slipped|pulled on|with (?:a |the |my |your )?condom)\b/i.test(line)) return 'unclear'
  if (source === 'partner' || source === 'unknown_source') return source
  if (!owned(ctx, line)) return 'unknown_source'
  if (source !== 'reader' && source !== 'classic' && source !== 'premium') return 'unclear'
  if (source !== 'reader' && !line.toLowerCase().includes(source)) return 'unclear'
  return spend(ctx, source) ?? 'unclear'
}

// Only surviving scene lines count. Never write raw quotes to a save.
export function settle(ctx: SlotSettled, participants: Set<string>) {
  const { before, ledger, closingCast } = ctx
  const slot = before.date + '/' + before.time
  if (!ledger || before.replaying || before.createdScene || relationships.read().slot === slot) return
  const rows: unknown = field in ledger ? ledger[field] : []
  const lines = [...before.sceneLog, ...before.pendingLines]
  const items: unknown = accessoryField in ledger ? ledger[accessoryField] : []
  const spent = new Set<string>()
  for (const row of Array.isArray(items) ? items : []) {
    const text = row?.quote
    const item = row?.item
    if (typeof text !== 'string' || spent.has(item) || !lines.some(l => !l.speaker && l.text.trim() === text.trim())
      || uncertain.test(text) || negative.test(text) || !owned(ctx, text) || !/\b(?:used|applied|spread|rubbed|poured)\b/i.test(text)) continue
    if ((item === 'oil' && /\bmassage oil\b/i.test(text)) || (item === 'lubricant' && /\b(?:lubricant|lube)\b/i.test(text))) {
      if (ctx.consumeItem?.(item, relationships.read())) spent.add(item)
    }
  }
  const outcomes = { ...relationships.read().outcomes }
  const used = new Set<string>()
  for (const npc of closingCast) {
    const key = charKeyOf(npc.firstName, npc.lastName)
    if (!participants.has(key) || !characterInfo(npc.charId)?.flags.hadSex) continue
    const proof = (quote: unknown) => typeof quote === 'string' && quote.trim() &&
      lines.some(l => (l.speaker === '' || l.speaker === key) && l.text.trim() === quote.trim()) ? quote.trim() : ''
    let result: Outcome = { kind: 'unclear', condom: 'unclear', percent: null }
    for (const row of Array.isArray(rows) ? rows : []) {
      if (row?.partner !== key) continue
      const act = proof(row.actLine)
      if (!act || uncertain.test(act) || used.has(act) || (closingCast.length > 1 && !act.toLowerCase().includes(npc.firstName.toLowerCase()) && !lines.some(l => l.speaker === key && l.text.trim() === act))) continue
      const kind = row.kind === 'other' || row.kind === 'nonpenetrative' ? row.kind
        : row.kind === 'vaginal' && /\b(?:vagina|vaginal|vaginally)\b/i.test(act)
          && !/\b(?:no|not|never|didn['’]t|avoid|avoided|before|refuse)\b/i.test(act) ? 'vaginal' : 'unclear'
      const line = proof(row.condomLine)
      const condom = used.has(line) ? 'unclear' : protection(ctx, row.condom, line)
      used.add(act)
      if (line) used.add(line)
      result = { kind, condom, percent: exposure(ctx, npc, kind, condom) }
    }
    outcomes[npc.charId] = result
  }
  relationships.set({ ...relationships.read(), outcomes, slot })
}

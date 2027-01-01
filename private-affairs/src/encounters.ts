import { atHome, supplies } from './stock'
import { characterInfo, gameFacts, type SlotSettled } from '@vx/modkit/renderer'
import { charKeyOf, genderOf, readerGenderOf, seededRand, type Character, type ReaderPronouns, type StructuredRequest } from '@vx/modkit/shared'
import { acceptsWithout } from './habit'
import { expose, reader, slotOf } from './conception'
import { offeredCondom } from './Items'
import { relationships, type Outcome } from './preferences'
import { npcCovered, readerCovered } from './pills'
import { cycleAt, npcCycle } from './cycle'
import { id } from './mod'
import { othersIn, partnersIn } from './partners'

export const field = 'privateAffairsEncounters'
const accessoryField = 'privateAffairsItems'
const brands = ['classic', 'premium'] as const
type Brand = typeof brands[number]

export function supply(counts: Readonly<Record<string, number>> = {}) {
  const stock = brands.map(b => b + ' ' + (3 * (counts['mod:' + id + ':' + b] ?? 0) + relationships.read()[b]))
  return `Reader's condoms: ${stock.join(', ')}. If used, show supplier and type. Never assume supplies or consent.`
}

// About one scene in ten, settled by the save, so a retry of the scene repeats it.
const breakChance = 0.1

/** Told ahead to the few scenes a condom would fail in, so it happens on the page. */
export function breakLine(cast: readonly Character[], player: ReaderPronouns, date: number, time: number): string {
  const genders = new Set([readerGenderOf(player), ...cast.map(genderOf)])
  const run = gameFacts().playthroughId
  if (!run || !genders.has('male') || !genders.has('female')) return ''
  if (seededRand(`${id}:break:v1:${run}:${relationships.read().term}:${slotOf(date, time)}`)() >= breakChance) return ''
  return 'If a condom is worn for sex in this scene, it breaks partway through, once. Make it clear in narration that it broke and that both notice, then leave what they do about it to them. If no condom is worn, ignore this. Never hint at it beforehand.'
}

export function classify(request: StructuredRequest, keys: readonly string[]) {
  const schema = request.schema.schema
  const { properties, required } = schema
  if (!keys.length || !properties || typeof properties !== 'object' || field in properties || !Array.isArray(required)) return request
  const fields = {
    partner: { type: 'string', enum: keys },
    kind: { type: 'string', enum: ['vaginal', 'anal', 'oral', 'nonpenetrative', 'unclear'] },
    condom: { type: 'string', enum: ['classic', 'premium', 'reader', 'partner', 'unknown_source', 'none', 'unclear'] },
    broke: { type: 'boolean' }, actLine: { type: 'string' }, condomLine: { type: 'string' }, bareLine: { type: 'string' }, outLine: { type: 'string' }
  }
  const rows = { type: 'array', items: {
    type: 'object', properties: fields, required: Object.keys(fields), additionalProperties: false
  } }
  const extra = /\b(?:massage oil|lubricant|lube)\b/i.test(request.user.split("SCENE SO FAR\n'''\n")[1]?.split("\n'''")[0] ?? '') && !(accessoryField in properties)
  const items = { type: 'array', items: {
    type: 'object', additionalProperties: false, required: ['item', 'quote', 'owner'],
    properties: { owner: { type: 'string', enum: ['reader', ...keys] }, item: { type: 'string', enum: ['oil', 'lubricant'] }, quote: { type: 'string' } }
  } }
  const rule = `For ${field} return [] unless acts records sex with the reader. One row per partner and distinct completed encounter: one round of sex is one row, however many lines describe it. Copy a complete narration or partner line verbatim (no speaker prefix) from SCENE SO FAR for actLine, and similarly for condomLine or empty if unknown. vaginal requires explicit vaginal penetration, anal explicit anal penetration, oral a mouth on somebody's genitals, nonpenetrative anything less. For confirmed condom use report supplier (classic/premium for reader's known type, reader for unspecified type, partner for partner's own, unknown_source if unclear). none requires explicit absence during the act. Otherwise unclear. broke is true only if a worn condom broke or slipped off during sex, never one torn while opening it; still report its supplier under condom. bareLine is, copied the same way, the line in which he finishes inside a vagina with no condom on at that moment, whether it was taken off earlier in the round or none was ever mentioned. It is empty if he wore one, pulled out, finished elsewhere, or only the reader's own words say so. outLine is, copied the same way, the line in which he pulls out with no condom on and finishes anywhere but inside a vagina, and empty otherwise. Ignore plans, offers, refusals, memories and preferences.`
    + (extra ? ` For ${accessoryField}, return [] unless massage oil or lubricant was actually applied. Report its owner (reader or character key) once per opened bottle, with a complete verbatim narration line confirming use and ownership. Ignore offers.` : '')
  return { ...request, user: request.user + '\n' + rule, schema: { ...request.schema, schema: {
    ...schema, properties: { ...properties, [field]: rows, ...(extra ? { [accessoryField]: items } : {}) },
    required: [...required, field, ...(extra ? [accessoryField] : [])]
  } } }
}

type Spend = (source: string) => Brand | undefined
/** A finished scene, with what taking one of the reader's condoms does. */
type Judged = Pick<SlotSettled, 'before' | 'ledger' | 'closingCast'> & { spend: Spend; inventory: ReturnType<typeof supplies> }

/** Which brand is reached for first: the one already open. */
const orderOf = (loose: Record<Brand, number>) => loose.premium && !loose.classic ? [...brands].reverse() : brands

function spend(ctx: SlotSettled, source: string): Brand | undefined {
  const state = relationships.read()
  const order = orderOf(state)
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

/** What no pregnancy comes of, the least of it first. */
const harmlessKinds: readonly unknown[] = ['nonpenetrative', 'oral', 'other', 'anal']
const harmless = (kind: unknown): kind is 'nonpenetrative' | 'oral' | 'other' | 'anal' => harmlessKinds.includes(kind)

function exposure({ before }: Judged, npc: Character, kind: Outcome['kind'], condom: Outcome['condom']): number | null {
  const player = readerGenderOf(before.playerPronouns)
  const partner = genderOf(npc)
  if (condom !== 'none' && condom !== 'unclear') return 0
  if (harmless(kind) || player === partner) return 0
  if (kind !== 'vaginal' || condom === 'unclear') return null
  if (player === 'female' && partner === 'male') {
    const { offset } = relationships.read()
    return readerCovered(before.date) ? 0 : offset === undefined ? null : cycleAt(before.date, offset).percent
  }
  if (player === 'male' && partner === 'female') {
    return npcCovered(npc, before.date) ? 0 : npcCycle(npc, characterInfo(npc.charId), before.date)?.percent ?? null
  }
  return null
}

const uncertain = /\?|\b(?:might|maybe|could|would|should|will|if|want|please|refused|declined|almost|pretend|remember|tomorrow|yesterday)\b/i
const negative = /\b(?:no|never|not|without|didn['’]t|don['’]t|won['’]t|wasn['’]t|isn['’]t)\b/i

function owned(ctx: Pick<Judged, 'before'>, text: string) {
  const name = ctx.before.playerFirstName.toLowerCase()
  return /\b(?:your|reader['’]s)\b/i.test(text) || !!name && text.toLowerCase().replaceAll('’', "'").includes(name + "'s")
}

/** Whether a line has the reader's own condom in it, and not only somebody else's put on them. */
function ownCondom(ctx: Pick<Judged, 'before'>, text: string) {
  const [, whose] = /\b(your|[\w-]+['’]s)\s+(?:\w+\s+){0,3}(?:condoms?|rubbers?)\b/i.exec(text) ?? []
  return !!whose && (whose.toLowerCase() === 'your' || owned(ctx, whose))
}

const absent = /\b(?:without (?:(?:a|any|the|your|his|her) )?(?:condoms?|rubbers?|protection)|no (?:condoms?|rubbers?|protection)|unprotected|condomless|nothing between|(?:not|never|isn't|aren't|wasn't|weren't) wearing (?:(?:a|any|the) )?(?:condom|rubber|protection))\b/i
const declined = /\b(?:not|never|\w+n't)\s+(?:\w+\s+){0,3}(?:need(?:ing|s|ed)?|us(?:e|es|ed|ing)|wear(?:s|ing)?|bother(?:s|ed|ing)?|put(?:s|ting)?|roll(?:s|ed|ing)?|get(?:s|ting)?|reach(?:es|ed|ing)?|grab(?:s|bed|bing)?)\b|\b(?:refus|declin)\w+\b/i
const insisted = /\b(?:not|never|\w+n't|refus\w+|won't)\b[^.!?]*\b(?:without|no (?:condoms?|protection)|unprotected)\b/i
const elsewhen = /\b(?:next time|tomorrow|someday|one day|last (?:night|week|month|year|time)|yesterday|remember\w*|used to|imagin\w+|dream\w*|pretend\w*)\b/i
const proposed = /\b(?:offer\w*|ask(?:s|ed)?|suggest\w*|discuss\w*|talk\w*|mention\w*|hold\w* (?:up|out)|show(?:s|ed|ing)?|might|maybe|could|would|should|will|if|reach\w*)\b/i
const discarded = /\b(?:put|puts|push\w*|set|sets|toss\w*|leave\w*|left|throw\w*|keep\w*|stay\w*)\b[^.!?]*\b(?:away|aside|drawer|back in)\b|\b(?:unopened|unused)\b/i
const spentOne = /\b(?:empty|used|torn)\s+(?:\w+\s+)?(?:condoms?|rubbers?|wrappers?)\b/i
const applied = /\b(?:put|puts|putting|roll\w*|slip\w*|slid\w*|pull\w*|wear\w*|wore|use|uses|used|using|with)\b[^.!?]*\b(?:condoms?|rubbers?)\b/i
const actDenied = /\b(?:no|not|never|\w+n't|instead of|without|almost|nearly)\s+(?:\w+\s+){0,3}(?:sex|intercourse|inside)\b/i
const otherAct = /\b(?:oral|anal|blowjob|handjob)\b/i
// Inside somebody, and said to be somewhere no pregnancy comes of. The words alone prove nothing.
const elsewhere = /\b(?:in|into|inside|past|down)\s+(?:her|his|your|their)\s+(?:\w+\s+){0,2}(?:mouth|throat|ass|asshole|arse)\b/i
const vaginal = /\b(?:vagina\w*|pussy|cunt)\b/i
// What is left of such a line once that part is out of it, a kiss or a grip among the rest.
const within = /\b(?:in|into|inside|onto|fill\w*|rid(?:es?|ing))\s+(?:her|him|you)\b/i
// Only the condom itself holding or breaking counts, never a gaze, a kiss or a wrapper.
const intact = /\b(?:condom|rubber|latex)(?:\s+(?:is|was|has|had|still|stays|stayed|remains|remained))*\s+(?:(?:intact|unbroken|in one piece)\b|(?:held|holds)\b(?!\s+(?:up|out|between|in|on|her|his|your|the|a)\b)|(?:didn't|did not|never|hasn't|hadn't|not)\s+(?:break|broken?|tear|torn|split|slip(?:ped)?)\b)/i
const ruptured = /\b(?:condom|rubber|latex|it)\b[^.!?]*\b(?:broken?|breaks|breaking|tore|tears|tearing|torn|splits?|snap(?:s|ped)|bursts?|ripped|(?:slip(?:s|ped)|slid|slides|came|comes|come) off|g[ia]ves? (?:way|out))\b/i
const latex = /\b(?:condoms?|rubbers?|latex)\b/i
// Broad on purpose: the model has already said that it broke, and this only refuses a scene with no word of it.
const breaking = /\b(?:br(?:eak|oke)\w*|tear\w*|tore|torn|snap\w*|split\w*|burst\w*|rip(?:s|ped|ping)?|shred\w*|fail\w*|leak\w*|holes?|(?:it|condom|rubber|latex)\s+(?:\w+\s+)?g[ia]ves?|(?:slip(?:s|ped)?|slid|slides|came|comes?) off)\b/i
const opening = /\b(?:tear\w*|tore|rip\w*|split\w*|snap\w*)\s+(?:[\w']+\s+){0,5}open\b|\b(?:torn|ripped|empty)\s+(?:\w+\s+)?(?:wrapper|foil|packet)\b/gi
/** Whether a scene with a condom in it has any word of it breaking, and not only of its wrapper. */
const breaks = (scene: readonly string[]) => scene.some(line => latex.test(line))
  && scene.some(line => breaking.test(line.replace(wrapper, '').replace(opening, '').replace(intact, '')))
// Sex the game counts, worded too vaguely to say what kind.
const vague = /\b(?:sleep\w*|slept|hook\w* up|spend the night|go to bed)\b/i

const real = (line: string) => !line.includes('?') && !elsewhen.test(line)
const saysNone = (line: string) => real(line) && absent.test(line) && !insisted.test(line)
const saysUsed = (line: string) => real(line) && applied.test(line) && !absent.test(line) &&
  !declined.test(line) && !proposed.test(line) && !discarded.test(unwrapped(line))

// A condom put on, and one taken off again. Whichever a line says last is how it leaves things.
const putOn = /\b(?:roll\w*|puts?|putting|gets?|getting|slip\w*|slid\w*|slides?)\s+(?:(?:on|onto)\s+(?:[\w']+\s+){0,5}(?:condoms?|rubbers?|it|one)\b|(?:[\w']+\s+){0,5}(?:condoms?|rubbers?|it|one)\s+(?:back\s+)?(?:on|onto|over)\b|(?:[\w']+\s+){0,5}(?:condoms?|rubbers?)\s+down\b)/gi
const takenOff = /\b(?:condom|rubber|latex)\b[^.!?,;]*\b(?:off|away|aside|gone|free|from you|floor|forgotten|remov\w*|discard\w*|toss\w*)\b|\b(?:off|rid of|remov\w*|discard\w*|strip\w*|peel\w*|ditch\w*|toss\w*)\b[^.!?,;]*\b(?:condom|rubber|latex)\b/gi
const itOff = /\bit\b[^.!?,;]*\b(?:off|away|aside)\b|\b(?:off|rid of|remov\w*|discard\w*|peel\w*|ditch\w*|toss\w*)\b[^.!?,;]*\bit\b/gi
const wrapper = /(?:\band\s+)?\b\w+\s+(?:the|its|an?)\s+(?:[\w']+\s+){0,2}(?:wrapper|foil|packet)\b[^.!?,;]*/gi
/** A line without what becomes of the wrapper, as long as it has a condom besides. */
function unwrapped(line: string): string {
  const rest = line.replace(wrapper, '')
  return /\b(?:condoms?|rubbers?|it|one)\b/i.test(rest) ? rest : line
}
const clothing = /\b(?:shirt|top|bra|panties|underwear|boxers|briefs|dress|skirt|jeans|pants|trousers|shorts|jacket|hoodie|sweater|socks?|blanket|sheets?|towel|robe)\b/i
const another = /\b(?:another|new|fresh|second|one more|one of)\b/i
const lastOf = (pattern: RegExp, line: string) => [...line.matchAll(pattern)].at(-1)?.index ?? -1

const astray = (line: string) => !vaginal.test(line) && (/\banal\b/i.test(line) || (elsewhere.test(line) && !within.test(line.replace(elsewhere, ''))))
const mouth = /\b(?:go(?:es|ing)?|went) down on\b|\b(?:blow job|hand job|sucks? (?:you|him) off|jerks? (?:you|him) off)\b/i
// Anything that may be more than that leaves the scene to the setting, as one that says nothing is.
const act = /\b(?:sex|intercourse|fuck\w*|thrust\w*|(?:make|makes|making|made) love|inside|enter(?:s|ed|ing)?|on top|s[iau]nks?(?: down)?|r(?:ide|ides|iding|ode)|straddl\w*|mount\w*|legs around|hips|deep\w*|push\w* in|sl[iu]d\w* in|pulls? (?:you|him|her) in|all of (?:you|him)|come together|bends? over)\b/i
/** Whether all a scene shows is somewhere no pregnancy comes of. One that shows nothing is not it. */
const onlyElsewhere = (scene: readonly string[]) => scene.some(l => real(l) && !denies(l) && (otherAct.test(l) || mouth.test(l) || astray(l)))
  && !scene.some(l => vaginal.test(l) || vague.test(l) || within.test(l.replace(elsewhere, '')) || act.test(l.replace(/\b(?:oral|anal) sex\b/gi, '').replace(elsewhere, '')))
const behind = /\banal\b|\b(?:in|into|inside|up)\s+(?:her|his|your|their)\s+(?:\w+\s+){0,2}(?:ass|asshole|arse)\b/i
const holding = /\b(?:cuddl\w*|snuggl\w*|spoon(?:s|ed|ing)?|nestl\w*|curls? up|holds? (?:you|her|him|each other)|in (?:your|her|his) arms|on (?:your|her|his) (?:chest|shoulder))\b/i
const more = /\b(?:sleep\w* (?:with|together)|slept (?:with|together)|hook\w* up|night together|naked|nude|undress\w*|strip\w*|clothes|take\w* off|bra|panties|boxers|moan\w*|gasp\w*|orgasm\w*|climax\w*|cum\w*|cock|dick|breasts?|nipples?|thighs?|grind\w*|lust|desire|morning after|afterglow|lamp|lights?|sheets?|sweat\w*|breathless|spent|touch\w*|later|after(?:wards?)?)\b/i
/** Whether two only hold each other in a scene. One that fades out or leaves anything open is not it. */
const onlyHeld = (scene: readonly string[]) => scene.some(l => holding.test(l)) && !scene.some(l => more.test(l) || act.test(l) || vaginal.test(l) || otherAct.test(l) || mouth.test(l) || within.test(l))
// Not being able to hold back denies nothing.
const denies = (line: string) => actDenied.test(line.replace(absent, '').replace(/\b(?:can't|cannot|couldn't|can not|could not) (?:hold|help|stop|last|keep)\b/gi, ''))
const outside = /\b(?:on|onto|across|over)\s+(?:her|his|your)\s+(?:\w+\s+)?(?:stomach|belly|back|breasts?|chest|tits|face|ass|thighs?|skin)\b/i

/** Whether a line has him finish anywhere but where it counts. */
const pulledOut = (line: string) => real(line) && !denies(line) && (withdrawal.test(line) || outside.test(line) || elsewhere.test(line))
  && !within.test(line.replace(elsewhere, '').replace(/\b(?:from|of)\s+inside\s+(?:her|you)\b/gi, ''))

type Worn = { on: boolean; line?: string; count: number }

/** Whether a condom is on after each line of the scene, the line that put on the last one, and how many there have been. */
function wornThrough(scene: readonly string[], cited?: string): Worn[] {
  let now: Worn = { on: false, count: 0 }
  let known = false
  return scene.map(whole => {
    const line = unwrapped(whole)
    known ||= /\b(?:condoms?|rubbers?|latex)\b/i.test(line)
    if (!known || !real(line)) return now
    const off = Math.max(lastOf(takenOff, line), clothing.test(line) ? -1 : lastOf(itOff, line))
    const on = declined.test(line) || proposed.test(line.replace(/\breach\w*/gi, '')) || absent.test(line) ? -1
      : Math.max(lastOf(putOn, line), off < 0 && (saysUsed(line) || whole === cited) ? 0 : -1)
    if (on >= 0 && on > off) now = { on: true, line: whole, count: now.count + (!now.on || another.test(line) ? 1 : 0) }
    else if (off >= 0 || saysNone(line)) now = { ...now, on: false }
    return now
  })
}

/**
 * Whether `finish` can be without a condom: refused where he finishes elsewhere or its own words have one on.
 * What the scene has on by then refuses it too, unless the model also answered `none` for the encounter.
 */
function bareAt(finish: string, scene: readonly string[], none: boolean, cited?: string): Worn | undefined {
  if (!finish || !real(finish) || denies(finish) || otherAct.test(finish) || astray(finish)) return undefined
  if ((withdrawal.test(finish) || outside.test(finish)) && !within.test(finish)) return undefined
  if (/\b(?:condom|rubber|latex)\b/i.test(finish) && !absent.test(finish) && !declined.test(finish) && lastOf(takenOff, finish) < 0) return undefined
  const worn = wornThrough(scene, cited)[scene.lastIndexOf(finish)]
  if (worn?.on && none) return { on: false, count: worn.count }
  return worn && !worn.on ? worn : undefined
}

export function confirmedUse(line: string) {
  return saysUsed(line.replaceAll('’', "'"))
}

function spendPartner(ctx: Judged, npc: Character, proof: string): Outcome['condom'] {
  if (ownCondom(ctx, proof)) return 'unknown_source'
  if (!saysUsed(proof) && !(latex.test(proof) && (ruptured.test(proof) || intact.test(proof)))) return 'unclear'
  if (ctx.closingCast.some(other => other !== npc && proof.toLowerCase().includes(other.firstName.toLowerCase() + "'s"))) return 'unknown_source'
  const brand = /\bpremium\b/i.test(proof) ? 'premium' : /\bclassic\b/i.test(proof) ? 'classic' : undefined
  return ctx.inventory.take(npc.charId, atHome(npc, sceneLines(ctx.before), proof), brand) ? 'partner' : 'unclear'
}

type Claim = { source: unknown; act: string; line: string }

// The model reads the scene. These checks only refuse an answer its own quote or the scene disputes.
function protection(ctx: Judged, npc: Character, claim: Claim, claims: readonly Claim[], scene: readonly string[]): Outcome['condom'] {
  const { source, act, line } = claim
  if (source === 'none') {
    const usable = !!line && real(line) && !insisted.test(line) && !saysUsed(line) &&
      (!proposed.test(line) || declined.test(line)) && !spentOne.test(line)
    if (!usable && !saysNone(act)) return 'unclear'
    return scene.some(saysUsed) && claims.every(c => c.source === 'none' || c.source === 'unclear') ? 'unclear' : 'none'
  }
  if (source !== 'reader' && source !== 'classic' && source !== 'premium' && source !== 'partner' && source !== 'unknown_source') return 'unclear'
  const usable = !!line && real(line) && !absent.test(line) && !declined.test(line) && !proposed.test(line) && !discarded.test(unwrapped(line))
  const proof = usable ? line : saysUsed(act) ? act : ''
  if (!proof || (scene.some(saysNone) && claims.every(c => c.source !== 'none'))) return 'unclear'
  if (source === 'unknown_source') return source
  if (source === 'partner') return spendPartner(ctx, npc, proof)
  if (!ownCondom(ctx, proof) && ctx.closingCast.some(one => proof.toLowerCase().includes(one.firstName.toLowerCase() + "'s"))) return 'unknown_source'
  if (/\b(?:my|her|his|their)\s+(?:own\s+)?(?:\w+\s+)?(?:condoms?|rubbers?)\b/i.test(proof) && !owned(ctx, proof)) return 'unknown_source'
  const known = source !== 'reader' && scene.some(l => l.toLowerCase().includes(source))
  return ctx.spend(known ? source : 'reader') ?? 'unclear'
}

const mentioned = /\b(?:condoms?|rubbers?|protection|unprotected|protected|contracept\w*|birth[ -]?control|(?:the|my|your) pills?|raw|bareback|latex|foil pack\w*|nothing between)\b/i
const withdrawal = /\bpull\w* out\b/i

// Fills only the silence: the game recorded sex between a man and a woman and no line named protection.
function byHabit(ctx: Judged, npc: Character, found: Outcome): Outcome {
  const { habit } = relationships.read()
  const genders = [readerGenderOf(ctx.before.playerPronouns), genderOf(npc)]
  if (habit === 'ask' || found.condom !== 'unclear' || found.kind === 'nonpenetrative' || found.kind === 'oral'
    || !genders.includes('male') || !genders.includes('female')) return found
  let condom: Outcome['condom'] | undefined = 'none'
  if (habit === 'condoms') condom = ctx.spend('reader')
  else if (offeredCondom() || !acceptsWithout(npc, ctx.before.date, ctx.before.playerPronouns)) return found
  if (!condom) return found
  const kind = found.kind === 'unclear' ? 'vaginal' : found.kind
  return { kind: found.kind, condom, percent: exposure(ctx, npc, kind, condom), assumed: true }
}

/** How much a result matters to the reader, who may not know who is on the pill: bare, then unclear, then protected. */
function weight({ kind, condom, broke }: Outcome): number {
  if (harmless(kind)) return harmlessKinds.indexOf(kind) / harmlessKinds.length
  if (condom === 'unclear') return 2
  return condom !== 'none' && !broke ? 1 : kind === 'vaginal' ? 3 : 2
}

// Only surviving scene lines count. Never write raw quotes to a save.
export function settle(ctx: SlotSettled, participants: Set<string>) {
  const { before, ledger, closingCast } = ctx
  const slot = before.date + '/' + before.time
  if (!ledger || before.replaying || before.createdScene || relationships.read().slot === slot) return
  const lines = sceneLines(before)
  const inventory = supplies(relationships.read(), before.date)
  const items: unknown = accessoryField in ledger ? ledger[accessoryField] : []
  const spent = new Set<string>()
  for (const row of Array.isArray(items) ? items : []) {
    const text = row?.quote
    const item = row?.item
    if (item !== 'oil' && item !== 'lubricant') continue
    if (row.owner !== undefined && typeof row.owner !== 'string') continue
    const key = (row.owner ?? 'reader') + ':' + item
    if (typeof text !== 'string' || spent.has(key) || !lines.some(l => !l.speaker && l.text.trim() === text.trim())
      || uncertain.test(text) || negative.test(text) || proposed.test(text) || !/\b(?:use[sd]?|appl(?:y|ies|ied)|spreads?|rub(?:s|bed)?|pour(?:s|ed)?)\b/i.test(text)) continue
    if ((item === 'oil' && /\bmassage oil\b/i.test(text)) || (item === 'lubricant' && /\b(?:lubricant|lube)\b/i.test(text))) {
      const npc = closingCast.find(one => charKeyOf(one.firstName, one.lastName) === row.owner)
      const whose = text.toLowerCase().replaceAll('’', "'")
      const owner = /\b(your|reader's|his|her|their|[\w-]+'s) (?:own )?(?:massage oil|lubricant|lube)\b/i.exec(whose)?.[1]
      if (npc) {
        if (owner !== npc.firstName.toLowerCase() + "'s" &&
          !(closingCast.length === 1 && owner && ['his', 'her', 'their'].includes(owner))) continue
        if (inventory.take(npc.charId, atHome(npc, lines, text), item)) spent.add(key)
      } else if (row.owner === undefined || row.owner === 'reader') {
        if ((owner ? owned(ctx, owner) : owned(ctx, text)) && ctx.consumeItem?.(item, relationships.read())) spent.add(key)
      }
    }
  }
  const outcomes = judge({ before, ledger, closingCast, inventory, spend: source => spend(ctx, source) },
    new Set(closingCast.filter(npc => characterInfo(npc.charId)?.flags.hadSex).map(npc => charKeyOf(npc.firstName, npc.lastName)).filter(key => participants.has(key))))
  relationships.set({ ...relationships.read(), stock: inventory.stock, outcomes: { ...relationships.read().outcomes, ...outcomes }, slot })
  for (const [charId, { percent, finish }] of Object.entries(outcomes)) {
    const own = readerGenderOf(before.playerPronouns) === 'female'
    if (percent) expose(slotOf(before.date, before.time), own ? reader : charId, own ? charId : reader, percent, finish === 'out')
  }
}

/** The scene itself. The closing report is logged after it, and its lines carry a status. */
export function sceneLines(before: SlotSettled['before']) {
  return [...before.sceneLog, ...before.pendingLines].filter(line => !line.status)
}

// A single narration line may be the ledger's evidence for both pairs. Merely
// watching, being addressed or being mentioned in that line is not participation.
function sharedAct(text: string, rival: Character, partner: Character): boolean {
  const words = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim()
  const name = words(rival.firstName)
  const target = ' ' + words(partner.firstName) + ' '
  if (!name) return false
  const named = (' ' + words(text) + ' ').includes(target)
  return text.split(/[.!?;]|\b(?:while|whereas|but)\b/i).some(part => {
    const clause = ' ' + words(part) + ' '
    if (named && !clause.includes(target)) return false
    const line = clause.replaceAll(' ' + name + ' ', ' # ')
    return /(?: you and # | # and you )(?:both |each |take turns |took turns )?(?:had |have |having |are having |were having )?(?:(?:unprotected |protected |vaginal |penetrative )*(?:sex|intercourse)|slept together|made love|penetrat(?:e|ed|ing)|finish(?:ed|ing)? inside)\b/.test(line)
      || /\b(?:sex|intercourse|slept|made love) with (?:both )?(?:you and # |# and you )/.test(line)
  })
}

/** What each partner's encounter came to, for settling it and for the report ahead of that. */
function judge(ctx: Judged, participants: ReadonlySet<string>): Record<string, Outcome> {
  const { before, ledger, closingCast } = ctx
  const rows: unknown = ledger && field in ledger ? ledger[field] : []
  const lines = sceneLines(before)
  const outcomes: Record<string, Outcome> = {}
  const plain = (text: string) => text.trim().replaceAll('’', "'")
  const keys = new Set(closingCast.map(npc => charKeyOf(npc.firstName, npc.lastName)))
  const scene = lines.filter(l => l.speaker === '' || keys.has(l.speaker)).map(l => plain(l.text))
  // A line on what she did with somebody else in the room is not the reader's.
  const others = othersIn(ledger)
  const rivals = closingCast.filter(npc => genderOf(npc) === readerGenderOf(before.playerPronouns))
  const readers = (line: string, partner: string) => {
    for (const other of others) {
      if ((other.man !== partner && other.woman !== partner) || !line.includes(plain(other.line))) continue
      const key = other.man === partner ? other.woman : other.man
      const rival = rivals.find(one => charKeyOf(one.firstName, one.lastName) === key)
      const target = closingCast.find(one => charKeyOf(one.firstName, one.lastName) === partner)
      if (!rival || !target || !sharedAct(line, rival, target)) return false
    }
    return /\b(?:you|your|yours|yourself)\b/i.test(line) || !rivals.some(({ firstName, lastName }) => charKeyOf(firstName, lastName) !== partner && line.includes(firstName))
  }
  const claims = (Array.isArray(rows) ? rows : []).flatMap(row => {
    // Narration or the partner's own words. The reader's lines prove nothing. A quote may be part
    // of a line, and the whole line is what gets checked.
    const find = (quote: unknown) => {
      const text = typeof quote === 'string' ? plain(quote) : ''
      if (!text) return ''
      const own = lines.filter(l => l.speaker === '' || l.speaker === row.partner).map(l => plain(l.text))
      return own.find(l => l === text) ?? (text.length >= 15 ? own.find(l => l.includes(text)) : undefined) ?? ''
    }
    const bare = find(row?.bareLine)
    const out = find(row?.outLine)
    const act = find(row?.actLine) || bare
    if (!act || !readers(act, row.partner) || (bare && !readers(bare, row.partner))) return []
    return [{ partner: row.partner, kind: row.kind, source: row.condom, broke: row.broke === true, act, line: find(row.condomLine), bare, out: out && pulledOut(out) && readers(out, row.partner) ? out : '', id: typeof row.actLine === 'string' && plain(row.actLine) || bare }]
  })
  // Pulling out is no word on condoms, though it makes a worn one unlikely.
  const wears = relationships.read().habit === 'condoms'
  const quiet = !lines.some(l => mentioned.test(l.text))
  const silent = quiet && !(wears && lines.some(l => withdrawal.test(l.text)))
  // Which of the scene's condoms have been taken off the reader's packs, whoever they were worn with.
  const gone = new Set<number>()
  const readerUses = new Map<string, Outcome['condom']>()
  const own = (source: unknown) => source === 'reader' || source === 'classic' || source === 'premium'
  // A break the scene does not show, or takes back, was none. In company the line does not say whose condom held.
  const wearers = new Set(claims.filter(c => own(c.source) || c.source === 'partner' || c.source === 'unknown_source').map(c => c.partner))
  const held = (wearers.size < 2 || closingCast.filter(npc => participants.has(charKeyOf(npc.firstName, npc.lastName))).length === 1)
    && scene.some(l => intact.test(l)) && !scene.some(l => ruptured.test(l.replace(intact, '')))
  const broken = !held && breaks(scene)
  for (const npc of closingCast) {
    const key = charKeyOf(npc.firstName, npc.lastName)
    if (!participants.has(key)) continue
    // Two partners may share a line. One partner's repeated line is one act, or one condom.
    const used = new Set<string>()
    const settled = new Map<string, Outcome['condom']>()
    // The same by which of the scene's condoms it was, as two lines may speak of one.
    const worn = new Map<number, Outcome['condom']>()
    const kinds = (Array.isArray(rows) ? rows : []).filter(row => row?.partner === key).map(row => row.kind)
    let result: Outcome | undefined
    let disputed = false
    let bareInSilence = false
    // How each round without a condom ended, as far as the scene says.
    const ends = new Set<Outcome['finish']>()
    const pair = new Set([readerGenderOf(before.playerPronouns), genderOf(npc)])
    for (const claim of claims) {
      const { act, line, id: quote } = claim
      const denied = denies(act)
      if (claim.partner !== key || used.has(quote)) continue
      const other = harmless(claim.kind)
      if (denied || !real(act) || (!other && (otherAct.test(act) || astray(act)))) disputed = true
      if (denied || !real(act)) continue
      // In company the model says whose act it was, unless the line names only somebody else.
      const names = (one: Character, text = act) => ` ${text.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ')} `.includes(` ${one.firstName.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ')} `)
      if (!names(npc) && closingCast.some(one => one !== npc && names(one))
        && !lines.some(l => l.speaker === key && plain(l.text) === act)) continue
      const kind = other ? claim.kind
        : claim.kind === 'vaginal' && !astray(act) && (!(otherAct.test(act) || vague.test(act)) || /\b(?:vagina\w*|inside)\b/i.test(act)) ? 'vaginal' : 'unclear'
      const proof = line || act
      const nth = own(claim.source) || claim.source === 'partner' ? wornThrough(scene, line)[scene.indexOf(proof)]?.count ?? 0 : 0
      const same = nth ? worn.get(nth) : undefined
      const single = own(claim.source) && !!proof && !/\b(?:each|apiece|another|fresh|new|second|one more)\b/i.test(proof)
        && scene.indexOf(proof) === scene.lastIndexOf(proof)
      const again = claim.source === 'none' ? undefined : settled.get(proof)
        ?? (single ? readerUses.get(proof) : undefined)
        ?? (same && (claim.source === 'reader' || claim.source === same || !scene.some(l => l.toLowerCase().includes(String(claim.source)))) ? same : undefined)
      const { bare: finish } = claim
      const cited = own(claim.source) || claim.source === 'partner' || claim.source === 'unknown_source' ? line : undefined
      const broke = claim.broke && broken
      const bare = !other && !broke && !astray(act) && pair.has('male') && pair.has('female')
        && (names(npc, finish) || !closingCast.some(one => one !== npc && names(one, finish))) ? bareAt(finish, scene, claim.source === 'none', cited) : undefined
      if (quiet && (bare || (claim.out && kind === 'vaginal' && pair.size === 2 && !wears))) bareInSilence = true
      if (bare) ends.add('inside')
      if (bare && !quiet) {
        // One that came off was used up all the same, once.
        const spends = bare.line && !again && !gone.has(bare.count) && (own(claim.source)
          || ((claim.source === 'none' || claim.source === 'unclear') && ownCondom(ctx, bare.line) && !claims.some(c => own(c.source))))
        const spent = bare.line && !again && claim.source === 'partner' && !worn.has(bare.count) ? spendPartner(ctx, npc, bare.line)
          : spends ? ctx.spend(own(claim.source) && scene.some(l => l.toLowerCase().includes(String(claim.source))) ? String(claim.source) : 'reader') : undefined
        used.add(quote)
        if (spent && spent !== 'unclear' && bare.line) {
          if (single && spent !== 'partner') readerUses.set(proof, spent)
          gone.add(bare.count)
          worn.set(bare.count, spent)
          settled.set(bare.line, spent)
          if (line) settled.set(line, spent)
        }
        const next: Outcome = { kind: 'vaginal', condom: 'none', percent: exposure(ctx, npc, 'vaginal', 'none'), ...(bare.line && participants.size === 1 ? { removed: true } : {}) }
        if (!result || weight(next) > weight(result)) result = next
        continue
      }
      const found = again ?? protection(ctx, npc, claim, claims, scene)
      if (!again && (found === 'classic' || found === 'premium')) gone.add(wornThrough(scene, line)[scene.indexOf(line || act)]?.count || 1)
      const condom = broke && (found === 'none' || found === 'unclear') ? 'unknown_source' : found
      used.add(quote)
      if (found === 'partner' || found === 'classic' || found === 'premium') {
        if (single && found !== 'partner') readerUses.set(proof, found)
        settled.set(proof, found)
        if (nth) worn.set(nth, found)
      } else if (line && claim.source !== 'none') settled.set(line, found)
      const next: Outcome = { kind, condom, percent: exposure(ctx, npc, kind, broke ? 'none' : condom), ...(broke ? { broke: true } : {}) }
      if (!bare && !other && (broke || condom === 'none' || condom === 'unclear')) ends.add(claim.out ? 'out' : undefined)
      // A protected or unclear encounter cannot hide a riskier one from the same scene.
      if (!result || weight(next) > weight(result)) result = next
    }
    result ??= { kind: 'unclear', condom: 'unclear', percent: null }
    // With every act of theirs called something else, a quote that is not found makes none of it vaginal.
    const least = kinds.filter(harmless).sort((a, b) => harmlessKinds.indexOf(b) - harmlessKinds.indexOf(a))[0]
    if (result.kind === 'unclear' && !kinds.includes('vaginal') && least) result = { ...result, kind: least, percent: 0 }
    // The model names every act it sees, so none for them and a scene that shows only such an act is one.
    if (result.kind === 'unclear' && !kinds.length && onlyElsewhere(scene)) result = { ...result, kind: scene.some(l => behind.test(l)) ? 'anal' : 'oral', percent: 0 }
    // The game may take two who only hold each other for more.
    if (result.kind === 'unclear' && kinds.every(kind => kind === 'unclear') && onlyHeld(scene)) result = { kind: 'nonpenetrative', condom: 'unclear', percent: 0 }
    // A setting that puts a condom on comes first, and one offered may have been worn.
    const outcome = bareInSilence ? byHabit(ctx, npc, { kind: 'vaginal', condom: 'unclear', percent: null })
      : silent && !disputed && !others.some(one => one.man === key || one.woman === key) ? byHabit(ctx, npc, result) : result
    const last: Outcome = bareInSilence && !offeredCondom() && (outcome.condom === 'unclear' || outcome.condom === 'none')
      ? { kind: 'vaginal', condom: 'none', percent: exposure(ctx, npc, 'vaginal', 'none') } : outcome
    // The worst of several rounds counts, and one the scene leaves open is not known to be better.
    const finish = ends.has('inside') ? 'inside' as const : ends.size === 1 && ends.has('out') ? 'out' as const : undefined
    outcomes[npc.charId] = finish && (last.broke || last.condom === 'none') && !harmless(last.kind) ? { ...last, finish } : last
  }
  return outcomes
}

export type Reported = { npc: Character; outcome: Outcome; left?: number }

/** What settling this scene is about to come to, spending nothing. */
export function foresee(ctx: Pick<SlotSettled, 'before' | 'ledger' | 'closingCast'>): Reported[] {
  const { before, ledger, closingCast } = ctx
  const participants = partnersIn(ledger)
  if (!participants.size || before.replaying || before.createdScene) return []
  const packsOf = (brand: Brand) => before.inventory.find(entry => entry.itemId === `mod:${id}:${brand}`)?.count ?? 0
  const packs = { classic: packsOf('classic'), premium: packsOf('premium') }
  const { classic, premium } = relationships.read()
  const loose = { classic, premium }
  const outcomes = judge({ before, ledger, closingCast, inventory: supplies(relationships.read(), before.date), spend(source) {
    // As settling spends: an open pack first, then a new one.
    const brand = orderOf(loose).find(one => (source === 'reader' || source === one) && loose[one] + packs[one] > 0)
    if (!brand) return undefined
    if (loose[brand]) loose[brand]--
    else {
      packs[brand]--
      loose[brand] = 2
    }
    return brand
  } }, participants)
  return closingCast.flatMap(npc => {
    const outcome = outcomes[npc.charId]
    if (!outcome) return []
    const { condom } = outcome
    return [{ npc, outcome, ...(condom === 'classic' || condom === 'premium' ? { left: loose[condom] + 3 * packs[condom] } : {}) }]
  })
}

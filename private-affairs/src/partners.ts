import { character, characterInfo, gameFacts, rosterIds, scene, type ModHooks, type SlotReport, type SlotSettled } from '@vx/modkit/renderer'
import { charKeyOf, genderOf, readerGenderOf, type Character, type StructuredRequest } from '@vx/modkit/shared'
import { relationships } from './preferences'

/**
 * Nights with more than two in them: who was with the reader and who only shared somebody with them, and
 * what went on between the others. Two who shared a partner are partners in crime, and nothing more by it.
 */

const withField = 'privateAffairsWithReader'
const othersField = 'privateAffairsOthers'
const topic = /\b(?:kiss\w*|sex|intercourse|fuck\w*|naked|cock|dick|pussy|orgasm\w*|moan\w*|thrust\w*|strip(?:s|ped|ping)?|undress\w*|threesome|foursome|inside (?:her|you|me)|make love|making love|cum(?:s|ming)?(?! laude))\b/i

type Answer = 'yes' | 'no' | 'unclear'
type WithReader = { who: string; kissed: Answer; sex: Answer; line: string }
/** One man and one woman of the cast who slept with each other, by charKey. */
export type Others = { supplier?: string; proof?: string; man: string; woman: string; condom: 'none' | 'worn' | 'unclear'; finish: 'inside' | 'outside' | 'unclear'; line: string }

const plain = (text: string) => text.trim().replaceAll('’', "'")
const keyOf = ({ firstName, lastName }: Character) => charKeyOf(firstName, lastName)
const readerGender = () => readerGenderOf(gameFacts().readerPronouns)
/** Whether somebody is of the reader's own gender, as whoever shares a partner with them is. */
const peer = (npc: Character) => genderOf(npc) === readerGender()

/** Who somebody is attracted to by their own profile, whatever the playthrough makes of the reader. */
function likes(npc: Character): { female: boolean; male: boolean } {
  const own = characterInfo(npc.charId)?.attractedTo ?? npc.attractedTo
  return own && (own.female || own.male) ? own : { female: genderOf(npc) === 'male', male: genderOf(npc) === 'female' }
}

/** Asks what the ledger's own list of a night leaves open, where a man and a woman were both there. */
export function askPartners(request: StructuredRequest, cast: readonly Character[], transcript: string): StructuredRequest {
  const { properties, required } = request.schema.schema
  const men = cast.filter(npc => genderOf(npc) === 'male').map(keyOf)
  const women = cast.filter(npc => genderOf(npc) === 'female').map(keyOf)
  if (!men.length || !women.length || !topic.test(transcript) || !properties || typeof properties !== 'object' || othersField in properties || !Array.isArray(required)) return request
  const participants = cast.map(keyOf)
  const text = { type: 'string' }
  const answer = { type: 'string', enum: ['yes', 'no', 'unclear'] }
  const rows = (fields: Record<string, object>) => ({ type: 'array', items: { type: 'object', properties: fields, required: Object.keys(fields), additionalProperties: false } })
  const supplies = /\b(?:condoms?|rubbers?|latex|wrapper|foil)\b/i.test(transcript)
  const asks = {
    [withField]: rows({ who: { type: 'string', enum: participants }, kissed: answer, sex: answer, line: text }),
    [othersField]: rows({ ...(supplies ? { supplier: { type: 'string', enum: ['', ...men, ...women] }, proof: text } : {}), man: { type: 'string', enum: men }, woman: { type: 'string', enum: women }, condom: { type: 'string', enum: ['none', 'worn', 'unclear'] }, finish: { type: 'string', enum: ['inside', 'outside', 'unclear'] }, line: text })
  }
  const rules = [
    `For ${withField}, give one row for each of ${participants.join(', ')}, whatever acts lists: whether they and the reader kissed each other, and whether they had sex with each other. Kissing or sleeping with the same partner, even at the same moment, is not doing it with each other. Answer "unclear" only where SCENE SO FAR leaves it open. For a "yes", line is the narration or character line that shows it, copied word for word without its speaker; otherwise it is empty.`,
    `For ${othersField}, give one row for every man and woman who had vaginal sex with each other in SCENE SO FAR, never one for the reader, and [] where there were none. line is the narration or character line that shows it best, copied the same way. finish is where he, and not the reader, finishes: "inside" her vagina, or "outside" where he pulls out first; line is then the one in which he does. condom is what he wears for it.${supplies ? ' For each new condom give its supplier (one of the pair) and proof (verbatim line showing use and source), both empty if unknown.' : ''}`
  ]
  return { ...request, user: [request.user, ...rules].join('\n'),
    schema: { ...request.schema, schema: { ...request.schema.schema, properties: { ...properties, ...asks }, required: [...required, ...Object.keys(asks)] } } }
}

const rowsOf = (ledger: object | null, field: string): Record<string, unknown>[] => {
  const rows = ledger && (ledger as Record<string, unknown>)[field]
  return Array.isArray(rows) ? rows.filter(row => row && typeof row === 'object') : []
}

/** Whether a line is one of the scene's, as far as there is still a scene to look in. */
function shown(line: unknown): boolean {
  if (typeof line !== 'string' || !line.trim()) return false
  const lines = scene()?.lines
  return !lines?.length || lines.some(one => plain(one.text).includes(plain(line)))
}

const byKey = (key: unknown) => rosterIds({ alumni: true }).map(charId => character(charId)).find(one => one && keyOf(one) === key)

/** Whether somebody the ledger has in a kiss or a night was in it with the reader. Asked again as the ledger is applied, so it goes by nothing but that and who they are. */
function wasWithReader(npc: Character, kind: 'kiss' | 'sex', ledger: object | null, alone = false): boolean {
  const row = rowsOf(ledger, withField).find(one => one.who === keyOf(npc)) as WithReader | undefined
  // Left out of the answer is left open, unless the act was with nobody else.
  if (!ledger || !(withField in ledger) || (!row && (alone || !peer(npc)))) return true
  const said = !row ? 'unclear' : kind === 'kiss' && row.sex !== 'yes' ? row.kissed : row.sex
  if (said === 'no') return false
  if (said === 'yes' && shown(row?.line)) return true
  // Nobody the reader could be there for is taken out of it by an open answer.
  if (!peer(npc)) return true
  // Left open, somebody who could have been there for another was. Anybody else came for the reader.
  const { female, male } = likes(npc)
  return readerGender() === 'male' ? !female : !male
}
export const actWithReader: NonNullable<ModHooks['actWithReader']> = ({ charId, kind, charIds, ledger }) => {
  const npc = character(charId)
  return !npc || wasWithReader(npc, kind, ledger, charIds.length === 1)
}

/** Everybody the reader slept with in a scene, by charKey. */
export function partnersIn(ledger: SlotSettled['ledger']): Set<string> {
  return new Set((ledger?.acts ?? []).filter(act => act.kind === 'sex').flatMap(({ chars }) => chars.filter(key => {
    const npc = byKey(key)
    return !npc || wasWithReader(npc, 'sex', ledger, chars.length === 1)
  })))
}

/** Who of the cast slept with whom, the reader aside, as far as the scene bears it out. */
export function othersIn(ledger: object | null): Others[] {
  const is = (key: unknown, gender: string) => { const npc = byKey(key); return !!npc && genderOf(npc) === gender }
  return rowsOf(ledger, othersField).filter((row): row is Others => is(row.man, 'male') && is(row.woman, 'female')
    && ['none', 'worn', 'unclear'].includes(row.condom as string) && ['inside', 'outside', 'unclear'].includes(row.finish as string) && shown(row.line))
}

/** Who shared a partner with the reader in a scene. */
function sharedIn(ledger: SlotSettled['ledger'], cast: readonly Character[]): Character[] {
  if (!rowsOf(ledger, withField).length) return []
  const theirs = partnersIn(ledger)
  const others = cast.filter(npc => !peer(npc) && theirs.has(keyOf(npc))).map(keyOf)
  const pairs = othersIn(ledger)
  return cast.filter(peer).filter(npc => others.some(key => pairs.some(({ man, woman }) => (man === keyOf(npc) && woman === key) || (woman === keyOf(npc) && man === key))
    || (ledger?.acts ?? []).some(act => act.kind === 'sex' && act.chars.includes(key) && act.chars.includes(keyOf(npc)))))
}

export function settlePartners({ ledger, closingCast }: Pick<SlotSettled, 'ledger' | 'closingCast'>) {
  const state = relationships.read()
  const fresh = sharedIn(ledger, closingCast).filter(({ charId }) => !Object.hasOwn(state.partners, charId))
  if (fresh.length) relationships.set({ ...state, partners: { ...state.partners, ...Object.fromEntries(fresh.map(({ charId }) => [charId, true as const])) } })
}

export function partnerReport({ ledger, closingCast }: Pick<SlotReport, 'ledger' | 'closingCast'>): { text: string; polarity: 'positive' }[] {
  const { partners } = relationships.read()
  return sharedIn(ledger, closingCast).filter(({ charId }) => !Object.hasOwn(partners, charId))
    .map(({ charId, firstName }) => ({ text: `You and ${characterInfo(charId)?.nameKnown ? firstName : '???'} are partners in crime now.`, polarity: 'positive' as const }))
}

/** What a scene or a text with somebody the reader has shared a partner with is told. */
export function partnerLines({ charId, firstName }: Character): string[] {
  if (!Object.hasOwn(relationships.read().partners, charId)) return []
  const flags = characterInfo(charId)?.flags
  const close = flags?.isLover || flags?.benefits || flags?.hadSex || flags?.hasKissed || flags?.hasCrush
  return [close ? `${firstName} and the reader have also slept with the same ${readerGender() === 'male' ? 'woman' : 'man'} on a night they shared.`
    : `${firstName} and the reader are partners in crime: they once shared a night with the same ${readerGender() === 'male' ? 'woman' : 'man'}. Nothing romantic or sexual is between the two of them.`]
}

const romance = ['lovers', 'crush', 'kissed', 'sex', 'broke_up', 'friendzoned_by_reader', 'friendzoned_reader', 'agreed_to_harem'] as const
/** The milestones of a character: the shared nights of one of the reader's gender, and no romance with whoever could not feel any for them. */
export const editMilestones: NonNullable<ModHooks['editMilestones']> = ({ charId }) => {
  const npc = character(charId)
  const gender = readerGender()
  if (!npc || (gender !== 'male' && gender !== 'female')) return undefined
  return {
    ...(likes(npc)[gender] ? {} : { hidden: romance }),
    ...(peer(npc) ? { boxes: [{ id: 'partner', label: 'Partner in crime', ticked: Object.hasOwn(relationships.read().partners, charId),
      onSave(ticked: boolean) {
        const state = relationships.read()
        const { [charId]: _was, ...partners } = state.partners
        relationships.set({ ...state, partners: ticked ? { ...partners, [charId]: true } : partners })
      } }] } : {})
  }
}

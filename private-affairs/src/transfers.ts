import { charKeyOf, READER_SPEAKER, type Character, type SceneLine, type StructuredRequest } from '@vx/modkit/shared'
import type { SlotSettled } from '@vx/modkit/renderer'
import { accessoryNames as names, accessories, type Accessory } from './accessories'
import { id } from './mod'
import { relationships } from './preferences'
import { stage } from './stage'

const named = (line: string, name: string) => !!name && line.toLowerCase().split(/[^\p{L}\p{N}'-]+/u).includes(name.toLowerCase())
const field = 'privateAffairsTransfers'
const giving = /\b(?:keep (?:it|this|that|the|my)|(?:it's|it is|that's|that is|all) yours|gift(?:ed|ing)?|as a present|give .{0,25}(?:to you|as a gift)|take .{0,30}home|leave .{0,30}with|you can have (?:it|this|that)|hold on to)\b/i
const permanent = /\b(?:keep (?:it|this|that|the|my)|(?:it's|it is|that's|that is|is|all) yours|(?:as )?a (?:gift|present)|gift(?:ed|ing)? (?:you|her|him|them|it|the|my)|you can have|for you to keep|take .{0,30}home)\b/i
const accepted = /\b(?:yes|yeah|sure|thank\w*|okay|ok|gladly|love to|glad to|would love|i'd love|accept\w*|mine|i'll (?:keep|take|treasure|hold|save)|i will (?:keep|take)|keep(?:s|ing)? (?:it|this|that|the)|tuck\w*|pocket\w*|pack\w*|stow\w*)\b/i
const related = (text: string) => /\b(?:toys?|accessor(?:y|ies))\b/i.test(text) || accessories.some(item => names[item].test(text))

export function askTransfers(request: StructuredRequest, keys: readonly string[], counts: Readonly<Record<string, number>> = {}, transcript: string) {
  const schema = request.schema.schema
  const { required, properties } = schema
  if (!keys.length || !properties || typeof properties !== 'object' || field in properties || !Array.isArray(required)) return request
  const owned = accessories.filter(item => counts['mod:' + id + ':' + item] > 0)
  if (!owned.length) return request
  const sent = stage.read().offers ?? []
  const eligible = owned.filter(item => sent.some(mark => mark.item === item) || names[item].test(transcript) ||
    giving.test(plain(transcript)) || /\btoys?\b/i.test(transcript))
  if (!eligible.length) return request
  const fields = {
    item: { type: 'string', enum: eligible },
    recipient: { type: 'string', enum: keys },
    offer: { type: 'string' },
    acceptance: { type: 'string' }
  }
  const rows = { type: 'array', items: { type: 'object', properties: fields, required: Object.keys(fields), additionalProperties: false } }
  const offered = eligible.filter(item => sent.some(mark => mark.item === item))
  const hint = offered.length ? ' Offered by reader: ' + offered.join(', ') + '.' : ''
  const rule = `For ${field}, return [] unless the reader permanently gives their own item to one recipient who clearly accepts. Once per item. Copy complete lines from SCENE SO FAR without speaker labels: offer from READER, acceptance from the recipient or narrator. Exclude use alone, loans, refusals, returns and ambiguity.` + hint
  return { ...request, user: request.user + '\n' + rule, schema: { ...request.schema, schema: {
    ...schema, properties: { ...properties, [field]: rows }, required: [...required, field]
  } } }
}

const plain = (text: string) => text.trim().replaceAll('’', "'")
const temporary = /\bkeep (?:it|this|that|(?:my|the) (?:satin )?(?:blindfold|vibrator)) (?:on|off|running|going|warm|clean|quiet|safe for|for (?:today|tonight|now|a while))\b/i
const unsure = /\b(?:no|nope|nah|not|never|maybe|perhaps|might|decline\w*|refus\w*|borrow\w*|lend\w*|loan\w*|just for|only for|for now|until|unless|rather not|just tonight|for tonight|for the night|for a while|safe for me|for me|just this once|for the weekend|temporarily|to borrow)\b|n't\b/i
const reversed = /\b(?:return(?:s|ed|ing)?|take\w* back|(?:give|gives|gave|hand\w*|pass\w*|take|takes|took|want)\b.{0,50}\bback|changed? (?:my|your|her|his|their) mind|never mind|nevermind|on second thought|hand it over|do not want|don\x27t want|keep it yourself)\b/i

// A selection can disambiguate "keep it", but cannot establish consent or ownership.
function supported(lines: readonly SceneLine[], item: Accessory, recipient: Character, offer: string, acceptance: string) {
  const key = charKeyOf(recipient.firstName, recipient.lastName)
  const start = lines.findIndex(line => line.speaker === READER_SPEAKER && plain(line.text) === offer)
  if (start < 0 || !permanent.test(offer) || temporary.test(offer) || unsure.test(offer) || unsure.test(acceptance)) return false
  const end = lines.findIndex((line, i) => i > start && plain(line.text) === acceptance &&
    (line.speaker === key || (line.speaker === '' && named(line.text, recipient.firstName))))
  if (end < 0 || lines.slice(start + 1, end).some(line => line.speaker === READER_SPEAKER)) return false
  if (!accepted.test(acceptance) && !(end === start + 1 && lines[end].speaker === key &&
    /^fine[.!]?$/i.test(acceptance) && names[item].test(offer) && !offer.includes('?'))) return false
  if (lines.slice(start + 1).some(line => line.speaker === key &&
    /\b(?:you (?:can )?keep it|keep yours|it(?:'s| is) yours\W+keep it)\b/i.test(plain(line.text)))) return false
  const evidence = offer + ' ' + acceptance
  if (accessories.some(other => other !== item && names[other].test(evidence))) return false
  if (!names[item].test(evidence)) {
    // A pronoun can refer to an accessory on the table, not to a new, unrelated gift.
    if (!/\b(?:keep (?:it|this|that)|it is yours|it's yours|you can have it|take it home)\b/i.test(offer)) return false
    const marks = stage.read().offers ?? []
    const possible = new Set<Accessory>()
    for (let i = start; i >= 0; i--) {
      const mentioned = accessories.filter(key => names[key].test(lines[i].text))
      for (const name of mentioned) possible.add(name)
      if (possible.size > 1) return false
    }
    for (const mark of marks) if (mark.at <= start) possible.add(mark.item)
    if (possible.size !== 1 || !possible.has(item)) return false
  }
  return !lines.slice(start).some(line => (!line.speaker || line.speaker === key || line.speaker === READER_SPEAKER) &&
    reversed.test(line.text) && (names[item].test(line.text) || /\b(?:it|this|that|toy|gift|mind|thought)\b/i.test(line.text)))
}

export function settleTransfers({ before, ledger, closingCast, consumeItem }: SlotSettled) {
  if (!consumeItem || !ledger || !(field in ledger) || !Array.isArray(ledger[field])) return
  const rows = ledger[field]
  const lines = [...before.sceneLog, ...before.pendingLines].filter(line => !line.status)
  const slot = before.date * 2 + before.time
  for (const item of accessories) {
    const candidates = rows.filter(row => row?.item === item)
    const row = candidates[0]
    if (!row || candidates.some(r => r.recipient !== row.recipient) ||
      typeof row.offer !== 'string' || typeof row.acceptance !== 'string') continue
    const cast = closingCast.filter(c => charKeyOf(c.firstName, c.lastName) === row.recipient)
    if (cast.length !== 1 || !plain(row.offer) || !plain(row.acceptance)) continue
    if (closingCast.some(other => other !== cast[0] && named(row.offer, other.firstName) && !named(row.offer, cast[0].firstName))) continue
    const state = relationships.read()
    if (state.gifts.some(g => g.term === state.term && g.slot === slot && g.item === item)) continue
    if (!supported(lines, item, cast[0], plain(row.offer), plain(row.acceptance))) continue
    // The kit commits the receipt only if it can remove one purchased copy.
    const gift = { item, to: cast[0].charId, term: state.term, slot, season: before.calendar.season }
    consumeItem(item, { ...state, gifts: [...state.gifts, gift] })
  }
}

export function giftLine(npc: Character, query: string) {
  if (!related(query)) return ''
  const gifts = relationships.read().gifts.filter(g => g.to === npc.charId)
  const owned = accessories.filter(item => gifts.some(g => g.item === item))
  return owned.length ? `${npc.firstName} owns the ${owned.join(' and ')} the reader gave them. Don't assume they brought it.` : ''
}

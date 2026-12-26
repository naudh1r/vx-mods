import { character, characterInfo, scene, type ModHooks, type RequestSpots } from '@vx/modkit/renderer'
import { charKeyOf, type Character, type CharInfo, type StructuredRequest } from '@vx/modkit/shared'
import { changePreference, currentPreference, labels, valid } from './preferences'

export function involved(info?: CharInfo): boolean {
  const flags = info?.flags
  return !!(flags?.isLover || flags?.hasCrush || flags?.benefits)
}

const topic = /\b(?:condoms?|birth[ -]?control|pills?|contracepti(?:on|ves?)|protection|unprotected|safe[r]? sex|raw|rubbers?|iud)\b/i
const temporary = /\b(?:just (?:for )?(?:tonight|today|this time|this once)|(?:tonight|today|this time) only|one[- ]time|for now|maybe|not sure)\b/i
const field = 'privateAffairsPreferenceChange'

function ask(request: StructuredRequest, npc: Character, source: string): StructuredRequest {
  const schema = request.schema.schema
  const { properties, required } = schema
  if (!properties || typeof properties !== 'object' || field in properties || !Array.isArray(required)) return request
  const decision = {
    type: 'object', additionalProperties: false, required: ['choice', 'quote'],
    properties: {
      choice: { type: 'string', enum: ['none', ...Object.keys(labels)] },
      quote: { type: 'string' }
    }
  }
  const instruction = [
    `For ${field}, default to choice "none" and empty quote. Current protection preference: ${labels[currentPreference(npc)]}.`,
    `Only report a different choice if ${npc.firstName} explicitly and freely adopts it going forward with the reader in ${source}. Copy one complete supporting NPC line verbatim into quote.`,
    'Ignore player claims, pressure, hypotheticals, uncertainty, refusals, one-time exceptions and actual use alone. Do not prompt a discussion.'
  ].join(' ')
  return {
    ...request,
    user: request.user + '\n\n' + instruction,
    schema: { ...request.schema, schema: {
      ...schema, properties: { ...properties, [field]: decision }, required: [...required, field]
    } }
  }
}

export function dmRequest(request: StructuredRequest, { character, info, newMessage }: RequestSpots['dm']) {
  if (!involved(info)) return request
  // Only the visible thread in this request, including on a regenerated turn.
  const history = request.user.split("RECENT MESSAGES\n'''\n")[1]?.split("\n'''")[0] ?? ''
  const recent = history.split('\n').filter(line => line && !line.startsWith('[') && !line.startsWith('SYSTEM:'))
    .slice(-6).map(line => line.replace(/^[^:]+: /, '')).join('\n')
  return topic.test(newMessage) || topic.test(recent)
    ? ask(request, character, 'the new reply only') : request
}

export function ledgerRequest(request: StructuredRequest, { charKeys, state }: RequestSpots['ledger']) {
  if (charKeys.length !== 1) return request
  // Check the transcript actually sent, excluding lore, schedules and other prompt text.
  const transcript = request.user.split("SCENE SO FAR\n'''\n")[1]?.split("\n'''")[0]
  if (!transcript || !topic.test(transcript)) return request
  const view = scene()
  if (!view || view.created || view.replay || view.cast.length !== 1) return request
  const npc = character(view.cast[0])
  if (!npc || charKeyOf(npc.firstName, npc.lastName) !== charKeys[0] || !involved(state.charInfo[npc.charId])) return request
  return ask(request, npc, 'SCENE SO FAR')
}

function applyDecision(npc: Character, response: object, lines: readonly string[]) {
  if (!(field in response)) return
  const value = response[field]
  if (!value || typeof value !== 'object' || !('choice' in value) || !valid(value.choice)
    || !('quote' in value) || typeof value.quote !== 'string') return
  const quote = value.quote.trim()
  if (!quote || temporary.test(quote) || currentPreference(npc) === value.choice) return
  if (!lines.some(line => typeof line === 'string' && line.trim() === quote)) return
  changePreference(npc.charId, value.choice)
}

export const afterDmReply: ModHooks['afterDmReply'] = ({ character, charId, reply }) => {
  if (character.charId === charId && involved(characterInfo(charId)) && Array.isArray(reply.messages)) {
    applyDecision(character, reply, reply.messages)
  }
}

export const slotSettled: ModHooks['slotSettled'] = ({ before, ledger, closingCast, lateNight }) => {
  if (lateNight || !ledger || closingCast.length !== 1) return
  const npc = closingCast[0]
  if (!involved(before.charInfo[npc.charId])) return
  const key = charKeyOf(npc.firstName, npc.lastName)
  const lines = [...before.sceneLog, ...before.pendingLines].filter(line => line.speaker === key)
  applyDecision(npc, ledger, lines.map(line => line.text))
}

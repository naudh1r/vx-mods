import { settleVisit } from './clinic'
import { settleChances, slotOf } from './conception'
import { introduce } from './StudentHealth'
import { classify, partnersIn, sceneLines, settle } from './encounters'
import { advancePills, initializePills, pillField, pillTopic, recordPills } from './pills'
import { cycleField, cycleContext, cycleTopic, npcCycle } from './cycle'
import { askExpecting, expecting, expectingLines, recordExpecting, settleHushed, shownCycle } from './expecting'
import { character, characterInfo, clock, formatNumericGameDate, scene, type ModHooks, type RequestSpots } from '@vx/modkit/renderer'
import { genderOf, charKeyOf, type Character, type CharInfo, type StructuredRequest } from '@vx/modkit/shared'
import { initializeCycle, disclose, currentPreference, labels, relationships, valid } from './preferences'

export function involved(info?: CharInfo): boolean {
  const flags = info?.flags
  return !!(flags?.isLover || flags?.hasCrush || flags?.benefits || flags?.hadSex)
}

const topic = /\b(?:condoms?|birth[ -]?control|pills?|contracepti(?:on|ves?)|protection|unprotected|safe[r]? sex|raw|rubbers?|iud)\b/i
// The scene builder supplies the action, summary and recent dialogue before milestones settle.
export const intimate = /\b(?:condoms?|birth[ -]?control|contracepti(?:on|ves?)|sex|intercourse|make love|making love|sleep together|hook(?:ing)? up|undress(?:ing)?|unprotected|use protection|what about protection)\b/i
const temporary = /\b(?:just (?:for )?(?:tonight|today|this time|this once)|(?:tonight|today|this time) only|one[- ]time|for now|maybe|not sure)\b/i
const field = 'privateAffairsPreferenceChange'

function askCycle(request: StructuredRequest, npc: Character, info: CharInfo | undefined, date: number, dm: boolean) {
  const cycle = shownCycle(npc, info, date)
  const stage = expecting(npc.charId, date)?.stage
  if (!cycle || !info?.flags.hadSex || stage === 'knows' || stage === 'told') return request
  const shared = relationships.read().sharedCycles[npc.charId] === true
  // Her worry has a line of its own, which says how late she is.
  const context = dm && stage !== 'worried'
    ? cycleContext(npc, cycle)
    : ''
  if (shared) return context ? { ...request, user: request.user + '\n' + context } : request
  const schema = request.schema.schema
  const { properties, required } = schema
  if (!properties || typeof properties !== 'object' || cycleField in properties || !Array.isArray(required)) return request
  const rule = `For ${cycleField}, return true if, in ${dm ? 'RECENT MESSAGES or her new reply' : 'SCENE SO FAR'}, ${npc.firstName} has told the reader where she is in her own cycle, or agreed to share it with them. A plain yes to a direct question counts, and so does putting it in her own words. Refusing, dodging, joking, guessing or the reader saying it for her does not. Otherwise return false.`
  return {
    ...request,
    user: [request.user, context, rule].filter(Boolean).join('\n'),
    schema: { ...request.schema, schema: {
      ...schema, properties: { ...properties, [cycleField]: { type: 'boolean' } }, required: [...required, cycleField]
    } }
  }
}

function recordSharing(npc: Character, response: object, lines: readonly string[]) {
  if (!(cycleField in response) || response[cycleField] !== true || !lines.length) return
  const info = characterInfo(npc.charId)
  const state = relationships.read()
  if (!info?.flags.hadSex || !npcCycle(npc, info, 0) || state.sharedCycles[npc.charId] === true) return
  relationships.set({ ...state, sharedCycles: { ...state.sharedCycles, [npc.charId]: true } })
}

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
    `Report the current choice if ${npc.firstName} explicitly discloses it, or a new choice only if ${npc.firstName} explicitly and freely adopts it going forward with the reader in ${source}. Copy one complete supporting NPC line verbatim into quote.`,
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

function askPills(request: StructuredRequest, npc: Character, source: string) {
  if (genderOf(npc) !== 'female') return request
  const schema = request.schema.schema
  const { properties, required } = schema
  if (!properties || typeof properties !== 'object' || pillField in properties || !Array.isArray(required)) return request
  const decision = {
    type: 'object', additionalProperties: false, required: ['action', 'quote'],
    properties: {
      action: { type: 'string', enum: ['none', 'active', 'inactive', 'start', 'stop'] },
      quote: { type: 'string' }
    }
  }
  const rule = `For ${pillField}, default to none and empty quote. Only use ${npc.firstName}'s own explicit statement in ${source}. Report active/inactive for disclosure of current pill use, start/stop only for her own definite action taking effect now. Ignore intentions, pressure, preferences, requests and emergency pills. Copy one complete supporting line verbatim.`
  return { ...request, user: request.user + '\n' + rule, schema: { ...request.schema, schema: {
    ...schema, properties: { ...properties, [pillField]: decision }, required: [...required, pillField]
  } } }
}

export function dmRequest(request: StructuredRequest, { character, info, newMessage, state }: RequestSpots['dm']) {
  if (!involved(info)) return request
  // Only the visible thread in this request, including on a regenerated turn.
  const history = request.user.split("RECENT MESSAGES\n'''\n")[1]?.split("\n'''")[0] ?? ''
  const said = history.split('\n').filter(line => line && !line.startsWith('[') && !line.startsWith('SYSTEM:'))
    .map(line => line.replace(/^[^:]+: /, ''))
  const recent = said.slice(-6).join('\n')
  // Further back than the rest, as one reply can run to several bubbles.
  if (cycleTopic.test(newMessage) || cycleTopic.test(said.slice(-12).join('\n'))) {
    request = askCycle(request, character, info, state.date, true)
  }
  if (pillTopic.test(newMessage) || pillTopic.test(recent)) request = askPills(request, character, 'the new reply')
  const lately = `${said.slice(-12).join('\n')}\n${newMessage}`
  const lines = expectingLines(character, info, state.date, lately, 'dm')
  if (lines.length) request = { ...request, user: [request.user, ...lines].join('\n') }
  request = askExpecting(request, character, info, state.date, lately, { slot: slotOf(state.date, state.time) })
  return topic.test(newMessage) || topic.test(recent)
    ? ask(request, character, 'the new reply only') : request
}

export function ledgerRequest(request: StructuredRequest, { charKeys, state }: RequestSpots['ledger']) {
  const view = scene()
  if (!view || view.created || view.replay) return request
  request = classify(request, charKeys)
  if (charKeys.length !== 1) return request
  // Check the transcript actually sent, excluding lore, schedules and other prompt text.
  const transcript = request.user.split("SCENE SO FAR\n'''\n")[1]?.split("\n'''")[0]
  if (!transcript || view.cast.length !== 1) return request
  const npc = character(view.cast[0])
  if (!npc || charKeyOf(npc.firstName, npc.lastName) !== charKeys[0]) return request
  request = askExpecting(request, npc, state.charInfo[npc.charId], state.date, transcript)
  if ((!topic.test(transcript) && !cycleTopic.test(transcript)) || (!involved(state.charInfo[npc.charId]) && !intimate.test(transcript))) return request
  if (cycleTopic.test(transcript)) request = askCycle(request, npc, state.charInfo[npc.charId], state.date, false)
  if (pillTopic.test(transcript)) request = askPills(request, npc, 'SCENE SO FAR')
  return topic.test(transcript) ? ask(request, npc, 'SCENE SO FAR') : request
}

function applyDecision(npc: Character, response: object, lines: readonly string[]) {
  recordSharing(npc, response, lines)
  recordPills(npc, response, lines)
  if (!(field in response)) return
  const value = response[field]
  if (!value || typeof value !== 'object' || !('choice' in value) || !valid(value.choice)
    || !('quote' in value) || typeof value.quote !== 'string') return
  const quote = value.quote.trim()
  if (!quote || temporary.test(quote)) return
  if (!lines.some(line => typeof line === 'string' && line.trim() === quote)) return
  disclose(npc, value.choice)
}

export const afterDmReply: ModHooks['afterDmReply'] = ({ character, charId, reply }) => {
  if (character.charId === charId && involved(characterInfo(charId)) && Array.isArray(reply.messages)) {
    applyDecision(character, reply, reply.messages)
    const now = clock()
    if (now) recordExpecting(character, reply, now, true)
  }
}

export const slotSettled: ModHooks['slotSettled'] = ctx => {
  const { before, ledger, closingCast, lateNight } = ctx
  initializeCycle()
  initializePills()
  settleHushed(slotOf(before.date, before.time))
  if (lateNight || before.replaying || before.createdScene) return
  if (before.time === 1) introduce(before.playerFirstName)
  settleChances(ctx)
  settleVisit(ctx)
  if (!ledger || !closingCast.length) return advancePills(ctx)
  // Core applies the ledger before this hook. Only record dates for named participants.
  const participants = partnersIn(ledger)
  if (participants.size || 'privateAffairsItems' in ledger) settle(ctx, participants)
  if (participants.size) {
    const state = relationships.read()
    const last = { ...state.last }
    for (const member of closingCast) {
      if (participants.has(charKeyOf(member.firstName, member.lastName)) && characterInfo(member.charId)?.flags.hadSex) {
        last[member.charId] = formatNumericGameDate(before.date, before.calendar.season)
      }
    }
    relationships.set({ ...state, last })
  }
  advancePills(ctx)
  if (closingCast.length !== 1) return
  const npc = closingCast[0]
  const key = charKeyOf(npc.firstName, npc.lastName)
  recordExpecting(npc, ledger, { date: before.date, time: before.time, season: before.calendar.season })
  const transcript = sceneLines(before)
  if (!involved(before.charInfo[npc.charId]) && !involved(characterInfo(npc.charId))
    && !transcript.some(line => intimate.test(line.text))) return
  const lines = transcript.filter(line => line.speaker === key)
  applyDecision(npc, ledger, lines.map(line => line.text))
}

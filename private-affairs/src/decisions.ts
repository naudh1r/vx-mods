import { askTransfers, settleTransfers } from './transfers'
import { visibleText } from './prompt'
import { settleAway } from './away'
import { babyLines, settleBirths } from './birth'
import { settleCheckUps } from './checkups'
import { confronted, settleFallout, settleTalk, talkedOut } from './fallout'
import { settleHearings } from './hearing'
import { settleSexes } from './sex'
import { keepSaturday } from './saturdays'
import { atHearing, stage } from './stage'
import { settleVisit } from './clinic'
import { settleHonest } from './proof'
import { settleSample } from './sample'
import { settleChances, slotOf } from './conception'
import { applyFamily, askFamily, familyLines, familySaid, settleFamily } from './family'
import { askPromise, settlePromise, applyVow, askVow, settleKin, vowLines, vowSaid } from './kin'
import { waiting } from './saturdays'
import { applyCouple, carriesAnothers, coupleOf, coupleSaid, doubtSaid, settleCouples } from './couples'
import { applyDecisions, askDecisions, askGroup, decideField, checkIn, decisionSaid, groupTold, keepRegister, newsField, readerLines, settleDecisions } from './decide'
import { airRumors, applyRumors, askRumors, heardLines, rumorsSaid, spreadRumors } from './rumors'
import { settleShown } from './Items'
import { settleCases } from './letters'
import { introduce } from './StudentHealth'
import { classify, sceneLines, settle } from './encounters'
import { askPartners, partnersIn, settlePartners } from './partners'
import { advancePills, initializePills, npcPills, pillField, pillsSaid, pillTopic, turned } from './pills'
import { noteScene } from './feed'
import { fits, reasonKeys, turnOf, whyLine, whyRule, whySaid } from './pillReasons'
import { cycleField, cycleContext, cycleTopic, npcCycle } from './cycle'
import { applyExpecting, askExpecting, expecting, expectingLines, expectingSaid, forgetTexting, shownCycle, stillSaid } from './expecting'
import { character, characterInfo, clock, conversation, currentRun, formatNumericGameDate, saveChanges, scene, subscribeConversation, type ModHooks, type RequestSpots, type SlotSettled } from '@vx/modkit/renderer'
import { genderOf, charKeyOf, type Character, type CharInfo, type StructuredRequest } from '@vx/modkit/shared'
import { id } from './mod'
import { initializeCycle, disclose, currentPreference, labels, relationships, valid, type Effects, type Preference, type Rewrite } from './preferences'

export function involved(info?: CharInfo): boolean {
  const flags = info?.flags
  return !!(flags?.isLover || flags?.hasCrush || flags?.benefits || flags?.hadSex)
}

const topic = /\b(?:condoms?|birth[ -]?control|pills?|contracepti(?:on|ves?)|protection|unprotected|safe[r]? sex|raw|rubbers?|iud)\b/i
// The scene builder supplies the action, summary and recent dialogue before milestones settle.
export const intimate = /\b(?:condoms?|birth[ -]?control|contracepti(?:on|ves?)|sex|intercourse|fuck(?:s|ing)? (?:her|him|me)|cum(?:s|ming)?(?! laude)|creampie|bareback|make love|making love|sleep together|hook(?:ing)? up|undress(?:ing)?|unprotected|use protection|what about protection)\b/i

const periodCue = /\b(?:periods?|menstrua\w*|time of the month|cramps?|cramping|tampons?|sanitary pads?|stay(?:ing)? (?:over|the night)|sleep(?:ing)? over|spend(?:ing)? the night|overnight together|sleepover|intimacy|intimate|have protection)\b/i

/** Only private context for the current reply. No disclosure or product use is inferred. */
export function periodLine(npc: Character, info: CharInfo | undefined, date: number, text: string, group = false, physical = false): string {
  if (!physical && !intimate.test(text) && !periodCue.test(text)) return ''
  const state = relationships.read()
  if (Object.hasOwn(state.pregnancies, npc.charId) || carriesAnothers(npc.charId, state)) return ''
  const cycle = shownCycle(npc, info, date, state)
  if (!cycle || cycle.late !== undefined || cycle.phase !== 'Menstruation') return ''
  return `Private to ${npc.firstName}: she's on her period today. ${group
    ? 'Keep it private in company. Others cannot tell.'
    : 'Let her decide whether to mention it or adjust plans. Assume no particular product.'}`
}

const temporary = /\b(?:just (?:for )?(?:tonight|today|this time|this once)|(?:tonight|today|this time) only|one[- ]time|for now|maybe|not sure)\b/i
const field = 'privateAffairsPreferenceChange'

/** A new inquiry must not expose an unshared overdue period. */
export function cycleForQuestion(npc: Character, info: CharInfo | undefined, date: number) {
  const cycle = shownCycle(npc, info, date)
  if (cycle?.late !== undefined && !info?.flags.hadSex && !relationships.read().sharedCycles[npc.charId]) return
  return cycle
}

function askCycle(request: StructuredRequest, npc: Character, info: CharInfo | undefined, date: number, dm: boolean) {
  const cycle = cycleForQuestion(npc, info, date)
  const stage = expecting(npc.charId, date)?.stage
  if (!cycle || stage === 'knows' || stage === 'told') return request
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

function cycleSaid(npc: Character, response: object, lines: readonly string[]): boolean {
  return cycleField in response && response[cycleField] === true && lines.length > 0
    && !!npcCycle(npc, characterInfo(npc.charId), 0)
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
    `Return the current choice if, in ${source}, ${npc.firstName} has told the reader it is what they prefer, in whatever words. Return a new choice only if ${npc.firstName} explicitly and freely adopts it going forward with the reader in ${source}, and then copy one complete NPC line saying so verbatim into quote.`,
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
    type: 'object', additionalProperties: false, required: ['action', 'quote', 'reason'],
    properties: {
      action: { type: 'string', enum: ['none', 'told', 'start', 'stop'] },
      quote: { type: 'string' },
      reason: { type: 'string', enum: ['none', ...reasonKeys] }
    }
  }
  const rule = `For ${pillField}, default to none and empty quote. Return told if, in ${source}, ${npc.firstName} has told the reader whether she takes birth control pills. A plain yes or no to a direct question counts, and so does putting it in her own words. Refusing, dodging, joking, guessing, emergency pills or the reader saying it for her does not. Return start or stop only for her own definite decision that holds from now on, a plain promise to do so included, never a maybe, a condition or a later day. For any of the three, copy the one complete line of hers that says so verbatim into quote. ${whyRule}`
  return { ...request, user: request.user + '\n' + rule, schema: { ...request.schema, schema: {
    ...schema, properties: { ...properties, [pillField]: decision }, required: [...required, pillField]
  } } }
}

export function dmRequest(request: StructuredRequest, { character, info, newMessage, state }: RequestSpots['dm']) {
  const slot = { slot: slotOf(state.date, state.time) }
  // Only the visible thread in this request, including on a regenerated turn.
  const history = visibleText(request.user, 'RECENT MESSAGES')
  const texts = history.split('\n').filter(line => line && !line.startsWith('[') && !line.startsWith('SYSTEM:'))
    .map(line => line.replace(/^[^:]+: /, ''))
  const recent = texts.slice(-6).join('\n')
  const lately = `${texts.slice(-12).join('\n')}\n${newMessage}`
  const baby = babyLines(character, state.date, state.time, 'dm', lately)
  if (baby.length) request = { ...request, user: [request.user, ...baby].join('\n') }
  const own = readerLines(character, state.date, lately, 'dm')
  if (own.length) request = { ...request, user: [request.user, ...own].join('\n') }
  const heard = heardLines(character, [], state.date, lately, 'dm')
  if (heard.length) request = { ...request, user: [request.user, ...heard].join('\n') }
  request = askVow(askRumors(askDecisions(request, character, state.date, lately, slot), [character], lately, true), character, state.date, lately, true)
  request = askFamily(request, character, state.date, lately, true)
  const vow = [...vowLines(character, state.date, lately), ...familyLines(character, state.date, lately)]
  if (vow.length) request = { ...request, user: [request.user, ...vow].join('\n') }
  if (cycleTopic.test(lately)) {
    request = askCycle(request, character, info, state.date, true)
  } else {
    const period = periodLine(character, info, state.date, recent + '\n' + newMessage)
    if (period) request = { ...request, user: request.user + '\n' + period }
  }
  if (!involved(info)) return request
  // Regeneration builds the request before rolling back the previous decision.
  const saved = relationships.read()
  const undo = saved.rewrites[character.charId]
  const changedPills = undo && undo.pills !== saved.pills[character.charId]
  if (pillTopic.test(newMessage) || pillTopic.test(recent) || changedPills || turnOf(character, info, state.date)) request = askPills({ ...request, user: [request.user, ...whyLine(character)].join('\n') }, character, 'the new reply')
  const lines = expectingLines(character, info, state.date, lately, 'dm')
  if (lines.length) request = { ...request, user: [request.user, ...lines].join('\n') }
  request = askExpecting(request, character, info, state.date, lately, slot)
  return topic.test(newMessage) || topic.test(recent)
    ? ask(request, character, 'the new reply only') : request
}

export function ledgerRequest(request: StructuredRequest, { charKeys, state }: RequestSpots['ledger']) {
  const view = scene()
  if (!view || view.created || view.replay || atHearing()) return request
  const { dinner, birth, dna } = stage.read()
  if (!dinner && !birth && !dna) request = classify(request, charKeys)
  // Check the transcript actually sent, excluding lore, schedules and other prompt text.
  const transcript = visibleText(request.user, 'SCENE SO FAR')
  if (!transcript) return request
  if (!dinner && !birth && !dna) request = askTransfers(request, charKeys, state.itemCounts, transcript)
  const cast = view.cast.flatMap(charId => character(charId) ?? [])
  if (charKeys.length > 1) return askPartners(askRumors(askGroup(askPromise(request, cast, transcript), cast, transcript), cast, transcript), cast, transcript)
  if (charKeys.length !== 1 || view.cast.length !== 1) return request
  const npc = character(view.cast[0])
  if (!npc || charKeyOf(npc.firstName, npc.lastName) !== charKeys[0]) return request
  request = askRumors(askDecisions(askExpecting(request, npc, state.charInfo[npc.charId], state.date, transcript), npc, state.date, transcript), [npc], transcript)
  request = askFamily(askVow(request, npc, state.date, transcript, false), npc, state.date, transcript, false)
  const discussingCycle = cycleTopic.test(transcript)
  if (discussingCycle) request = askCycle(request, npc, state.charInfo[npc.charId], state.date, false)
  if ((!topic.test(transcript) && !discussingCycle) || (!involved(state.charInfo[npc.charId]) && !intimate.test(transcript))) return request
  if (pillTopic.test(transcript)) request = askPills(request, npc, 'SCENE SO FAR')
  return topic.test(transcript) ? ask(request, npc, 'SCENE SO FAR') : request
}

function choiceSaid(npc: Character, response: object, lines: readonly string[]): Preference | undefined {
  if (!(field in response)) return undefined
  const value = response[field]
  if (!value || typeof value !== 'object' || !('choice' in value) || !valid(value.choice) || !lines.length) return undefined
  // What already holds needs no more than the model's word that it was told. A change takes theirs.
  if (value.choice === currentPreference(npc)) return value.choice
  const quote = 'quote' in value && typeof value.quote === 'string' ? value.quote.trim() : ''
  if (!quote || temporary.test(quote) || !lines.some(line => typeof line === 'string' && line.includes(quote))) return undefined
  return value.choice
}

/** Disclosures allowed without involvement, including her own shared cycle. */
const own = ({ cycle, readerTold, readerOver, others, how, fathers, talked, couple, dna, he, of }: Effects): Effects =>
  ({ ...(cycle ? { cycle } : {}), ...(of ? { of } : {}), ...(dna ? { dna } : {}), ...(he ? { he } : {}), ...(couple ? { couple } : {}), ...(talked ? { talked } : {}), ...(readerTold ? { readerTold } : {}), ...(readerOver ? { readerOver } : {}), ...(others ? { others } : {}), ...(how ? { how } : {}), ...(fathers ? { fathers } : {}) })

/** Everything a reply of hers let the reader know, filed nowhere yet. */
function said(npc: Character, response: object, lines: readonly string[], date: number): Effects {
  const pills = pillsSaid(npc, response, lines)
  const why = whySaid(response, lines)
  const choice = choiceSaid(npc, response, lines)
  const { told, check } = expectingSaid(npc, response, date)
  const theirs = coupleSaid(npc, response, date)
  const about = doubtSaid(npc, response, date)
  const of = theirs || about.dna || about.he ? coupleOf(npc.charId, date) : undefined
  const talked = talkedOut(response) ? { talked: true as const } : {}
  const settled = { ...decisionSaid(npc, response, date, told === true), ...rumorsSaid(npc, response), ...(theirs ? { couple: theirs } : {}), ...about, ...(of ? { of } : {}), ...vowSaid(npc, response, date), ...familySaid(npc, response) }
  const cycle = cycleSaid(npc, response, lines) ? { cycle: true as const } : {}
  if (!involved(characterInfo(npc.charId))) return own({ ...settled, ...cycle, ...talked })
  return {
    ...cycle, ...(pills === undefined ? {} : { pills }), ...(why ? { pillsWhy: why } : {}),
    ...(choice ? { choice } : {}), ...(told ? { told } : {}), ...(check === undefined ? {} : { check }), ...talked, ...settled
  }
}

function apply(npc: Character, effects: Effects, date: string, today: number) {
  const { charId } = npc
  const { cycle, pills, pillsWhy, choice } = effects
  if (cycle || pills !== undefined || pillsWhy) {
    const state = relationships.read()
    const was = npcPills(npc)
    const changed = pills !== undefined && pills !== was
    // A reason she gave for what she did before says nothing of what she does now.
    const { [charId]: _why, ...whys } = state.pillsWhy
    relationships.set({ ...state,
      ...(cycle ? { sharedCycles: { ...state.sharedCycles, [charId]: true } } : {}),
      ...(pills === undefined ? {} : { pills: { ...state.pills, [charId]: pills }, sharedPills: { ...state.sharedPills, [charId]: true } }),
      ...(changed ? { pillsFrom: turned(state, charId, was, today) } : {}),
      ...(changed || pillsWhy ? { pillsSaid: { ...state.pillsSaid, [charId]: today }, pillsWhy: pillsWhy && fits(pillsWhy, pills ?? was) ? { ...whys, [charId]: pillsWhy } : changed ? whys : state.pillsWhy } : {}) })
  }
  if (choice) disclose(npc, choice)
  if (effects.talked) settleTalk(charId)
  applyCouple(charId, effects, today)
  applyVow(charId, effects, today)
  applyFamily(charId, effects, today)
  applyExpecting(charId, effects, date, today)
  applyDecisions(charId, effects, date, today)
  applyRumors(charId, effects, today)
}

// What a reply may have let the reader know of her for good, which writing it again takes back.
const lasting = ['pills', 'pillsFrom', 'pillsSaid', 'pillsWhy', 'sharedPills', 'sharedCycles', 'overrides', 'disclosed', 'checkups', 'blamed', 'vows', 'partings', 'families'] as const
function snapshot(charId: string): Omit<Rewrite, 'to'> {
  const state = relationships.read()
  return Object.fromEntries(lasting.flatMap(key => Object.hasOwn(state[key], charId) ? [[key, state[key][charId]]] : []))
}
function restore(charId: string, undo: Rewrite) {
  const state = relationships.read()
  const next = Object.fromEntries(lasting.map(key => {
    const { [charId]: _now, ...rest } = state[key] as Record<string, unknown>
    // What her family is like is decided once, so only what the reply said of the dinner goes with it.
    if (key === 'families' && undo.families === undefined && Object.hasOwn(state.families, charId)) {
      const { no: _no, ...family } = state.families[charId]
      return [key, { ...rest, [charId]: family }]
    }
    return [key, undo[key] === undefined ? rest : { ...rest, [charId]: undo[key] }]
  }))
  relationships.set({ ...state, ...next })
  // What another conversation has settled of the same couple since stands.
  const { her = '', was, left } = undo.couple ?? {}
  const now = relationships.read().couples[her] as Record<string, unknown> | undefined
  if (!was || !left || now?.mark !== was.mark) return
  const back = { ...now }
  for (const key of new Set([...Object.keys(was), ...Object.keys(left)]) as Set<keyof typeof was>) {
    if (JSON.stringify(now[key]) !== JSON.stringify(left[key])) continue
    if (was[key] === undefined) delete back[key]
    else back[key] = was[key]
  }
  relationships.set({ ...relationships.read(), couples: { ...relationships.read().couples, [her]: back as typeof was } })
}

export const afterDmReply: ModHooks['afterDmReply'] = ({ character: npc, charId, reply }) => {
  if (npc.charId !== charId || !Array.isArray(reply.messages)) return
  const now = clock()
  if (!now) return
  const before = relationships.read()
  const slot = slotOf(now.date, now.time)
  const date = formatNumericGameDate(now.date, now.season)
  const thread = conversation(charId)
  const hold = thread?.heldReply
  const shows = hold && !hold.opened && hold.messageIds.length ? slotOf(hold.until.date, hold.until.time) : slot
  if (hold && shows > slot) {
    // Hidden until then, and gone for good if they meet first or he writes again.
    const effects = said(npc, reply, reply.messages, now.date)
    const { [charId]: _was, ...held } = before.held
    if (Object.keys(effects).length) held[charId] = { ids: [...hold.messageIds], shows, date, effects }
    relationships.set({ ...before, held })
    if (effects.cycle) watchCycle(charId)
    return
  }
  // Only a reply can be written again, so a text she sent unasked neither marks one nor takes one back.
  const asked = thread?.messages.findLast(message => message.sender === 'player')?.id
  const answers = [undefined, asked].includes(thread?.messages.at(-1)?.exReplyTo) ? asked : undefined
  // First, so what the new reply says is not judged by the one it replaces.
  const undo = before.rewrites[charId]
  if (undo && answers && undo.to === answers) restore(charId, undo)
  const effects = said(npc, reply, reply.messages, now.date)
  // A slow reply can land after the clock advanced but before the phone opened.
  if (effects.cycle && hold && !hold.opened && hold.messageIds.length) {
    const state = relationships.read()
    relationships.set({ ...state, held: { ...state.held, [charId]: { ids: [...hold.messageIds], shows, date, effects: { cycle: true } } } })
    watchCycle(charId)
    delete effects.cycle
  }
  const fresh = Object.hasOwn(before.fresh, charId) ? before.fresh[charId] : undefined
  if (expectingSaid(npc, reply, now.date).told === false && fresh && !fresh.kind && answers && fresh.to === answers && Object.hasOwn(before.told, charId)) {
    // The reply that told him was written again without it.
    const { [charId]: _told, ...told } = before.told
    const { [charId]: _fresh, ...rest } = before.fresh
    relationships.set({ ...relationships.read(), told, fresh: rest })
  }
  if (fresh?.kind && fresh.to === answers) {
    // Likewise a decision, which the new reply may make another way, and word of one.
    const state = relationships.read()
    const { [charId]: own, ...decisions } = state.decisions
    if (fresh.kind === 'decided' && decideField in reply && own) {
      relationships.set({ ...state, decisions: fresh.was ? { ...decisions, [charId]: fresh.was } : decisions })
    } else if (fresh.kind === 'news' && newsField in reply && (reply as unknown as Record<string, unknown>)[newsField] === false) {
      if (Object.hasOwn(state.endings, charId)) relationships.set({ ...state, endings: { ...state.endings, [charId]: { ...state.endings[charId], known: false } } })
      else if (own) relationships.set({ ...state, decisions: { ...state.decisions, [charId]: { ...own, known: false } } })
    }
  }
  const was = relationships.read().decisions[charId]
  const standing = snapshot(charId)
  const her = effects.of?.her ?? ''
  const theirs = relationships.read().couples[her]
  apply(npc, effects, date, now.date)
  if (answers) {
    const { [charId]: _undo, ...rewrites } = relationships.read().rewrites
    const left = relationships.read().couples[her]
    const couple = theirs && left && left !== theirs ? { couple: { her, was: theirs, left } } : {}
    const changed = 'couple' in couple || JSON.stringify(snapshot(charId)) !== JSON.stringify(standing)
    if (changed || undo) relationships.set({ ...relationships.read(), rewrites: changed ? { ...rewrites, [charId]: { ...standing, ...couple, to: answers } } : rewrites })
  }
  const news = effects.told && !Object.hasOwn(before.told, charId)
  if (answers && (news || effects.decision || effects.news)) {
    const state = relationships.read()
    relationships.set({ ...state, fresh: { ...state.fresh, [charId]: { slot, to: answers,
      ...(news ? {} : effects.decision ? { kind: 'decided', ...(was ? { was } : {}) } : { kind: 'news' }) } } })
  }
  // A rewritten reply is saved before this runs.
  if (relationships.read() !== before && thread?.messages.at(-1)?.exReplyTo) void saveChanges(id, { run: currentRun() })
}

// The boundary save is written before the phone opens, sometimes a whole night earlier.
const watching = new Map<string, () => void>()

function watchCycle(charId: string) {
  watching.get(charId)?.()
  const run = currentRun()
  const check = () => {
    const state = relationships.read()
    const entry = state.held[charId]
    const hold = conversation(charId)?.heldReply
    const pending = currentRun() === run && entry?.effects.cycle
    if (pending && hold && !hold.opened && stillSaid(charId, entry.ids)) return
    watching.get(charId)?.()
    watching.delete(charId)
    if (!pending || !stillSaid(charId, entry.ids)) return
    const { [charId]: _, ...held } = state.held
    const { cycle, ...rest } = entry.effects
    if (Object.keys(rest).length) held[charId] = { ...entry, effects: rest }
    relationships.set({ ...state, held, sharedCycles: { ...state.sharedCycles, [charId]: true } })
  }
  watching.set(charId, subscribeConversation(charId, check))
  check()
}

export function resumeHeldCycles() {
  for (const stop of watching.values()) stop()
  watching.clear()
  for (const [key, entry] of Object.entries(relationships.read().held)) {
    if (entry.effects.cycle) watchCycle(key)
  }
}

/** Keep the cycle pending until delivery. Other effects retain their slot timing. */
function settleHeld(slot: number) {
  const state = relationships.read()
  const due = Object.entries(state.held).filter(([charId, { shows, ids }]) => shows <= slot + 1 || !stillSaid(charId, ids))
  if (!due.length) return
  const held = { ...state.held }
  for (const [charId, entry] of due) {
    if (entry.effects.cycle && stillSaid(charId, entry.ids)) held[charId] = { ...entry, effects: { cycle: true } }
    else delete held[charId]
  }
  relationships.set({ ...state, held })
  for (const [charId, { ids, date, effects: { cycle, ...effects } }] of due) {
    const npc = character(charId)
    if (npc && Object.keys(effects).length && stillSaid(charId, ids)) apply(npc, effects, date, Math.floor(slot / 2))
  }
}

/** An ending resumed from a save comes without its cast, and the saved scene's stands in for it. */
export function withCast<T extends Pick<SlotSettled, 'before' | 'closingCast'>>(ctx: T): T {
  if (ctx.closingCast.length || !ctx.before.cast.length) return ctx
  return { ...ctx, closingCast: ctx.before.cast.flatMap(charId => ctx.before.characters[charId] ?? []) }
}

export const slotSettled: ModHooks['slotSettled'] = settling => {
  const ctx = settling.lateNight ? settling : withCast(settling)
  const { before, lateNight } = ctx
  if (!lateNight && !before.replaying && !before.createdScene) noteScene(ctx)
  settleSlot(ctx)
  if (lateNight || before.replaying || before.createdScene) return
  // The reader's own graduation is the end of the eighth semester.
  if (before.semesterIndex === 7 && !relationships.read().finals) relationships.set({ ...relationships.read(), finals: true })
  settleHearings(ctx)
  settleSexes(ctx)
  settleBirths(ctx)
  const there = waiting(before.date).filter(charId => before.cast.includes(charId))
  settleAway(ctx)
  settleKin(ctx, there)
  settleFamily(ctx)
  keepSaturday(before.date + before.time, slotOf(before.date, before.time) + 1)
  settleFallout(ctx)
  // After what she said in the scene, which comes before anything she settles alone.
  settleDecisions(before.date, formatNumericGameDate(before.date, before.calendar.season), ctx.closingCast.length === 1 ? ctx.ledger : null)
  spreadRumors(ctx)
  settleCases(ctx)
  settleCheckUps(ctx)
  settlePartners(ctx)
  settleCouples(ctx)
}

function settleSlot(ctx: SlotSettled) {
  const { before, ledger, closingCast, lateNight } = ctx
  const label = formatNumericGameDate(before.date, before.calendar.season)
  initializeCycle()
  initializePills()
  // Before anything files, as the report went by what stood then.
  if (ledger) airRumors()
  settleHeld(slotOf(before.date, before.time))
  forgetTexting()
  if (Object.keys(relationships.read().rewrites).length) relationships.set({ ...relationships.read(), rewrites: {} })
  if (ledger && relationships.read().closing.length) relationships.set({ ...relationships.read(), closing: [] })
  if (lateNight || before.replaying || before.createdScene) return
  if (before.time === 1) introduce(before.playerFirstName)
  settleShown()
  settleChances(ctx)
  settleVisit(ctx)
  settleSample(ctx)
  settleHonest()
  keepRegister(before.date, before.time)
  checkIn(before.date, before.time)
  if (!ledger || !closingCast.length) return advancePills(ctx)
  // Core applies the ledger before this hook. Only record dates for named participants.
  settlePromise(ctx)
  settleTransfers(ctx)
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
  if (closingCast.length !== 1) {
    for (const { npc, effects } of groupTold(closingCast, ledger)) apply(npc, effects, label, before.date)
    for (const npc of closingCast) apply(npc, rumorsSaid(npc, ledger), label, before.date)
    return
  }
  const npc = closingCast[0]
  // Whoever was alone with the reader has said it there, or let it be.
  confronted(npc.charId)
  const key = charKeyOf(npc.firstName, npc.lastName)
  const transcript = sceneLines(before)
  const lines = transcript.filter(line => line.speaker === key)
  const effects = said(npc, ledger, lines.map(line => line.text), before.date)
  if (!involved(before.charInfo[npc.charId]) && !involved(characterInfo(npc.charId))
    && !transcript.some(line => intimate.test(line.text))) return apply(npc, own(effects), label, before.date)
  apply(npc, effects, label, before.date)
}

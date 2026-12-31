import { character, characterInfo, gameFacts, type ModHooks, type SlotReport } from '@vx/modkit/renderer'
import { charKeyOf, genderOf, readerGenderOf, seededRand, type SceneLine } from '@vx/modkit/shared'
import { daysAlong, reader, slotOf } from './conception'
import { foresee, sceneLines, type Reported } from './encounters'
import { decisionSaid, groupTold } from './decide'
import { expecting, toldField } from './expecting'
import { rumorsSaid, unaired } from './rumors'
import { coupleReport } from './couples'
import { partnerReport } from './partners'
import { familyReport } from './family'
import { kinReport } from './kin'
import { waiting } from './saturdays'
import { awayReport } from './away'
import { birthReport } from './birth'
import { checkUpReport } from './checkups'
import { sexReport } from './sex'
import { hearingReport } from './hearing'
import { id } from './mod'
import { wronged } from './named'
import { npcCovered, npcPills, pillsSaid, readerCovered, remaining } from './pills'
import { relationships } from './preferences'

/** Whose child campus takes it for, where that is not the reader. */
const blamed = (carrier: string) => { const him = wronged(carrier); return him && !relationships.read().rumors[carrier]?.named ? character(him)?.firstName : undefined }

type Tone = 'gain' | 'loss'

const pools = {
  hers: {
    off: [
      'You didn’t use a condom, and {name} isn’t on the pill. She could get pregnant...',
      'No condom, and {name} isn’t on the pill. She could get pregnant...',
      'You got carried away and skipped the condom. {name} isn’t on the pill, so she could get pregnant...'
    ],
    unknown: [
      'You didn’t use a condom, and you don’t know if {name} is on the pill...',
      'No condom this time, and {name} hasn’t said if she’s on the pill...',
      'You skipped the condom with {name}. It might be a good idea to ask if she’s on the pill...'
    ],
    on: [
      'You didn’t use a condom, but {name} is on the pill. You should be fine.',
      'No condom, but {name} is on the pill. Nothing to worry about.'
    ]
  },
  /** What she has only just started or stopped, or said in this very scene that she would. */
  change: {
    started: ['No condom, and {name} has only just started the pill. She could still get pregnant...'],
    stopped: ['No condom, but the pill still covered {name} this time. She has stopped taking it...']
  },
  yours: {
    off: [
      'You didn’t use a condom with {name}, and you’re not on the pill. You could get pregnant...',
      'No condom with {name}, and no pill. You could get pregnant...',
      'You got carried away with {name} and skipped the condom. Emergency contraception works best within a day...'
    ],
    lapsed: [
      'You didn’t use a condom with {name}, and your last pack of pills ran out. You could get pregnant...'
    ],
    started: ['No condom with {name}, and you’ve only just started the pill. You could still get pregnant...'],
    stopped: ['No condom with {name}, but the pill still covered you this time. It won’t for long...'],
    on: [
      'You didn’t use a condom with {name}, but you’re on the pill. You should be fine.',
      'No condom with {name}, but you’re on the pill. Nothing to worry about.'
    ]
  },
  out: {
    off: ['You pulled out in time, but {name} isn’t on the pill. She could still get pregnant...'],
    unknown: ['You pulled out in time, but you don’t know if {name} is on the pill...'],
    on: ['You pulled out, and {name} is on the pill. You should be fine.'],
    yoursOff: ['{name} pulled out in time, but you’re not on the pill. You could still get pregnant...'],
    yoursOn: ['{name} pulled out, and you’re on the pill. You should be fine.']
  },
  removed: {
    off: ['The condom came off before the end, and {name} isn’t on the pill. She could get pregnant...'],
    unknown: ['The condom came off before the end, and you don’t know if {name} is on the pill...'],
    on: ['The condom came off before the end, but {name} is on the pill. You should be fine.'],
    yoursOff: ['The condom came off before the end with {name}, and you’re not on the pill. Emergency contraception works best within a day...'],
    yoursOn: ['The condom came off before the end with {name}, but you’re on the pill. You should be fine.']
  },
  broke: {
    off: ['The condom broke, and {name} isn’t on the pill. She could get pregnant...'],
    unknown: ['The condom broke, and you don’t know if {name} is on the pill...'],
    on: ['The condom broke, but {name} is on the pill. You should be fine.'],
    yoursOff: ['The condom broke with {name}, and you’re not on the pill. Emergency contraception works best within a day...'],
    yoursOn: ['The condom broke with {name}, but you’re on the pill. You should be fine.']
  }
} as const

/** Only what the reader knows: pills she has not mentioned stay unmentioned. */
function wording({ npc, outcome }: Reported, { before, ledger, closingCast }: SlotReport): readonly [readonly string[], Tone] | undefined {
  const state = relationships.read()
  const { condom, broke, removed, kind, assumed, finish } = outcome
  const mishap = broke ? pools.broke : finish === 'out' ? pools.out : removed ? pools.removed : undefined
  const player = readerGenderOf(before.playerPronouns)
  const partner = genderOf(npc)
  if (kind !== 'vaginal' && !(assumed && kind === 'unclear')) return undefined
  if ((condom !== 'none' && !broke) || !new Set([player, partner]).has('male') || !new Set([player, partner]).has('female')) return undefined
  if (player === 'female') {
    if (state.known && daysAlong(state, reader, before.date) !== undefined) return undefined
    const covered = readerCovered(before.date)
    const taking = remaining(before.date) > 0
    if (mishap) return covered ? [mishap.yoursOn, 'gain'] : [mishap.yoursOff, 'loss']
    if (taking !== covered) return taking ? [pools.yours.started, 'loss'] : [pools.yours.stopped, 'gain']
    return covered ? [pools.yours.on, 'gain'] : [state.until === undefined ? pools.yours.off : pools.yours.lapsed, 'loss']
  }
  if (Object.hasOwn(state.told, npc.charId)) return undefined
  // What she said of them in this very scene is known by now, and filed once it settles.
  const key = charKeyOf(npc.firstName, npc.lastName)
  const said = closingCast.length === 1 && ledger
    ? pillsSaid(npc, ledger, sceneLines(before).filter(line => line.speaker === key).map(line => line.text)) : undefined
  const covered = npcCovered(npc, before.date)
  const taking = said ?? npcPills(npc)
  const known = state.sharedPills[npc.charId] === true || said !== undefined
  if (known && taking !== covered && !mishap) return taking ? [pools.change.started, 'loss'] : [pools.change.stopped, 'gain']
  const pills = !known ? 'unknown' : covered ? 'on' : 'off'
  return [(mishap ?? pools.hers)[pills], pills === 'on' ? 'gain' : 'loss']
}

const status = (text: string, polarity?: 'positive' | 'negative'): SceneLine => ({ speaker: '', text, status: { marks: [], ...(polarity ? { polarity } : {}) } })

/** The closing report's lines on protection, and on what she told the reader. */
export const statusLines: ModHooks['slotStatusLines'] = ctx => {
  const { before, ledger, closingCast } = ctx
  const run = gameFacts().playthroughId
  const slot = slotOf(before.date, before.time)
  // A held night reports from the morning it opens on, before anything of that has happened.
  const lines: SceneLine[] = ctx.nextSlot === slot ? [] : [...birthReport(ctx), ...hearingReport(ctx), ...checkUpReport(ctx), ...sexReport(ctx), ...awayReport(ctx), ...familyReport(ctx), ...kinReport(ctx, waiting(before.date).filter(charId => before.cast.includes(charId)))]
  for (const one of foresee(ctx)) {
    const { npc, outcome, left } = one
    const name = characterInfo(npc.charId)?.nameKnown ? npc.firstName : '???'
    const found = wording(one, ctx)
    if (found) {
      const [pool, tone] = found
      const at = Math.floor(seededRand(`${id}:report:v1:${run}:${relationships.read().term}:${slot}:${npc.charId}`)() * pool.length)
      lines.push(status(pool[at].replace('{name}', name), tone === 'gain' ? 'positive' : 'negative'))
    } else if (left !== undefined && !outcome.broke) {
      lines.push(status(`You used a ${outcome.condom} condom with ${name}. ${left ? `You have ${left} left.` : 'That was your last one.'}`))
    } else if (outcome.condom === 'partner' && !outcome.broke) {
      lines.push(status(`You used one of ${name}’s condoms.`))
    }
  }
  const npc = closingCast.length === 1 ? closingCast[0] : undefined
  if (npc && ledger && toldField in ledger && ledger[toldField] === true && expecting(npc.charId, before.date)?.stage === 'knows') {
    lines.push(status(`${npc.firstName} told you she’s pregnant.`, 'negative'))
  }
  if (npc && ledger) {
    const name = npc.firstName
    const { decision, news, readerTold, readerOver } = decisionSaid(npc, ledger, before.date, toldField in ledger && ledger[toldField] === true)
    const state = relationships.read()
    const what = decision ?? (news ? state.decisions[npc.charId]?.what : undefined)
    if (what) lines.push(status(`${name} ${settled[what]}`))
    else if (news) lines.push(status(`${name} told you she ended the pregnancy.`))
    if (readerTold && !Object.hasOwn(state.confided, npc.charId)) lines.push(status(`You told ${name} you’re pregnant.`))
    if (readerOver) lines.push(status(`You told ${name} you’re not pregnant anymore.`))
  }
  if (ledger && closingCast.length > 1) {
    for (const { npc: heard, effects } of groupTold(closingCast, ledger)) {
      lines.push(status(`You told ${characterInfo(heard.charId)?.nameKnown ? heard.firstName : '???'} you’re ${effects.readerOver ? 'not pregnant anymore' : 'pregnant'}.`))
    }
  }
  if (ledger) for (const npc of closingCast) {
    const name = characterInfo(npc.charId)?.nameKnown ? npc.firstName : '???'
    for (const carrier of rumorsSaid(npc, ledger).others ?? []) lines.push(status(`You told ${name} that ${character(carrier)?.firstName} is pregnant.`))
  }
  if (ledger) for (const carrier of unaired()) {
    lines.push(status(carrier === reader ? 'Conversations stop when you walk past. Everyone seems to know you’re pregnant...'
      : `People go quiet when ${character(carrier)?.firstName} walks in. Everyone seems to know she’s pregnant${blamed(carrier) ? `, and they think it’s ${blamed(carrier)}’s` : ''}...`, 'negative'))
  }
  for (const { text, polarity } of [...partnerReport(ctx), ...coupleReport(ctx)]) lines.push(status(text, polarity))
  if (ledger) for (const charId of relationships.read().closing) {
    const name = charId === reader ? undefined : character(charId)?.firstName
    lines.push(status(name ? `Nobody brings up ${name}’s pregnancy anymore. Whatever happened over the break stays between the two of you.`
      : 'Nobody asks about your pregnancy anymore. Whatever happened over the break is yours to keep.'))
  }
  return lines
}

const settled = {
  register: 'decided to register the pregnancy with Student Health.',
  hide: 'decided to keep the pregnancy hidden.',
  end: 'decided to end the pregnancy.'
} as const

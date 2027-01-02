import { stockLine } from './stock'
import { giftLine } from './transfers'
import { visibleText } from './prompt'
import { askCheckUp, checkUpBlock, checkUpBooked, checkUpIn, checkUpLines, checkUpNote, checkUpRow, keepCheckUps, noteCheckUp } from './checkups'
import { examRoom, hospitalLines, waitingRoom } from './hospital'
import { items, offerLine, showsLetter, clearOffer, cutOffer, sendOffer } from './Items'
import { clinic, clinicExam, clinicLines, relaxRows } from './clinic'
import { queasyLines, settleSceneStats } from './sickness'
import { breakLine, supply } from './encounters'
import { askBirth, birthBlock, birthLines, birthRow, babyLines, keepBirths } from './birth'
import { mendPregnancies, reader, slotOf } from './conception'
import { moveOut } from './moving'
import { readerLines } from './decide'
import { acceptsWithout, habitLine } from './habit'
import { initializePills, inventoryAction, pillContext, pillTopic } from './pills'
import { turnLine, whyLine } from './pillReasons'
import { cycleContext, cycleTopic } from './cycle'
import { afterReachOut, asksNow, expecting, expectingLines, forgetTexting, noPeriod, reachOut, reachOutPrompt, textWhileBusy } from './expecting'
import { letterBlock, letterLine, letterPanel, mailPanel, shownLetter } from './letters'
import { LetterOpener, LetterPanel, MailPanel, MailTool } from './LetterPanel'
import { farewellRequest, gameOverWords } from './endings'
import { cutNotes, exercisedStats, hearingBooked, hearingPanel, hearingRow, office, openingBlock, replyLanded, sceneRequest, sceneStaging, settleSceneStats as heartAtHearing, slotExpels } from './hearing'
import { DeanAtDesk, HearingPanel } from './HearingPanel'
import { askNow, awayBlock, awayLines, awayNote, goodbyeLines, goodbyePanel, goesToo } from './away'
import { askFallout, falloutLines } from './fallout'
import { askPlace, goesOn, hangoutCheck, checkedUp, isTrip, justThere, keepSaturday, letAsk, planLines, settleVisit, tripBlock, tripLines, tripNote } from './saturdays'
import { ProofOpener, ProofPanel } from './ProofPanel'
import { letterHeart, proofPanel } from './proof'
import { GoodbyeOpener, GoodbyePanel, GoodbyeTool } from './GoodbyePanel'
import { sampleBlock, sampleLines, sampleRow, sampleStats } from './sample'
import { HomeOpener, HomePanel, homePanel, HomeTool } from './HomePanel'
import { atHearing } from './stage'
import { heardLines } from './rumors'
import { statusLines } from './report'
import { atDoctor, sickLines, staysIll } from './sick'
import { NameOpener, NamePanel, namePanel } from './NamePanel'
import { NoticeOpener, NoticePanel, noticePanel } from './Pregnancy'
import { BodyStatus } from './LandingStatus'
import { studentHealth } from './StudentHealth'
import { playerTab } from './PlayerTab'
import { privateTab } from './PrivateTab'
import { afterDmReply, cycleForQuestion, dmRequest, intimate, involved, ledgerRequest, periodLine, resumeHeldCycles, slotSettled, withCast } from './decisions'
import { genderOf, readerGenderOf, type Character, type CharInfo, type ReaderPronouns } from '@vx/modkit/shared'
import { createElement, Fragment } from 'react'
import { character, clock, registerHooks, scene, type ModHooks, type ScreenSlotProps } from '@vx/modkit/renderer'
import { askCouple, coupleLines, couplePosterNote, tellCouple, theirSpeaker } from './couples'
import { testLines, testRow } from './doubt'
import { askBills } from './bills'
import { atTable, cutTable, dinnerBooked, dinnerRequest, dinnerRow, familyLines, noPlan, tableLanded } from './family'
import { vowLines } from './kin'
import { atDinner } from './stage'
import { actWithReader, editMilestones, partnerLines } from './partners'
import { fileFeedPost, posterNote } from './feed'
import { id } from './mod'
import { velvet } from './velvet'
import { preferenceField } from './PreferenceField'
import { relationships, currentPreference, initializeCycle, draw, type Preference, writeBaseline } from './preferences'
import './velvet.css'

const preferences: Record<Preference, string> = {
  condoms: 'requires condoms',
  pills: 'prefers birth control pills',
  unprotected: 'prefers no protection',
  flexible: 'is flexible about protection'
}

// Early cues matter: the break must be part of the narration, never inferred afterwards.
const physical = /\b(?:kiss\w*|mak(?:e|ing) out|beds?|bedrooms?|sheets|undress\w*|unbutton\w*|unzip\w*|strip\w*|naked|clothes off|caress\w*|straddl\w*|rubbers?|latex|foreplay|intima\w*|sleep\w* together|slept together|spend the night|hook\w* up|moan\w*|thrust\w*|penetrat\w*|inside (?:her|you|me)|fuck\w*|orgasm\w*|oral|anal|threesome|foursome|lube|lubricant)\b/i

// What the reader types is only what they try.
const bareLine = ({ firstName: name }: Character) =>
  `If sex is about to go on without a condom, or one is taken off partway, ${name} notices before it goes any further and answers it in their own way: stopping, asking for one, or knowingly going on. The reader's action does not settle it for them.`

function protectionLines(character: Character, info: CharInfo | undefined, query: string, date: number, pronouns: ReaderPronouns): string[] {
  const cycle = cycleTopic.test(query) && ['unaware', undefined].includes(expecting(character.charId, date)?.stage)
    && cycleForQuestion(character, info, date)
  const timing = cycle ? [cycleContext(character, cycle)] : []
  if (!involved(info) && !intimate.test(query)) return timing
  const genders = new Set([genderOf(character), readerGenderOf(pronouns)])
  const pair = genders.has('male') && genders.has('female')
  return [
    pillContext(character, date, pronouns),
    ...(pillTopic.test(query) ? whyLine(character) : []),
    ...timing,
    `Private context: ${character.firstName} ${preferences[currentPreference(character)]}. Only mention this if relevant. Never infer consent or actual contraceptive use from a preference.`,
    ...(intimate.test(query) && pair && !acceptsWithout(character, date, pronouns) ? [bareLine(character)] : [])
  ]
}

/** Whoever the scene being closed has alone with the reader. */
function aloneWith() {
  const view = scene()
  return view && !view.created && !view.replay && view.cast?.length === 1 ? character(view.cast[0]) ?? undefined : undefined
}

const introRequest: NonNullable<NonNullable<ModHooks['requests']>['slot-intro']> = (asked, { input, ledger }) => {
  const request = letAsk(asked, asksNow())
  const last = farewellRequest(request, input.date, input.time)
  if (last) return last
  const block = birthBlock(input.date, input.time, [...input.askers, ...(input.owedReplies ?? [])].map(one => one.character.charId)) + letterBlock(input.date, input.time) + openingBlock(input.date, input.time) + sampleBlock(input.date, input.time) + awayBlock(input.date, input.time) + tripBlock(input.date, input.time, ledger) + checkUpBlock(input.date, input.time, ledger, [...input.askers, ...(input.owedReplies ?? [])].map(one => one.character.charId))
  if (!block) return request
  const at = request.user.lastIndexOf('YOUR TURN')
  return { ...request, user: at >= 0 ? request.user.slice(0, at) + block + request.user.slice(at) : `${request.user}\n\n${block}` }
}

function StageLayer(props: ScreenSlotProps['stageLayer']) {
  return createElement(Fragment, null, createElement(DeanAtDesk, props), createElement(LetterOpener, props), createElement(ProofOpener, props), createElement(GoodbyeOpener, props), createElement(NameOpener, props), createElement(HomeOpener, props))
}

registerHooks(id, {
  contactTab: privateTab,
  scenePlay: items,
  sceneReplyLanded(ctx) {
    clearOffer()
    replyLanded(ctx)
    tableLanded(ctx)
  },
  sceneCut(ctx) {
    cutOffer(ctx)
    cutNotes(ctx)
    cutTable(ctx)
  },
  sceneStaging: () => sceneStaging!() ?? atTable!(),
  exercisedStats: (ledger, ctx) => sampleStats(exercisedStats!(ledger, ctx), ctx),
  slotExpels: ctx => slotExpels!(ctx) ?? goesToo(ctx),
  gameOverWords,
  fileFeedPost,
  sceneCall: sendOffer,
  inventoryAction,
  semesterEnds: moveOut,
  gameEntered() {
    resumeHeldCycles()
    initializeCycle()
    initializePills()
    forgetTexting()
    const now = clock()
    if (!now) return
    mendPregnancies(now.season)
    keepBirths(now.date, now.time)
    keepSaturday(now.date, slotOf(now.date, now.time))
    keepCheckUps(now.date, now.time)
  },
  profileTab: playerTab,
  botContact: studentHealth,
  readerBooked: ({ date, time }) => hearingBooked(date, time) ?? checkUpBooked(date, time) ?? dinnerBooked(date, time) ?? false,
  relaxRows: ctx => [...birthRow(ctx), ...hearingRow(ctx), ...sampleRow(ctx), ...checkUpRow(ctx), ...dinnerRow(ctx), ...testRow(ctx), ...relaxRows!(ctx)],
  backgrounds: [clinic, clinicExam, office, waitingRoom, examRoom],
  settleSceneStats: (resolved, settlement) => letterHeart(heartAtHearing(settleSceneStats!(resolved, settlement), settlement)),
  panelLayer: NoticeOpener,
  stageLayer: StageLayer,
  landingTool: props => createElement(Fragment, null, createElement(GoodbyeTool, props), createElement(HomeTool, props), createElement(MailTool, props)),
  hangoutCheck,
  gameModals: { [noticePanel]: NoticePanel, [letterPanel]: LetterPanel, [mailPanel]: MailPanel, [hearingPanel]: HearingPanel, [proofPanel]: ProofPanel, [goodbyePanel]: GoodbyePanel, [namePanel]: NamePanel, [homePanel]: HomePanel },
  landingStatus: BodyStatus,
  requests: {
    dm: (request, ctx) => {
      const { character, newMessage, state: { date, time } } = ctx
      const visible = visibleText(request.user, 'RECENT MESSAGES').split('\n').slice(-12).join('\n') + '\n' + newMessage
      const reply = askFallout(dmRequest(request, ctx), character, true)
      const checked = noteCheckUp(reply, character.charId, date, time, newMessage)
      const placed = askPlace(checked, character, date, time, newMessage)
      return askCouple(tellCouple(placed, character, date, newMessage), character, date, true, visible)
    },
    ledger: (request, ctx) => {
      const visible = visibleText(request.user, 'SCENE SO FAR')
      const couple = askCouple(ledgerRequest(request, ctx), theirSpeaker(scene(), ctx.state.date), ctx.state.date, false, visible)
      return askBills(askBirth(askCheckUp(settleVisit(askNow(askFallout(couple, aloneWith(), false))))))
    },
    scene: (request, ctx) => ctx.state.createdScene ? sceneRequest(request, ctx) : staysIll(goesOn(dinnerRequest(sceneRequest(request, ctx), ctx.state.date), ctx.cast.map(one => one.charId), ctx.state.date)), 'slot-intro': introRequest },
  afterDmReply,
  reachOut,
  textWhileBusy,
  afterReachOut,
  noPeriod,
  slotStatusLines: ctx => statusLines!(withCast(ctx)),
  slotSettled,
  actWithReader,
  editMilestones,
  prompts: {
    scene: {
      lines: ({ cast, state, query }) => {
        // A hearing is told its own.
        if (atHearing() || atDinner()) return []
        const birth = state.createdScene ? undefined : birthLines(cast.map(one => one.charId), state.date, state.time, state)
        if (birth) return birth
        const lines = cast.length === 1
          ? protectionLines(cast[0], state.charInfo[cast[0].charId], query, state.date, state.readerPronouns)
          : []
        if (!state.createdScene) for (const npc of cast) {
          const info = state.charInfo[npc.charId]
          if (cast.length === 1 && cycleTopic.test(query)) continue
          const period = periodLine(npc, info, state.date, query, cast.length > 1, physical.test(query))
          if (period) lines.push(period)
        }
        if (cast.length === 1 && !state.createdScene && involved(state.charInfo[cast[0].charId])) lines.push(...turnLine(cast[0], state.charInfo[cast[0].charId], state.date))
        const offer = offerLine(state.itemCounts)
        if (cast.length && offer) lines.push(offer)
        if (cast.length === 1 && !state.createdScene) {
          const gift = giftLine(cast[0], query)
          if (gift) lines.push(gift)
        }
        lines.push(...goodbyeLines())
        const away = !state.createdScene && isTrip(cast.map(one => one.charId), state.date)
        if (away) lines.push(...tripLines(cast.map(one => one.charId), state.date, state.time))
        else if (!state.createdScene && atDoctor()) lines.push(...sickLines(cast.map(one => one.charId), state.date))
        else if (!state.createdScene) lines.push(...checkUpLines(cast.map(one => one.charId), state.date, state.time, query))
        if (cast.length === 1 && !state.createdScene && checkUpIn([cast[0].charId], state.date, state.time, query) === undefined) lines.push(...checkUpNote(cast[0].charId, state.date, 1, query))
        if (cast.length === 1 && !state.createdScene) lines.push(...falloutLines(cast[0], false))
        if (cast.length) lines.push(supply(state.itemCounts))
        if (cast.length && !state.createdScene && (offer || intimate.test(query) || physical.test(query) ||
          /\b(?:condoms?|rubbers?|lube|lubricant|massage oil|blindfold|vibrator|toys?)\b/i.test(query))) {
          lines.push(stockLine(relationships.read(), cast, state.date, state.bg, state.itemCounts))
        }
        if (cast.length && (intimate.test(query) || physical.test(query))) {
          const habit = habitLine(cast, state.readerPronouns, state.itemCounts)
          if (habit) lines.push(habit)
          const breaks = breakLine(cast, state.readerPronouns, state.date, state.time)
          if (breaks && !state.createdScene) lines.push(breaks)
        }
        const letter = cast.length && showsLetter() && !state.createdScene ? letterLine(state.date, state.calendar.season) : ''
        if (letter) lines.push(letter)
        const mine = !!letter && shownLetter(state.date)?.carrier === reader
        // Two at the same check-up have nothing left to keep from each other.
        const open = away && checkedUp(cast.map(one => one.charId), state.date).length > 1
        if (!state.createdScene) lines.push(...cast.flatMap(npc => expectingLines(npc, state.charInfo[npc.charId], state.date, query, cast.length > 1 && !open ? 'group' : 'scene', cast.map(one => one.charId))))
        if (!state.createdScene && !open) lines.push(...cast.flatMap(npc => heardLines(npc, cast.map(one => one.charId), state.date, query, cast.length > 1 ? 'group' : 'scene')))
        if (!state.createdScene) lines.push(...cast.flatMap(npc => readerLines(npc, state.date, query, cast.length > 1 ? 'group' : 'scene', mine)))
        if (!state.createdScene) lines.push(...cast.flatMap(npc => awayLines(npc, state.date, cast.length > 1)))
        if (!state.createdScene) lines.push(...cast.flatMap(npc => babyLines(npc, state.date, state.time, cast.length > 1 ? 'group' : 'scene', query)))
        if (!state.createdScene) lines.push(...testLines(cast.map(one => one.charId)))
        if (!state.createdScene) lines.push(...cast.flatMap(npc => coupleLines(npc, state.date, query, cast.length > 1 ? 'group' : 'scene', cast.map(one => one.charId))))
        if (!state.createdScene) lines.push(...cast.flatMap(partnerLines))
        if (cast.length > 1 && !state.createdScene && cast.some(npc => {
          const family = relationships.read().families[npc.charId]
          return family?.kind === 'furious' && !family.result && family.on === state.date
        })) lines.push('Keep family matters private. No relatives arrive or take anyone away during this scene.')
        if (cast.length === 1 && !state.createdScene) lines.push(...vowLines(cast[0], state.date, query), ...familyLines(cast[0], state.date, query))
        if (!state.createdScene) lines.push(...queasyLines(cast, state.date, state.time))
        if (!away) lines.push(...clinicLines(query, state.bg))
        if (!cast.length && !state.createdScene) lines.push(...sampleLines(query, state.date, state.time))
        lines.push(...hospitalLines(query, state.bg === waitingRoom.name || state.bg === examRoom.name || (away && justThere(cast.map(one => one.charId), state.date))))
        return lines
      }
    },
    'slot-reach-outs': reachOutPrompt,
    'text-ledger': { lines: ({ charKeys }) => [...planLines(charKeys), ...noPlan(charKeys)] },
    'slot-poster': { lines: ({ character, date }) => [...awayNote(character, date), ...posterNote(character, date), ...couplePosterNote(character, date)] },
    dm: { lines: ({ character, info, state }) => [...partnerLines(character), ...protectionLines(character, info, '', state.date, state.readerPronouns), ...(involved(info) ? turnLine(character, info, state.date) : []), ...awayLines(character, state.date), ...falloutLines(character, true), ...tripNote(character, state.date, state.time)] }
  },
  shopVendor: velvet,
  editorField: preferenceField,
  characterFromDraft: () => writeBaseline(draw(Math.random()))
})

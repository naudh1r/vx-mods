import { items, offerLine, showsLetter, clearOffer, cutOffer, sendOffer } from './Items'
import { clinic, clinicLines, relaxRows } from './clinic'
import { queasyLines, settleSceneStats } from './sickness'
import { breakLine, supply } from './encounters'
import { mendPregnancies, reader } from './conception'
import { readerLines } from './decide'
import { acceptsWithout, habitLine } from './habit'
import { initializePills, inventoryAction, pillContext, remaining } from './pills'
import { cycleContext, cycleTopic } from './cycle'
import { afterReachOut, expecting, expectingLines, forgetTexting, noPeriod, reachOut, reachOutPrompt, shownCycle } from './expecting'
import { introRequest, letterLine, letterPanel, shownLetter, stuffCards } from './letters'
import { LetterOpener, LetterPanel } from './LetterPanel'
import { heardLines } from './rumors'
import { statusLines } from './report'
import { NoticeOpener, NoticePanel, noticePanel } from './Pregnancy'
import { BodyStatus } from './LandingStatus'
import { studentHealth } from './StudentHealth'
import { playerTab } from './PlayerTab'
import { privateTab } from './PrivateTab'
import { afterDmReply, dmRequest, intimate, involved, ledgerRequest, slotSettled } from './decisions'
import { genderOf, readerGenderOf, type Character, type CharInfo, type ReaderPronouns } from '@vx/modkit/shared'
import { clock, registerHooks } from '@vx/modkit/renderer'
import { id } from './mod'
import { velvet } from './velvet'
import { preferenceField } from './PreferenceField'
import { currentPreference, initializeCycle, draw, type Preference, writeBaseline } from './preferences'
import './velvet.css'

const preferences: Record<Preference, string> = {
  condoms: 'requires condoms',
  pills: 'prefers birth control pills',
  unprotected: 'prefers no protection',
  flexible: 'is flexible about protection'
}

// What the reader types is only what they try.
const bareLine = ({ firstName: name }: Character) =>
  `If sex is about to go on without a condom, or one is taken off partway, ${name} notices before it goes any further and answers it in their own way: stopping, asking for one, or knowingly going on. The reader's action does not settle it for them.`

function protectionLines(character: Character, info: CharInfo | undefined, query: string, date: number, pronouns: ReaderPronouns): string[] {
  if (!involved(info) && !intimate.test(query)) return []
  const genders = new Set([genderOf(character), readerGenderOf(pronouns)])
  const pair = genders.has('male') && genders.has('female')
  const quiet = ['unaware', undefined].includes(expecting(character.charId, date)?.stage)
  const cycle = info?.flags.hadSex && quiet && cycleTopic.test(query) && shownCycle(character, info, date)
  return [
    pillContext(character, date, pronouns),
    ...(cycle ? [cycleContext(character, cycle)] : []),
    `Private context: ${character.firstName} ${preferences[currentPreference(character)]}. Only mention this if relevant. Never infer consent or actual contraceptive use from a preference.`,
    ...(intimate.test(query) && pair && !acceptsWithout(character, remaining(date) > 0, pronouns) ? [bareLine(character)] : [])
  ]
}

registerHooks(id, {
  contactTab: privateTab,
  scenePlay: items,
  sceneReplyLanded: clearOffer,
  sceneCut: cutOffer,
  sceneCall: sendOffer,
  inventoryAction,
  gameEntered() {
    initializeCycle()
    initializePills()
    forgetTexting()
    const now = clock()
    if (now) mendPregnancies(now.season)
  },
  profileTab: playerTab,
  botContact: studentHealth,
  relaxRows,
  backgrounds: [clinic],
  settleSceneStats,
  panelLayer: NoticeOpener,
  stageLayer: LetterOpener,
  gameModals: { [noticePanel]: NoticePanel, [letterPanel]: LetterPanel },
  landingStatus: BodyStatus,
  stuffCards,
  requests: { dm: dmRequest, ledger: ledgerRequest, 'slot-intro': introRequest },
  afterDmReply,
  reachOut,
  afterReachOut,
  noPeriod,
  slotStatusLines: statusLines,
  slotSettled,
  prompts: {
    scene: {
      lines: ({ cast, state, query }) => {
        const lines = cast.length === 1
          ? protectionLines(cast[0], state.charInfo[cast[0].charId], query, state.date, state.readerPronouns)
          : []
        const offer = offerLine(state.itemCounts)
        if (cast.length && offer) lines.push(offer)
        if (cast.length && (lines.length || intimate.test(query))) {
          lines.push(supply(state.itemCounts))
          const habit = habitLine(cast, state.readerPronouns, state.itemCounts)
          if (habit) lines.push(habit)
          const breaks = breakLine(cast, state.readerPronouns, state.date, state.time)
          if (breaks && !state.createdScene) lines.push(breaks)
        }
        const letter = cast.length && showsLetter() && !state.createdScene ? letterLine(state.date, state.calendar.season) : ''
        if (letter) lines.push(letter)
        const mine = !!letter && shownLetter(state.date)?.carrier === reader
        if (!state.createdScene) lines.push(...cast.flatMap(npc => expectingLines(npc, state.charInfo[npc.charId], state.date, query, cast.length > 1 ? 'group' : 'scene', cast.map(one => one.charId))))
        if (!state.createdScene) lines.push(...cast.flatMap(npc => heardLines(npc, cast.map(one => one.charId), state.date, query, cast.length > 1 ? 'group' : 'scene')))
        if (!state.createdScene) lines.push(...cast.flatMap(npc => readerLines(npc, state.date, query, cast.length > 1 ? 'group' : 'scene', mine)))
        if (!state.createdScene) lines.push(...queasyLines(cast, state.date, state.time))
        lines.push(...clinicLines(query, state.bg))
        return lines
      }
    },
    'slot-reach-outs': reachOutPrompt,
    dm: { lines: ({ character, info, state }) => protectionLines(character, info, '', state.date, state.readerPronouns) }
  },
  shopVendor: velvet,
  editorField: preferenceField,
  characterFromDraft: () => writeBaseline(draw(Math.random()))
})

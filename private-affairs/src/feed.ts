import { character, characterInfo, clock, gameFacts, rosterIds, type ModHooks, type SlotSettled } from '@vx/modkit/renderer'
import { charKeyOf, seededRand, type Character } from '@vx/modkit/shared'
import { checkedUp } from './saturdays'
import { reader } from './conception'
import { couplePosted } from './couples'
import { expecting } from './expecting'
import { fileFeedPost as heldOverHearing } from './hearing'
import { sceneLines } from './encounters'
import { id } from './mod'
import { relationships, type State } from './preferences'
import { mayTell } from './rumors'
import { stage } from './stage'

/** What a post made of the scene just played may let out of a pregnancy, and what campus makes of one that does. */

const has = (record: object, key: string) => Object.hasOwn(record, key)
/** Of the reader's lovers who say nothing under it, how many have read it. */
const reads = 1 / 3

/** Everybody with a pregnancy, a baby or the end of one to keep to themselves. */
const carriers = (state: State) => [...new Set([...Object.keys(state.pregnancies), ...Object.keys(state.babies), ...Object.keys(state.endings)])]

/** Whose pregnancy or baby the last scene was about. The posts made of it follow within the next half-day. */
let about: readonly string[] = []

/** Notes that as the scene settles, before anything in it is filed as over. */
export function noteScene({ before, closingCast }: Pick<SlotSettled, 'before' | 'closingCast'>) {
  const state = relationships.read()
  const cast = closingCast.map(npc => npc.charId)
  const visit = [stage.read().checkup, stage.read().birth, ...checkedUp(cast, before.date)]
  const text = sceneLines(before).map(line => line.text).join('\n')
  const raised = mayTell(text)
  about = carriers(state).filter(who => visit.includes(who) || (raised && (who === reader ? !!state.known || has(state.endings, reader)
    : cast.includes(who) || (character(who) && text.includes(character(who)!.firstName)))))
}

/** Whether she may speak of it in public: registered, still going on and no baby yet. */
const open = (who: string, state: State) => has(state.pregnancies, who) && state.decisions[who]?.what === 'register'

const plain = /\b(?:pregnan\w*|ultrasound|sonogram|gender reveal|baby shower|due date|baby (?:boy|girl|bump)|it['’]?s a (?:boy|girl)|(?:having|expecting) (?:a|our|your|my) (?:baby|child|boy|girl|son|daughter)|(?:going to|gonna) be (?:a )?(?:mom|mum|mother|dad|father|parents?)|parents?[- ]to[- ]be)\b/i
const cheers = /\bcongrat\w*/i
const news = /\b(?:bab(?:y|ies)|boy|girl|son|daughter|parents?|mom|mum|dad|little one|family)\b/i
const lets = (texts: readonly string[]) => texts.some(text => plain.test(text) || (cheers.test(text) && news.test(text)))
/** What is enough under her own post of a scene already known to be about it. */
const hints = /\b(?:congrat\w*|nam(?:e|es|ing))\b/i

/** Files that a pregnancy has been announced: campus knows, and so do whoever has answered and some of the reader's lovers. */
function announce(carrier: string, answered: readonly string[], date: number) {
  const state = relationships.read()
  const rumor = has(state.rumors, carrier) && !state.rumors[carrier].over ? state.rumors[carrier] : undefined
  const who = { ...rumor?.who }
  for (const one of rosterIds()) {
    if (one === carrier) continue
    if (answered.includes(one)) who[one] = { ...(who[one] ?? { on: date, said: 0, from: carrier }), father: true, seen: true }
    else if (!has(who, one) && characterInfo(one)?.flags.isLover && seededRand(`${id}:feed:v1:${gameFacts().playthroughId}:${date}:${carrier}:${one}`)() < reads) who[one] = { on: date, said: 0, from: carrier, father: true }
  }
  relationships.set({ ...state, rumors: { ...state.rumors, [carrier]: { ...rumor, who, out: rumor?.out ?? date, aired: true } } })
}

type Filing = Parameters<NonNullable<ModHooks['fileFeedPost']>>[0]
const writtenIn = (reply: Filing['reply']) => [reply.comments, reply.posterReplies].flatMap(all => Array.isArray(all) ? all as { from?: unknown; text?: unknown }[] : [])
const textsOf = ({ post, reply }: Filing) => [post.text, ...writtenIn(reply).map(one => String(one?.text ?? ''))]

/** Keeps a post made of the last scene off the feed where it could let out what nobody may know, and takes one that may for the news it is. */
const fileOwn: NonNullable<ModHooks['fileFeedPost']> = (filing, ctx) => {
  void heldOverHearing!(filing, ctx)
  const { reply } = filing
  const now = clock()
  if (filing.held || !now) return
  const state = relationships.read()
  const written = writtenIn(reply)
  const texts = textsOf(filing)
  const ofScene = !!(reply.photoScenePost || reply.aboutReader || reply.standaloneRequest)
  // A post made of the scene is known by the scene, any other only by its words.
  const whose = ofScene ? about : lets(texts) ? carriers(state).filter(who => who === filing.charId || texts.some(text => character(who) && text.includes(character(who)!.firstName))) : []
  if (!whose.length) return
  if (whose.some(who => !open(who, state))) {
    filing.held = true
    return
  }
  if (!lets(texts) && !(ofScene && whose.includes(filing.charId) && texts.some(text => hints.test(text)))) return
  const answered = rosterIds().filter(charId => { const npc = character(charId); return !!npc && written.some(one => one?.from === charId || one?.from === charKeyOf(npc.firstName, npc.lastName)) })
  // Somebody else's word for it is no announcement.
  for (const carrier of whose.includes(filing.charId) ? [filing.charId] : ofScene ? whose : []) announce(carrier, answered, now.date)
}

export const fileFeedPost: ModHooks['fileFeedPost'] = (filing, ctx) => {
  void fileOwn(filing, ctx)
  const now = clock()
  // Two others may say what they like of their own, and campus reads it.
  if (now && !filing.held && lets(textsOf(filing))) couplePosted(filing.charId, [filing.post.text], now.date)
}

/** What an ordinary post of somebody's is told, where they know of something to keep off it. */
export function posterNote({ charId, firstName }: Character, date: number): string[] {
  const state = relationships.read()
  const stage = expecting(charId, date, state)?.stage
  const keeps = has(state.babies, charId) || state.endings[charId]?.how === 'ended' || (!!stage && stage !== 'unaware' && !open(charId, state))
  return keeps ? [`  ${firstName} keeps doctors, hospitals, babies and pregnancy out of this post and every reply to it.`] : []
}

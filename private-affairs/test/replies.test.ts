import { resumeHeldCycles } from '../src/decisions'
import { turnOf } from '../src/pillReasons'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { character, charInfo, playthroughRecord, restoreApi, stubApi } from '@game/test/fixtures'
import { afterDmReply, afterReachOut, modReachOut, promptLines, promptRequired, registerHooks, setHookRules, slotSettled } from '@game/src/renderer/mods/hooks'
import { useGameStore } from '@game/src/renderer/stores/gameStore'
import { useModsStore } from '@game/src/renderer/stores/modsStore'
import { dropHeldRepliesForCast, regenerateTextReply, releaseHeldReplies, resetTextingLoop, sendMessage } from '@game/src/renderer/stores/textingLoop'
import { persistRegeneratedConversation } from '@game/src/renderer/stores/loop/saves'
import { spendPackage } from '@game/src/renderer/stores/inventoryActions'
import { expecting, readyToTell, toldField } from '../src/expecting'
import { id } from '../src/mod'
import { relationships } from '../src/preferences'
import '../src/renderer'

const saves = vi.hoisted(() => ({ ran: 0 }))
vi.mock('@vx/modkit/renderer', async () => {
  const { registerHooks } = await import('@game/src/renderer/mods/hooks')
  const { saveField, recordField } = await import('@game/packages/modkit/src/renderer/saveField')
  const { sceneField } = await import('@game/packages/modkit/src/renderer/sceneField')
  const { formatNumericGameDate } = await import('@game/src/renderer/prompts/gameDate')
  const subscribeConversation = (key: string, changed: () => void) => useGameStore.subscribe((next, old) => {
    if (next.bunnyboard.conversations[key] !== old.bunnyboard.conversations[key]) changed()
  })
  const { currentRun } = await import('@game/src/renderer/stores/loop/state')
  const game = () => useGameStore.getState()
  const gameFacts = () => ({ playthroughId: game().playthroughId, readerPronouns: game().playerPronouns })
  return { scene: () => null, registerHooks, saveField, recordField, sceneField, formatNumericGameDate, gameFacts, useGameFacts: gameFacts,
    clock: () => ({ date: game().date, time: game().time, season: 'spring' }),
    characterInfo: (key: string) => game().charInfo[key], character: (key: string) => game().characters[key],
    conversation: (key: string) => game().bunnyboard.conversations[key],
    currentRun, subscribeConversation, modIsOn: (key: string) => useModsStore.getState().switches.on[key] === true, invoke: async () => ({ ok: false }), saveChanges: async () => { saves.ran++; return { ok: true, data: null } },
    rosterIds: () => game().chars, botSays: () => true, bunnybotSays: () => true, useModOption: () => true }
})

const game = useGameStore.getState
const ann = character({ charId: 'ann', firstName: 'Ann' })
const bea = character({ charId: 'bea', firstName: 'Bea' })
const lover = () => {
  const info = charInfo({ nameKnown: true })
  info.flags.hadSex = info.flags.isLover = info.flags.gaveContactInfo = true
  return info
}
const since = 14
const row = (mark: string) => ({ since, paused: 0, by: '@reader', day: 14, mark })
const pregnant = (who: Record<string, string> = { ann: '0:28' }) => relationships.set({ ...relationships.read(),
  pregnancies: Object.fromEntries(Object.entries(who).map(([key, mark]) => [key, row(mark)])) })
const firstDay = (test: (date: number) => boolean) => Array.from({ length: 100 }, (_, i) => since + i).find(test)!
const knowsDay = (key = 'ann') => firstDay(day => expecting(key, day)!.stage === 'knows')
const settle = (date: number, time: 0 | 1) => slotSettled({ before: { ...game(), date, time }, ledger: null, closingCast: [] } as never, spendPackage)

let away = false
registerHooks('sleeper', { asleepNow: () => away })
// What the model answers next.
let reply: Record<string, unknown> = {}
const saved: Record<string, any>[] = []
const requests: any[] = []

beforeEach(() => {
  vi.useFakeTimers()
  away = false
  saved.length = requests.length = 0
  resetTextingLoop()
  setHookRules({ isOn: name => [id, 'sleeper'].includes(name), order: () => 0 })
  game().reset()
  game().loadSave({ ...JSON.parse(JSON.stringify(game().toGameSave())), playthroughId: 'expecting', ex: {} },
    playthroughRecord({ playerPronouns: 'he' }), {})
  useGameStore.setState({ chars: ['ann', 'bea'], characters: { ann, bea }, charInfo: { ann: lover(), bea: lover() },
    bunnyboard: { ...game().bunnyboard, conversations: { ann: { charId: 'ann', unread: 0, summary: null, messages: [] } } } as never })
  stubApi({
    llm: { completeTexting: async (r: any) => { requests.push(r); return { ok: true, data: reply } }, onTextingDelta: () => () => {},
      classifyHangout: async () => ({ ok: true, data: { playerAsked: false, characterOffered: false, description: '' } }) },
    jobs: { onProgress: () => () => {}, cancelGroup: async () => {} },
    saves: { autosave: async (_: string, draft: any) => { saved.push(JSON.parse(JSON.stringify(draft))); return { ok: true, data: draft } } }
  } as never)
})
afterEach(() => { resetTextingLoop(); restoreApi(); vi.useRealTimers() })

const text = async (words: string, answer: Record<string, unknown>) => {
  reply = { summary: 'x', blocked: false, ...answer }
  const sent = sendMessage('ann', words)
  await vi.advanceTimersByTimeAsync(120_000)
  await sent
}
const at = (date: number, time: 0 | 1) => useGameStore.setState({ date, time, chatShownThrough: { date, time } } as never)
const texts = () => game().bunnyboard.conversations.ann.messages.map(m => m.text)

it('holds a new contact’s cycle disclosure until her text is delivered', async () => {
  const info = charInfo({ nameKnown: true, moodCycleOffset: 12 })
  info.flags.gaveContactInfo = true
  useGameStore.setState({ charInfo: { ...game().charInfo, ann: info } })
  at(30, 0); away = true
  await text('What cycle day is it?', { messages: ['Day thirteen.'], privateAffairsCycleShared: true })
  expect(relationships.read().held.ann.effects.cycle).toBe(true)
  expect(relationships.read().sharedCycles.ann).toBeUndefined()
  settle(30, 0)
  expect(relationships.read().sharedCycles.ann).toBeUndefined()
  const save = JSON.parse(JSON.stringify(game().toGameSave()))
  game().loadSave(save, playthroughRecord({ playerPronouns: 'he' }), { ann, bea })
  resumeHeldCycles()
  expect(relationships.read().sharedCycles.ann).toBeUndefined()
  at(30, 1); releaseHeldReplies()
  expect(game().bunnyboard.conversations.ann.heldReply).toBeUndefined()
  expect(relationships.read().sharedCycles.ann).toBe(true)
})

it('discards a held cycle disclosure if they meet before delivery', async () => {
  at(12, 0); away = true
  await text('What cycle day is it?', { messages: ['Day thirteen.'], privateAffairsCycleShared: true })
  expect(relationships.read().held.ann.effects.cycle).toBe(true)
  dropHeldRepliesForCast(['ann'])
  settle(12, 0); at(12, 1); releaseHeldReplies()
  expect(relationships.read().sharedCycles.ann).toBeUndefined()
  expect(relationships.read().held.ann).toBeUndefined()
})

it('files nothing from a held reply before it can be read', async () => {
  const date = 30; at(date, 0); away = true
  await text('When is your period? Are you on the pill? What about condoms?', { messages: ['Only with condoms.'],
    privateAffairsPreferenceChange: { choice: 'condoms', quote: 'Only with condoms.' }, privateAffairsCycleShared: true })
  expect(game().bunnyboard.conversations.ann.heldReply?.messageIds).toHaveLength(1)
  const state = relationships.read()
  expect([state.sharedCycles, state.disclosed, state.overrides]).toEqual([{}, {}, {}])
  settle(date, 0)
  expect(relationships.read().sharedCycles).toEqual({})
  at(date, 1); releaseHeldReplies()
  expect(relationships.read().sharedCycles).toEqual({ ann: true })
})
it('never counts a held reply dropped because they met', async () => {
  pregnant(); const date = knowsDay(); at(date, 0); away = true
  await text('Are you pregnant?', { messages: ['Yes. I am pregnant.'], [toldField]: true })
  expect(expecting('ann', date)!.stage).toBe('knows')
  dropHeldRepliesForCast(['ann'])
  expect(texts()).toEqual(['Are you pregnant?'])
  settle(date, 0)
  expect(expecting('ann', date)!.stage).toBe('knows')
})
it('never counts a held reply that a second text replaced', async () => {
  pregnant(); const date = knowsDay(); at(date, 0); away = true
  await text('Are you pregnant?', { messages: ['Yes. I am pregnant.'], [toldField]: true })
  await text('Never mind, how was the test?', { messages: ['It was fine.'], [toldField]: false })
  expect(texts()).not.toContain('Yes. I am pregnant.')
  settle(date, 0)
  expect(expecting('ann', date)!.stage).toBe('knows')
})
it('counts a held reply once it lands', async () => {
  pregnant(); const date = knowsDay(); at(date, 0); away = true
  await text('Are you pregnant?', { messages: ['Yes. I am pregnant.'], [toldField]: true })
  settle(date, 0)
  expect(expecting('ann', date)!.stage).toBe('told')
})
it('counts a late held reply that opens at once', async () => {
  pregnant(); const date = knowsDay(); at(date, 0); away = true
  let answer!: (v: unknown) => void
  ;(window as any).api.llm.completeTexting = () => new Promise(done => { answer = done })
  const sent = sendMessage('ann', 'Are you pregnant?')
  await vi.advanceTimersByTimeAsync(10)
  settle(date, 0); at(date, 1); releaseHeldReplies()
  answer({ ok: true, data: { messages: ['Yes. I am pregnant.'], summary: 'x', blocked: false, [toldField]: true } })
  await vi.advanceTimersByTimeAsync(120_000); await sent
  expect(game().bunnyboard.conversations.ann.heldReply).toBeUndefined()
  expect(texts()).toContain('Yes. I am pregnant.')
  expect(expecting('ann', date)!.stage).toBe('told')
})
it('keeps what an earlier DM told him', async () => {
  pregnant(); const date = knowsDay(); at(date, 0)
  await text('Are you pregnant?', { messages: ['Yes. I am pregnant.'], [toldField]: true })
  expect(expecting('ann', date)!.stage).toBe('told')
  await text('Dinner tonight?', { messages: ['Sure.'], [toldField]: false })
  expect(requests.at(-1).schema.schema.required).toContain(toldField)
  expect(texts()).toContain('Yes. I am pregnant.')
  expect(expecting('ann', date)!.stage).toBe('told')
})
it('takes nothing back for a text she sends unasked', async () => {
  pregnant(); const date = knowsDay(); at(date, 0)
  await text('Are you pregnant?', { messages: ['Yes. I am pregnant.'], [toldField]: true })
  const thread = game().bunnyboard.conversations.ann
  const unasked = { ...thread.messages.at(-1)!, id: 'unasked', text: 'Dinner?', exReplyTo: 'incoming-texts:incoming' }
  useGameStore.setState({ bunnyboard: { ...game().bunnyboard, conversations: { ann: { ...thread, messages: [...thread.messages, unasked] } } } })
  afterDmReply({ charId: 'ann', character: ann, reply: { messages: ['Dinner?'], ...{ [toldField]: false } } })
  expect(expecting('ann', date)!.stage).toBe('told')
})
it('takes back what a rewritten reply no longer says, and saves that', async () => {
  useModsStore.setState({ switches: { on: { 'text-regeneration': true }, options: {} } } as never)
  pregnant(); const date = knowsDay(); at(date, 0)
  await text('Are you pregnant?', { messages: ['Yes. I am pregnant.'], [toldField]: true })
  const threads = game().bunnyboard.conversations.ann.messages
  expect(threads.at(-1)!.exReplyTo).toBe(threads[0].id)
  reply = { summary: 'x', blocked: false, messages: ['No, why?'], [toldField]: false }
  const before = saves.ran
  await regenerateTextReply('ann', persistRegeneratedConversation)
  expect(texts().at(-1)).toBe('No, why?')
  expect(expecting('ann', date)!.stage).toBe('knows')
  expect(saves.ran).toBeGreaterThan(before)
})
it('takes back pills, a cycle and a preference with the reply that told of them', async () => {
  useModsStore.setState({ switches: { on: { 'text-regeneration': true }, options: {} } } as never)
  pregnant(); at(40, 0)
  relationships.set({ ...relationships.read(), pregnancies: {}, pills: { ann: false } })
  const known = () => { const { pills, sharedPills, sharedCycles, overrides } = relationships.read(); return { pills, sharedPills, sharedCycles, overrides } }
  const before = known()
  const [line, more] = ['I started the pill last week.', 'From now on it is condoms every time.']
  await text('Are you on the pill?', { messages: [line, more], privateAffairsPills: { action: 'start', quote: line }, privateAffairsCycle: true, privateAffairsPreferenceChange: { choice: 'condoms', quote: more } })
  expect(known()).toMatchObject({ pills: { ann: true }, sharedPills: { ann: true }, overrides: { ann: 'condoms' } })
  reply = { summary: 'x', blocked: false, messages: ['Why do you ask?'], privateAffairsPills: { action: 'none', quote: '' } }
  await regenerateTextReply('ann', persistRegeneratedConversation)
  expect(known()).toEqual(before)
  // Judged by what stood before the reply it replaces, not by that.
  await text('So, are you on the pill?', { messages: [line], privateAffairsPills: { action: 'start', quote: line } })
  reply = { summary: 'x', blocked: false, messages: ['No, I am not on the pill.'], privateAffairsPills: { action: 'told', quote: 'No, I am not on the pill.' } }
  await regenerateTextReply('ann', persistRegeneratedConversation)
  expect(known()).toMatchObject({ pills: { ann: false }, sharedPills: { ann: true } })
})
const both = () => {
  pregnant({ ann: '0:1', bea: '0:1' })
  const date = firstDay(day => readyToTell(ann, lover(), day)); at(date, 0)
  return date
}
const ask = (date: number) => modReachOut({ date, time: 0, ledger: null, canText: () => true })[0]
it('marks only the girl who was asked to tell him', () => {
  const date = both()
  ask(date)
  const [own] = promptRequired('slot-reach-outs')
  expect(promptLines('slot-reach-outs', { character: ann, info: lover(), date }).join()).toContain(own)
  const other = promptLines('slot-reach-outs', { character: bea, info: lover(), date }).join()
  expect(other).not.toMatch(/pregnan/)
  afterReachOut({ charId: 'bea', character: bea, reply: { [own]: true } })
  expect(relationships.read()).toMatchObject({ told: {}, texted: {} })
  afterReachOut({ charId: 'ann', character: ann, reply: { [own]: true } })
  expect(Object.keys(relationships.read().told)).toEqual(['ann'])
})

it('records a pill decision she raises in a reply to an unrelated message', async () => {
  relationships.set({ ...relationships.read(), pills: { ann: false } })
  useModsStore.setState({ switches: { on: { 'text-regeneration': true }, options: {} } } as never)
  const info = game().charInfo.ann
  const day = firstDay(date => !!turnOf(ann, { ...info, datingSince: date }, date))
  expect(day).toBeDefined()
  at(day, 0)
  useGameStore.setState({ charInfo: { ...game().charInfo, ann: { ...info, datingSince: day } } })
  const line = 'I started the pill today.'
  await text('How was class?', { messages: [line], privateAffairsPills: { action: 'start', quote: line } })
  expect(requests.at(-1).schema.schema.required).toContain('privateAffairsPills')
  expect(relationships.read().pills.ann).toBe(true)
  reply = { summary: 'x', blocked: false, messages: ['Fine.'], privateAffairsPills: { action: 'none', quote: '' } }
  await regenerateTextReply('ann', persistRegeneratedConversation)
  expect(requests.at(-1).schema.schema.required).toContain('privateAffairsPills')
  expect(relationships.read().pills.ann).toBe(false)
})

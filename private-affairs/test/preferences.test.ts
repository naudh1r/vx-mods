import { supplies, validStock } from '../src/stock'
import { Inventory } from '../src/PlayerTab'
import { packageOffer, spendPackage } from '@game/src/renderer/stores/inventoryActions'
import { bunnybotSays } from '@vx/modkit/renderer'
import { npcCovered, npcPills, pillField, readerCovered, remaining } from '../src/pills'
import { cycleTurn } from '../src/pillReasons'
import { habitLine } from '../src/habit'
import { PeriodStatus } from '../src/LandingStatus'
import { cycleAt, cycleField, npcCycle, playerOffset } from '../src/cycle'
import { moodIndexOf, MOOD_CYCLE_LENGTH } from '@game/src/renderer/prompts/moods'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { shopCatalog } from '@game/src/renderer/views/shopCatalog'
import { velvet } from '../src/velvet'
import { charKeyOf, READER_SPEAKER } from '@shared/types'
import { mergeLedgerReplies } from '@game/src/renderer/prompts/textLedgerPrompt'
import { buildLedgerPrompt, buildScenePrompt, buildSoloPrompt } from '@game/src/renderer/prompts/scenePrompt'
import { buildTextingPrompt } from '@game/src/renderer/prompts/textingPrompt'
import { DEFAULT_ROMANCE } from '@shared/relationship'
import { calendarOf } from '@shared/semesters'
import { DEFAULT_MEMORY_BUDGETS } from '@shared/settingsRules'
import { beforeEach, expect, it, vi } from 'vitest'
import { character, charInfo, playthroughRecord } from '@game/test/fixtures'
import { useGameStore } from '@game/src/renderer/stores/gameStore'
import { sceneCallTags, sceneCut, sceneReplyLanded, gameEntered, profileTabs, contactTabs, slotSettled, afterDmReply, afterReachOut, modReachOut, characterFromDraft, editorFields, editorWrites, promptFields, promptRequired, setHookRules } from '@game/src/renderer/mods/hooks'
import { carryModSlices } from '@game/packages/modkit/src/renderer/saveField'
import { id } from '../src/mod'
import { knownPreference, relationships, baseline, changePreference, currentPreference, draw, labels, valid } from '../src/preferences'
import '../src/renderer'

// Use the real kit dispatch and persistence without booting Electron's window bridge.
vi.mock('@vx/modkit/renderer', async () => {
  const { registerHooks } = await import('@game/src/renderer/mods/hooks')
  const { saveField, recordField } = await import('@game/packages/modkit/src/renderer/saveField')
  const { sceneField } = await import("@game/packages/modkit/src/renderer/sceneField")
  const character = (key: string) => game().characters[key]
  const characterInfo = (key: string) => game().charInfo[key]
  const scene = () => ({ lines: game().sceneLog, cast: game().cast, created: !!game().createdScene, replay: !!game().replaying })
  const { formatNumericGameDate, formatShortGameDate } = await import('@game/src/renderer/prompts/gameDate')
  const gameFacts = () => ({ playthroughId: game().playthroughId, readerPronouns: game().playerPronouns })
  const useClock = () => ({ date: game().date })
  const clock = () => ({ date: game().date, time: game().time, season: 'spring' })
  const conversation = (key: string) => game().bunnyboard.conversations[key]
  const Card = ({ children }: { children: unknown }) => children
  return { Card, Locked: Card, clock, conversation, charCommitment: () => null, readerCommitment: () => null, currentRun: () => ({}), saveChanges: async () => ({ ok: true, data: null }), sceneField, rosterIds: () => game().chars, useRosterIds: () => game().chars, useSceneActive: () => false, botSays: () => true, bunnybotSays: vi.fn(() => true), gameFacts, useGameFacts: gameFacts, useClock, registerHooks, saveField, recordField, character, characterInfo, scene, formatNumericGameDate, formatShortGameDate, useProfileImageUrl: () => undefined, useCharacter: character, useCharacterInfo: characterInfo }
})

let on = true
const game = useGameStore.getState
const photo = { 'photo-feature': { v: '1', data: { build: 'toned' } } }
beforeEach(() => {
  on = true
  setHookRules({ isOn: (key) => key === id && on, order: () => 0 })
})

it('appears once in More settings and stays out of Generation settings', () => {
  expect(editorFields('more').map(entry => entry.modId)).toEqual([id])
  expect(editorFields('generation')).toEqual([])
})

it('leaves the generation schema unchanged', () => {
  on = false
  const fields = promptFields('character')
  const required = promptRequired('character')
  on = true
  expect(promptFields('character')).toEqual(fields)
  expect(promptRequired('character')).toEqual(required)
})

it('uses the four weighted intervals including exact cutoffs', () => {
  expect([0, .29999, .3, .54999, .55, .74999, .75, .99999].map(draw)).toEqual([
    'condoms', 'condoms', 'pills', 'pills', 'unprotected', 'unprotected', 'flexible', 'flexible'
  ])
})

it('assigns a stable default on older records without mutating them', () => {
  const old = character({ ex: photo })
  const first = baseline(old)
  expect(valid(first)).toBe(true)
  expect(baseline(structuredClone(old))).toBe(first)
  expect(old.ex).toEqual(photo)
  expect(baseline(character({ ex: { [id]: { v: '0', data: { preference: 'constructor' } } } }))).toBe(first)
})

it.each([undefined, 'male'] as const)('fills generated records and preserves other slices, gender %s', (gender) => {
  const original = character({ gender, ex: photo })
  const result = characterFromDraft({}, { baseAppearance: [] }, original)
  expect(result.ex).toMatchObject(photo)
  expect(result.ex?.[id].data).toEqual({ preference: expect.any(String) })
  expect(valid(baseline({ ...original, ...result }))).toBe(true)
  const field = editorFields().find(entry => entry.modId === id)!.field
  for (const key of Object.keys(labels)) {
    const edited = { ...original, ...editorWrites(original, () => key) }
    expect(field.read(edited)).toBe(key)
    expect(edited.ex).toMatchObject(photo)
    on = false
    expect(editorFields()).toHaveLength(0)
    expect(editorWrites(edited, () => 'flexible')).toEqual({})
    expect(characterFromDraft({}, { baseAppearance: [] }, edited)).toEqual({})
    on = true
    expect(field.read(edited)).toBe(key)
  }
})

it.each(['he', 'she', 'they'] as const)('isolates both NPC preferences across saves for player %s', (playerPronouns) => {
  const record = playthroughRecord({ playerPronouns })
  const clean = JSON.parse(JSON.stringify(game().toGameSave()))
  delete clean.ex?.[id]
  game().loadSave(clean, record, {})
  const a = character({ charId: 'a' })
  const b = character({ charId: 'b', gender: 'male' })
  expect(game().playerPronouns).toBe(playerPronouns)
  const first = baseline(a)
  const changed = first === 'pills' ? 'condoms' : 'pills'
  changePreference('a', changed)
  changePreference('b', 'flexible')
  const saved = JSON.parse(JSON.stringify(game().toGameSave()))
  game().loadSave(clean, record, {})
  expect(currentPreference(a)).toBe(first)
  on = false
  game().loadSave(saved, record, {})
  const copied = game().toGameSave()
  on = true
  expect(currentPreference(a)).toBe(changed)
  expect(currentPreference(b)).toBe('flexible')
  const next = carryModSlices({}, { [id]: copied.ex![id].data }, { term: 0, back: 90, characters: { a, b } })
  game().loadSave({ ...clean, ex: next }, record, {})
  expect(currentPreference(a)).toBe(changed)
  changePreference('a', null)
  expect(currentPreference(a)).toBe(first)
  expect(currentPreference(b)).toBe('flexible')
})

function setup(info?: ReturnType<typeof charInfo>, gender?: 'male') {
  const npc = character({ charId: 'partner', gender, ...editorWrites(character(), () => 'condoms') })
  const state = {
    playthroughId: 'test', date: 0, time: 0 as const, readerPronouns: game().playerPronouns,
    backgrounds: { interior: [], exterior: [] }, lorebook: [], roster: [],
    charInfo: info ? { [npc.charId]: info } : {}, npcRelationships: {},
    classes: {}, playerSchedule: {}, classRosters: {}, calendar: calendarOf('spring', [], {}),
    bg: null, classCode: null, projectClass: null, playerJob: null, jobId: null, visitJobId: null,
    giftNotes: [], emotions: {}, onStage: [], lessNsfwText: false, history: {},
    memoryBudgets: DEFAULT_MEMORY_BUDGETS, memoryBudget: 500, romance: DEFAULT_ROMANCE,
    cgReady: {}, customCgReady: {}, outfitReady: {}, roomReady: {}
  }
  return { npc, state }
}

function prompts(info?: ReturnType<typeof charInfo>, gender?: 'male') {
  const { npc, state } = setup(info, gender)
  const scene = (cast: typeof npc[]) =>
    buildScenePrompt(cast, 'Hello', state, 'SETTING', 'READER').user
  return {
    solo: buildSoloPrompt('Hello', state, 'SETTING', 'READER').user,
    pair: scene([npc]),
    group: scene([npc, character()]),
    dm: buildTextingPrompt(npc, info, undefined, 'Hello', state, 'READER').user
  }
}

it.each(['isLover', 'hasCrush', 'benefits', 'hadSex'] as const)('limits private context to pairs and DMs for %s', flag => {
  const info = charInfo()
  info.flags[flag] = true
  const { pair, group, solo, dm } = prompts(info)
  for (const request of [pair, dm]) {
    expect(request.match(/requires condoms/g)).toHaveLength(1)
    expect(request).toContain('Never infer consent')
  }
  expect(group).not.toContain('requires condoms')
  expect(solo).not.toContain('requires condoms')
})

it('omits protection for missing or uninvolved contacts', () => {
  for (const info of [undefined, charInfo()]) {
    expect(JSON.stringify(prompts(info))).not.toContain('requires condoms')
  }
})

it('reads the current save on each request and respects disabling mid-game', () => {
  const info = charInfo()
  info.flags.benefits = true
  changePreference('partner', 'pills')
  const save = JSON.parse(JSON.stringify(game().toGameSave()))
  changePreference('partner', null)
  expect(prompts(info, 'male').pair).toContain('requires condoms')
  game().loadSave(save, playthroughRecord(), {})
  on = false
  expect(JSON.stringify(prompts(info, 'male'))).not.toContain('prefers birth control pills')
  on = true
  const { pair, dm } = prompts(info, 'male')
  for (const request of [pair, dm]) {
    expect(request).toContain('prefers birth control pills')
    expect(request).not.toContain('requires condoms')
  }
  changePreference('partner', null)
})

const field = 'privateAffairsPreferenceChange'
const quote = 'I prefer pills with you from now on.'
const decision = { [field]: { choice: 'pills', quote } }

function discussion(eligible = true) {
  const info = charInfo()
  info.flags.hasCrush = eligible
  const { npc, state } = setup(info, 'male')
  const charId = npc.charId
  const lines = [
    { speaker: READER_SPEAKER, text: 'What about protection?' },
    { speaker: charKeyOf(npc.firstName, npc.lastName), text: quote }
  ]
  useGameStore.setState({
    playthroughId: 'test', characters: { [charId]: npc }, charInfo: state.charInfo,
    cast: [charId], sceneLog: lines, pendingLines: []
  })
  changePreference(charId, null)
  relationships.set({ ...relationships.read(), disclosed: {} })
  const dm = (text: string, history: string[] = []) => buildTextingPrompt(npc, info, {
    charId, summary: 'We discussed pills.', unread: 0,
    messages: history.map((text, i) => ({ text, id: String(i), sender: 'contact', date: 0, time: 0 }))
  }, text, state, 'READER')
  const ledger = (cast = [npc], transcript = lines) => buildLedgerPrompt(cast, transcript, state, 'READER', {
    date: 0, time: 0, season: 'spring', threads: [], characters: { [charId]: npc },
    graduates: [], planned: [], timetable: {}
  })
  const reply = (messages: string[], choice = 'pills', evidence = quote) => afterDmReply({
    charId, character: npc, reply: { messages, ...{ [field]: { choice, quote: evidence } } }
  })
  return { npc, dm, ledger, reply, info, state }
}

it('checks only the latest six DM messages and skips unrelated and uninvolved requests', () => {
  const { dm } = discussion()
  expect(dm('Hello').schema.schema.required).not.toContain(field)
  expect(dm('Birth control?').schema.schema.required).toContain(field)
  expect(dm('Agreed?', ['Condoms?']).schema.schema.properties).toHaveProperty(field)
  expect(dm('Hi', ['Condoms?', ...Array(6).fill('Hi')]).user).not.toContain(field)
  const other = discussion(false)
  expect(other.dm('Pills?').user).not.toContain(field)
  expect(other.ledger([other.npc], [{ speaker: READER_SPEAKER, text: 'I need allergy pills.' }]).user).not.toContain(field)
  other.reply([quote])
  expect(currentPreference(other.npc)).toBe('condoms')
})

it('requires a valid decision and the quoted NPC reply, then uses it in future prompts', () => {
  const { npc, dm, reply } = discussion()
  reply(['Tonight only.'])
  reply(['Tonight only.'], 'pills', 'Tonight only.')
  reply([quote], 'none')
  reply([quote], 'invalid')
  on = false
  reply([quote])
  on = true
  expect(currentPreference(npc)).toBe('condoms')
  reply([quote])
  expect(currentPreference(npc)).toBe('pills')
  expect(baseline(npc)).toBe('condoms')
  expect(dm('Hi').user).toContain('prefers birth control pills')
})

it('takes a preference told in any words, and a change only on theirs', () => {
  const { npc, reply } = discussion()
  reply(['Always. No exceptions, okay?'], 'condoms', '')
  expect(knownPreference(npc)).toBe('condoms')
  reply(['Fine by me.'], 'flexible', '')
  expect(currentPreference(npc)).toBe('condoms')
  reply(['Okay. Either way is fine with me now. Really.'], 'flexible', 'Either way is fine with me now.')
  expect(currentPreference(npc)).toBe('flexible')
})

it('uses the existing one-on-one scene ledger and checks the speaker before saving', () => {
  const { ledger, npc } = discussion()
  expect(ledger().schema.schema.required).toContain(field)
  expect(ledger([npc, character()]).user).not.toContain(field)
  expect(ledger([npc], [{ speaker: READER_SPEAKER, text: 'Hi' }]).user).not.toContain(field)
  const result = mergeLedgerReplies({ ...decision, memories: [] }, {})
  const before = game()
  const ctx = { before, closingCast: [npc], ledger: result }
  slotSettled({ ...ctx, before: { ...before, sceneLog: [{ speaker: READER_SPEAKER, text: quote }] } })
  slotSettled({ ...ctx, closingCast: [npc, character()] })
  expect(currentPreference(npc)).toBe('condoms')
  slotSettled(ctx)
  expect(currentPreference(npc)).toBe('pills')
  expect(baseline(npc)).toBe('condoms')
})

it('shows the tab before and after the encounter milestone, including strangers and former partners', () => {
  const { info, npc } = discussion()
  const tabs = (isContact: boolean) => contactTabs({ charId: npc.charId, isContact }).map(row => row.tab.id)
  info.flags.isLover = true
  expect(tabs(true)).toEqual([id])
  info.flags.isLover = info.flags.hasCrush = false
  info.flags.hadSex = true
  expect(tabs(false)).toEqual([id])
  info.flags.brokenUp = 1
  expect(tabs(true)).toEqual([id])
  on = false
  expect(tabs(true)).toEqual([])
  on = true
  expect(tabs(false)).toEqual([id])
  info.flags.hadSex = false
  expect(tabs(true)).toEqual([id])
})

it('keeps pre-contact records private until the contact is added', () => {
  const { npc } = discussion(false)
  const charId = npc.charId
  const { tab } = contactTabs({ charId, isContact: false })[0]
  const panel = (isContact: boolean) => renderToStaticMarkup(createElement(tab.Panel, { charId, isContact, theme: 'day' }))
  const original = relationships.read()
  const locked = panel(false)
  try {
    relationships.set({ ...original, overrides: { [charId]: 'pills' }, sharedPills: { [charId]: true },
      gifts: [{ to: charId, item: 'blindfold', term: 0, slot: 12, season: 'spring' }] })
    expect(panel(false)).toBe(locked)
    expect(panel(true)).toContain(labels.pills)
    expect(panel(false)).toBe(locked)
  } finally {
    relationships.set(original)
  }
})

it('keeps a default private until disclosed and persists knowledge without an override', () => {
  const { npc, info, reply, dm } = discussion(false)
  info.flags.hadSex = true
  expect(dm('Protection?').user).toContain(field)
  expect(knownPreference(npc)).toBeUndefined()
  const statement = 'I always require condoms.'
  reply(['I am not saying.'], 'none', '')
  expect(knownPreference(npc)).toBeUndefined()
  reply([statement], 'condoms', statement)
  expect(knownPreference(npc)).toBe('condoms')
  expect(relationships.read().overrides[npc.charId]).toBeUndefined()
  const saved = JSON.parse(JSON.stringify(game().toGameSave()))
  game().loadSave(saved, playthroughRecord(), { [npc.charId]: npc })
  expect(knownPreference(npc)).toBe('condoms')
  expect(knownPreference(character({ ...npc, ...editorWrites(npc, () => 'pills') }))).toBeUndefined()
  delete saved.ex[id]
  game().loadSave(saved, playthroughRecord(), {})
  expect(knownPreference(npc)).toBeUndefined()
})

it('supplies first-encounter context without revealing the preference early, then accepts a first-scene disclosure', () => {
  const { npc, info, ledger, state } = discussion(false)
  const scene = (text: string) => buildScenePrompt([npc], text, state, 'SETTING', 'READER').user
  expect(scene('Say hi')).not.toContain('requires condoms')
  expect(scene('What about protection?')).toContain('requires condoms')
  expect(contactTabs({ charId: npc.charId, isContact: false })).toHaveLength(1)
  expect(knownPreference(npc)).toBeUndefined()
  expect(ledger().user).toContain(field)
  const before = game()
  const after = { ...info, flags: { ...info.flags, hadSex: true } }
  useGameStore.setState({ charInfo: { [npc.charId]: after } })
  const key = charKeyOf(npc.firstName, npc.lastName)
  slotSettled({ before, closingCast: [npc], ledger: {
    ...decision, acts: [{ kind: 'sex', chars: [key], inPublic: false }]
  } })
  expect(knownPreference(npc)).toBe('pills')
  expect(relationships.read().last[npc.charId]).toMatch(/^\d+\/\d+$/)
  expect(contactTabs({ charId: npc.charId, isContact: false })).toHaveLength(1)
})

it.each(['he', 'she', 'they'] as const)('shows live Velvet package counts on the player profile for %s', playerPronouns => {
  useGameStore.setState({ playerPronouns })
  on = false
  expect(profileTabs()).toEqual([])
  on = true
  const [entry] = profileTabs()
  expect(entry.modId).toBe(id)
  const products = shopCatalog([{ modId: id, vendor: velvet }]).shelves.get('mod:' + id)!
  const ids = products.map(item => item.id)
  const seen: string[] = []
  const itemCount = (key: string) => key === ids[0] ? 7 : 0
  const html = renderToStaticMarkup(createElement(entry.tab.Panel, { theme: 'day', itemCount }))
  expect(html.includes('Cycle tracker')).toBe(playerPronouns === 'she')
  expect(html).not.toContain('%')
  const inventory = renderToStaticMarkup(createElement(Inventory, {
    itemCount: (key: string) => { seen.push(key); return itemCount(key) }
  }))
  expect(seen).toEqual(ids)
  expect(inventory).toContain('Classic Condoms')
  expect(inventory).toContain('×21')
  expect(inventory).toContain('7 sealed')
  expect(inventory).not.toContain('×0')
})

it('matches every native mood index over two cycles and all game balance bands', () => {
  expect(MOOD_CYCLE_LENGTH).toBe(30)
  for (let date = -1; date < 60; date++) {
    for (let offset = 0; offset < MOOD_CYCLE_LENGTH; offset++) {
      expect(cycleAt(date, offset).day).toBe(moodIndexOf(date, offset) + 1)
    }
  }
  const days = Array.from({ length: 30 }, (_, date) => cycleAt(date, 0))
  expect(days.map(day => day.percent)).toEqual([
    2,2,2,2,5,5,5,5,5,15,15,15,40,40,60,10,2,2,2,2,2,2,2,1,1,1,1,1,1,1
  ])
  expect(days[12]).toMatchObject({ day: 13, phase: 'Follicular', likelihood: 'High', ovulation: 2, period: 18 })
  expect(days[14]).toMatchObject({ phase: 'Ovulation', ovulation: 0, likelihood: 'Very high' })
  expect(days[15].ovulation).toBe(29)
  expect(days[29]).toMatchObject({ period: 1, phase: 'PMS' })
  expect(npcCycle(character({ gender: 'male' }), charInfo(), 14)).toBeUndefined()
  expect(npcCycle(character(), charInfo(), 14)).toEqual(days[14])
  expect(npcCycle(character(), charInfo({ moodCycleOffset: 29 }), 1)).toEqual(days[0])
})

it('seeds old saves once, respects disabling and carries the offset across a 155-day shift', () => {
  const record = playthroughRecord({ playerPronouns: 'she' })
  const clean = JSON.parse(JSON.stringify(game().toGameSave()))
  clean.playthroughId = 'cycle-run'
  delete clean.ex?.[id]
  game().loadSave(clean, record, {})
  on = false
  gameEntered()
  expect(relationships.read().offset).toBeUndefined()
  on = true
  gameEntered()
  const offset = playerOffset(game().playthroughId!)
  expect(relationships.read().offset).toBe(offset)
  const saved = { ...JSON.parse(JSON.stringify(game().toGameSave())), playthroughId: 'cycle-run' }
  game().loadSave(saved, record, {})
  gameEntered()
  expect(relationships.read().offset).toBe(offset)
  const next = carryModSlices({}, { [id]: relationships.read() }, { term: 1, back: 155, characters: {} })
  game().loadSave({ ...clean, ex: next }, record, {})
  gameEntered()
  expect(relationships.read().offset).toBe((offset + 155) % 30)
})

it('saves a stranger’s DM cycle disclosure without accepting pill or preference fields', () => {
  const { npc, state } = setup()
  const info = charInfo({ moodCycleOffset: 14 })
  const charId = npc.charId
  useGameStore.setState({ charInfo: { [charId]: info }, characters: { [charId]: npc } })
  const dm = (text: string) => buildTextingPrompt(npc, info, undefined, text, state, 'READER')
  const ask = 'What day of your cycle is it?'
  expect(dm('Get home safe').schema.schema.required).not.toContain(cycleField)
  for (const cue of ['safe day', 'safe today', 'dangerous day']) {
    const required = dm(cue).schema.schema.required
    expect(required).toContain(cycleField)
    expect(required).not.toContain(field)
    expect(required).not.toContain(pillField)
  }
  expect(dm('Hi').user).not.toContain(cycleField)
  expect(dm(ask).user).toContain('day 15 of a 30-day cycle')
  expect(dm(ask).schema.schema.required).toContain(cycleField)
  const reply = (shared: unknown) =>
    afterDmReply({ character: npc, charId, reply: { messages: ['yes, minato'], ...{ [cycleField]: shared, [pillField]: { action: 'told' }, [field]: { choice: 'condoms' } } } })
  reply(false)
  reply('true')
  expect(relationships.read().sharedCycles[charId]).toBeUndefined()
  reply(true)
  expect(relationships.read().sharedCycles[charId]).toBe(true)
  expect(knownPreference(npc)).toBeUndefined()
  expect(relationships.read().sharedPills[charId]).toBeUndefined()
  expect(dm(ask).user).not.toContain(cycleField)
})

it('supplies one cycle context and keeps an undisclosed overdue pregnancy out of a stranger’s requests', () => {
  const info = charInfo({ moodCycleOffset: 3 })
  const { npc, state } = setup(info)
  useGameStore.setState({ playthroughId: 'cycle', characters: { partner: npc }, charInfo: state.charInfo })
  relationships.set({ ...relationships.read(), term: 0, sharedCycles: {} })
  const requests = (date: number) => {
    const ask = 'When is your period?'
    const now = { ...state, date }
    return [buildScenePrompt([npc], ask, now, 'SETTING', 'READER').user,
      buildTextingPrompt(npc, info, undefined, ask, now, 'READER').user]
  }
  for (const user of requests(0)) {
    expect(user.match(/day 4 of a 30-day cycle/g)).toHaveLength(1)
    expect(user).not.toContain("she's on her period today")
  }
  relationships.set({ ...relationships.read(), couples: { partner: { with: 'bob', on: 11, mark: 'm' } } })
  for (const user of requests(29)) {
    expect(user).not.toMatch(/days late|on her period today|of a 30-day cycle|is pregnant|privateAffairsCycleShared/)
  }
  relationships.set({ ...relationships.read(), couples: {} })
})

it.each([false, true])('saves a stranger’s cycle from her own lines, first encounter %s', first => {
  const info = charInfo({ moodCycleOffset: 3 })
  const { state } = setup(info)
  const npc = character({ charId: first ? 'first-cycle' : 'scene-cycle' })
  const key = charKeyOf(npc.firstName, npc.lastName)
  const quote = 'I started my period today.'
  const lines = [{ speaker: READER_SPEAKER, text: 'Can we talk about your cycle?' }, { speaker: key, text: quote }]
  if (first) lines.push({ speaker: READER_SPEAKER, text: 'We make love.' })
  const charInfoById = { [npc.charId]: info }
  useGameStore.setState({
    playthroughId: 'scene', characters: { [npc.charId]: npc }, charInfo: charInfoById,
    cast: [npc.charId], sceneLog: lines, pendingLines: []
  })
  const request = buildLedgerPrompt([npc], lines, { ...state, charInfo: charInfoById }, 'READER', {
    date: 0, time: 0, season: 'spring', threads: [], characters: { [npc.charId]: npc },
    graduates: [], planned: [], timetable: {}
  })
  expect(request.schema.schema.required).toContain(cycleField)
  expect(request.schema.schema.required).not.toContain(field)
  const ctx = { closingCast: [npc], ledger: { memories: [], [cycleField]: true,
    acts: first ? [{ kind: 'sex' as const, chars: [key], inPublic: false }] : [] } }
  slotSettled({ ...ctx, before: { ...game(), sceneLog: [{ speaker: READER_SPEAKER, text: quote }] } })
  expect(relationships.read().sharedCycles[npc.charId]).toBeUndefined()
  const before = game()
  if (first) useGameStore.setState({ charInfo: { [npc.charId]: { ...info, flags: { ...info.flags, hadSex: true } } } })
  slotSettled({ ...ctx, before })
  expect(relationships.read().sharedCycles[npc.charId]).toBe(true)
  const saved = { ...JSON.parse(JSON.stringify(game().toGameSave())), playthroughId: 'scene' }
  game().loadSave(saved, playthroughRecord(), { [npc.charId]: npc })
  expect(relationships.read().sharedCycles[npc.charId]).toBe(true)
})

function freshRun(playerPronouns: 'he' | 'she' | 'they' = 'she') {
  const record = playthroughRecord({ playerPronouns })
  const itemId = 'mod:private-affairs:pills'
  const save = { ...game().toGameSave(), date: 2, time: 0, playthroughId: 'health',
    inventory: [{ itemId, count: 2 }], ex: {} }
  game().loadSave(JSON.parse(JSON.stringify(save)), record, {})
  gameEntered()
  return { record, start: () => packageOffer(itemId, () => true) }
}

it.each(['he', 'they'] as const)('offers no pills for %s', pronouns => {
  expect(freshRun(pronouns).start()).toBeNull()
})

it('starts one pack, saves it, reminds once, refills overnight and expires without inventory', () => {
  const { record, start } = freshRun()
  const button = start()!
  expect(button.use()).toBe(true)
  expect(button.use()).toBe(false)
  expect(start()).toBeNull()
  expect(remaining(2)).toBe(28)
  expect([2, 4, 5].map(date => readerCovered(date))).toEqual([false, false, true])
  expect(game().inventory[0].count).toBe(1)
  const save = { ...game().toGameSave(), playthroughId: 'health' }
  game().loadSave(JSON.parse(JSON.stringify(save)), record, {})
  expect(remaining(3)).toBe(27)
  const end = (date: number, time: 0 | 1 = 1) => {
    useGameStore.setState({ date, time })
    slotSettled({ before: game(), ledger: null, closingCast: [] }, spendPackage)
  }
  vi.mocked(bunnybotSays).mockClear()
  end(26)
  end(26)
  expect(bunnybotSays).toHaveBeenCalledTimes(1)
  end(29, 0)
  expect(remaining(29)).toBe(1)
  end(29)
  end(29)
  expect(remaining(30)).toBe(28)
  expect(game().inventory).toHaveLength(0)
  end(57)
  expect(remaining(58)).toBe(0)
  expect([58, 60, 61].map(date => readerCovered(date))).toEqual([true, true, false])
  expect(start()).toBeNull()
})

it('separates NPC pill use, disclosure and preference, ignoring hypothetical and fabricated replies', () => {
  freshRun('he')
  const info = charInfo()
  info.flags.benefits = true
  const { npc, state } = setup(info)
  const charId = npc.charId
  useGameStore.setState({ chars: [charId], characters: { [charId]: npc }, charInfo: state.charInfo })
  gameEntered()
  const initial = npcPills(npc)
  expect(typeof relationships.read().pills[charId]).toBe('boolean')
  expect(npcPills({ ...npc, gender: 'male' })).toBe(false)
  const dm = (text: string) => buildTextingPrompt(npc, info, undefined, text, { ...state, readerPronouns: 'he' }, 'READER')
  expect(dm('Hello').user).toContain(initial ? 'is taking birth control pills' : 'is not taking birth control pills')
  expect(dm('Hello').user).not.toContain(pillField)
  expect(dm('Are you taking pills?').schema.schema.required).toContain(pillField)
  const say = (action: string, text: string, quote = text) => afterDmReply({
    charId, character: npc, reply: { messages: [text], ...{ [pillField]: { action, quote } } }
  })
  say('start', 'Maybe I will start pills tomorrow.')
  say('stop', 'No.', 'I stopped taking pills.')
  expect(relationships.read().sharedPills[charId]).toBeUndefined()
  // The model's word is enough that she told of it, whatever she said.
  say('none', 'Mmh...')
  expect(relationships.read().sharedPills[charId]).toBeUndefined()
  say('told', 'Mmh... nope. Not a single thing, Minato.', '')
  expect(relationships.read().sharedPills[charId]).toBe(true)
  expect(npcPills(npc)).toBe(initial)
  relationships.set({ ...relationships.read(), sharedPills: {} })
  say(initial ? 'active' : 'inactive', initial ? 'I take the pill.' : 'I am not on the pill.')
  expect(relationships.read().sharedPills[charId]).toBe(true)
  say('stop', 'I stopped taking the pill.')
  expect(npcPills(npc)).toBe(false)
  // Taken back before it counted, it is as if she never had.
  const covered = (date: number) => npcCovered(npc, date)
  const today = game().date
  relationships.set({ ...relationships.read(), pills: { [charId]: true }, pillsFrom: {} })
  say('stop', 'okay i will stop the pills from now on')
  expect([0, 2, 3].map(more => covered(today + more))).toEqual([true, true, false])
  say('start', 'I started taking birth control pills today.')
  expect([0, 3].map(more => covered(today + more))).toEqual([true, true])
  relationships.set({ ...relationships.read(), pills: { [charId]: false }, pillsFrom: {} })
  say('start', 'I started taking birth control pills today.')
  expect([npcPills(npc), covered(today), covered(today + 2), covered(today + 3)]).toEqual([true, false, false, true])
  expect(currentPreference(npc)).toBe('condoms')
  expect(game().inventory[0].count).toBe(2)
})

function encounter(player: 'he' | 'she' | 'they' = 'she', male = true) {
  const { record } = freshRun(player)
  const info = charInfo()
  info.flags.hadSex = true
  const { npc, state } = setup(info, male ? 'male' : undefined)
  const key = charKeyOf(npc.firstName, npc.lastName)
  const inventory = [{ itemId: 'mod:private-affairs:classic', count: 1 }]
  useGameStore.setState({ chars: [npc.charId], characters: { partner: npc }, charInfo: state.charInfo, inventory })
  gameEntered()
  const bag = { classic: 1, premium: 0, oil: 0, lubricant: 0, blindfold: 0, vibrator: 0 }
  relationships.set({ ...relationships.read(), stock: { partner: { term: 0, day: 2, total: { ...bag }, bag } } })
  const run = (condom: string, text: string, kind = 'vaginal', speaker = '', date = 2, sex = true) => {
    const row = { partner: key, kind, condom, actLine: text, condomLine: text }
    const ledger = { privateAffairsEncounters: [row, row], acts: sex ? [{ kind: 'sex' as const, chars: [key], inPublic: false }] : [] }
    const before = { ...game(), date, sceneLog: [{ speaker, text }], pendingLines: [] }
    slotSettled({ before, closingCast: [npc], ledger }, spendPackage)
    return relationships.read().outcomes.partner
  }
  return { run, record, npc, state }
}

const classic = 'They used the reader’s classic condom during intercourse.'
const bare = 'They had vaginal intercourse without a condom.'

it('extends the existing ledger and supplies the actual available units to a scene', () => {
  const { ledger, npc, state } = discussion()
  expect(ledger().schema.schema.required).toContain('privateAffairsEncounters')
  const prompt = buildScenePrompt([npc], 'Condoms?', { ...state, itemCounts: { 'mod:private-affairs:premium': 2 } }, 'SETTING', 'READER')
  expect(prompt.user).toContain('premium 6')
})

it('charges surviving reader use once, saves two loose units and runs out after three', () => {
  const { run, record } = encounter()
  expect(run('classic', classic, 'vaginal', '', 2, false)).toBeUndefined()
  expect(run('classic', classic)).toMatchObject({ condom: 'classic', percent: 0 })
  run('classic', classic)
  expect(game().inventory).toHaveLength(0)
  expect(relationships.read().classic).toBe(2)
  game().loadSave(JSON.parse(JSON.stringify(game().toGameSave())), record, {})
  expect(relationships.read().classic).toBe(2)
  expect(run('reader', classic, 'vaginal', '', 3).condom).toBe('classic')
  expect(run('classic', classic, 'vaginal', '', 4).condom).toBe('classic')
  expect(run('classic', classic, 'vaginal', '', 5).percent).toBeNull()
})

it.each([
  ['classic', classic, READER_SPEAKER], ['classic', 'They refused to use a classic condom.', ''],
  ['classic', 'Could we use a classic condom?', ''], ['premium', 'They used the reader’s premium condom.', ''],
  ['classic', 'They discussed a classic condom.', '']
])('ignores uncertain or unavailable %s evidence %s from %s', (source, text, speaker) => {
  const { run } = encounter()
  expect(run(source, text, 'vaginal', speaker).percent).toBeNull()
  expect(game().inventory[0].count).toBe(1)
})

function settleRows(pairs: [string, string, string][], extra: string[] = []) {
  const { npc } = encounter('he', false)
  useGameStore.setState({ charInfo: { partner: { ...game().charInfo.partner, moodCycleOffset: 12 } } })
  relationships.set({ ...relationships.read(), pills: { partner: false } })
  const partner = charKeyOf(npc.firstName, npc.lastName)
  const ledger = {
    acts: [{ kind: 'sex' as const, chars: [partner], inPublic: false }],
    privateAffairsEncounters: pairs.map(([condom, condomLine, actLine]) => ({ partner, kind: 'vaginal', condom, condomLine, actLine }))
  }
  const sceneLog = [...extra, ...pairs.flatMap(([, line, act]) => [line, act])].map(text => ({ speaker: '', text }))
  slotSettled({ before: { ...game(), date: 2, sceneLog }, closingCast: [npc], ledger }, spendPackage)
  return relationships.read().outcomes.partner
}

it.each([
  ['classic', 'You roll on one of your classic condoms.', 0],
  ['classic', 'Without a word you put on one of your classic condoms.', 0],
  ['partner', 'You use the condom she brought.', 0],
  ['none', 'You leave the condom in the drawer.', 60],
  ['none', 'You did not even put one on.', 60],
  ['classic', 'You tear the classic wrapper and roll the latex down.', 0],
  ['none', 'You roll on one of your classic condoms.', null],
  ['none', 'Next time, no condom.', null],
  ['classic', 'You offer one of your classic condoms.', null],
  ['classic', 'You do not put on the classic condom.', null]
])('reads natural wording for %s from "%s" unless the quote disputes it', (source, line, percent) => {
  expect(settleRows([[source, line, 'She pulls you inside her.']]).percent).toBe(percent)
  expect(relationships.read().classic).toBe(source === 'classic' && percent === 0 ? 2 : 0)
})

it('keeps the riskiest encounter of a scene and distrusts a label the scene contradicts', () => {
  const bareRow: [string, string, string] = ['none', bare, bare]
  const safeRow: [string, string, string] = ['classic', 'Later you put on one of your classic condoms.', 'She pulls you inside her again.']
  expect(settleRows([bareRow, safeRow])).toMatchObject({ condom: 'none', percent: 60 })
  expect(relationships.read().classic).toBe(2)
  expect(settleRows([['none', 'You drop the condom.', 'She pulls you inside her.']], ['You roll on a condom.']).percent).toBeNull()
})

it('keeps NPC supplies independent and distinguishes other encounters from exposure', () => {
  const { run } = encounter()
  expect(run('partner', 'They used the partner’s own condom.').percent).toBe(0)
  expect(relationships.read().stock.partner.total.classic).toBe(0)
  expect(run('partner', 'They used the partner’s own condom.', 'vaginal', '', 3).percent).toBeNull()
  expect(game().inventory[0].count).toBe(1)
  expect(run('none', bare, 'nonpenetrative', '', 4).percent).toBe(0)
  expect(run('none', bare, 'other', '', 5).percent).toBe(0)
  expect(run('none', bare, 'unclear', '', 6).percent).toBeNull()
})

it('puts only an unprotected encounter up for conception, for whoever could conceive', () => {
  const chances = () => relationships.read().chances.map(c => c.carrier)
  encounter().run('classic', classic)
  expect(chances()).toEqual([])
  encounter().run('none', bare)
  expect(chances()).toEqual(['@reader'])
  const other = encounter('he', false)
  relationships.set({ ...relationships.read(), pills: { partner: false } })
  other.run('none', bare)
  expect(chances()).toEqual(['partner'])
  other.run('none', bare)
  expect(chances()).toHaveLength(1)
})

it('uses the applicable cycle only without active contraception', () => {
  const { run } = encounter()
  expect(run('none', bare).percent).toBe(cycleAt(2, relationships.read().offset!).percent)
  relationships.set({ ...relationships.read(), until: 7 })
  expect(run('none', bare, 'vaginal', '', 3).percent).toBe(0)
  const other = encounter('he', false)
  relationships.set({ ...relationships.read(), pills: { partner: false } })
  expect(other.run('none', bare).percent).toBeGreaterThan(0)
  relationships.set({ ...relationships.read(), pills: { partner: true } })
  expect(other.run('none', bare, 'vaginal', '', 3).percent).toBe(0)
  expect(relationships.read().sharedPills.partner).toBeUndefined()
  expect(encounter('he').run('none', bare).percent).toBe(0)
  expect(encounter('they').run('none', bare).percent).toBeNull()
})

it('spends a personal bottle on confirmed use only, independently of the sex milestone', () => {
  const { npc } = encounter()
  const quote = 'They applied the reader’s massage oil.'
  const inventory = [{ itemId: 'mod:private-affairs:oil', count: 2 }]
  useGameStore.setState({ inventory })
  const row = { item: 'oil', quote }
  const ledger = { acts: [], privateAffairsItems: [row, row] }
  const pay = (speaker: string, date: number) => slotSettled({
    before: { ...game(), date, sceneLog: [{ speaker, text: quote }] }, closingCast: [npc], ledger
  }, spendPackage)
  pay(READER_SPEAKER, 2)
  expect(game().inventory[0].count).toBe(2)
  pay('', 3)
  pay('', 3)
  expect(game().inventory[0].count).toBe(1)
  expect(relationships.read().last.partner).toBeUndefined()
})

it('rejects cut evidence, group misattribution and duplicate settlement', () => {
  const { npc } = encounter()
  const other = character({ firstName: 'Una', lastName: 'West', charId: 'other' })
  const key = charKeyOf(npc.firstName, npc.lastName)
  const line = 'Una and the reader used the reader’s classic condom.'
  const row = { partner: key, kind: 'other', condom: 'classic', actLine: line, condomLine: line }
  const ledger = { acts: [{ kind: 'sex' as const, chars: [key], inPublic: false }], privateAffairsEncounters: [row] }
  const before = { ...game(), sceneLog: [{ speaker: '', text: line }] }
  slotSettled({ before, closingCast: [npc, other], ledger }, spendPackage)
  slotSettled({ before: { ...before, date: 3, sceneLog: [] }, closingCast: [npc], ledger }, spendPackage)
  expect(relationships.read().outcomes.partner.condom).toBe('unclear')
  expect(relationships.read().outcomes.other).toBeUndefined()
  expect(game().inventory[0].count).toBe(1)
})

it('labels only the player’s own period, on the date the landing shows', () => {
  const label = (date: number) => renderToStaticMarkup(createElement(PeriodStatus, { Status: ({ children }) => children, date }))
  freshRun('she')
  relationships.set({ ...relationships.read(), offset: 0 })
  expect([29, 30, 33, 34].map(date => label(date) !== '')).toEqual([false, true, true, false])
  for (const pronouns of ['he', 'they'] as const) {
    freshRun(pronouns)
    expect(Array.from({ length: 30 }, (_, date) => label(date)).join('')).toBe('')
  }
})

function quietScene(habit: 'ask' | 'condoms' | 'without', preference: 'condoms' | 'pills' | 'unprotected' | 'flexible',
  { player = 'he', male = false, stock = 1, lines = [] as string[], onPills = false, playerText = '' }: {
    player?: 'he' | 'she' | 'they'; male?: boolean; stock?: number; lines?: string[]; onPills?: boolean; playerText?: string
  } = {}) {
  const { npc, record } = encounter(player, male)
  const act = 'You sleep together, slow and quiet.'
  const partner = charKeyOf(npc.firstName, npc.lastName)
  useGameStore.setState({
    charInfo: { partner: { ...game().charInfo.partner, moodCycleOffset: 12 } },
    inventory: stock ? [{ itemId: 'mod:private-affairs:classic', count: stock }] : []
  })
  changePreference('partner', preference)
  relationships.set({ ...relationships.read(), habit, offset: 12, pills: { partner: onPills && !male }, until: onPills && male ? 20 : undefined })
  const ledger = {
    acts: [{ kind: 'sex' as const, chars: [partner], inPublic: false }],
    privateAffairsEncounters: [{ partner, kind: 'unclear', condom: 'unclear', actLine: act, condomLine: '' }]
  }
  const sceneLog = [...(playerText ? [{ speaker: READER_SPEAKER, text: playerText }] : []), ...[...lines, act].map(text => ({ speaker: '', text }))]
  const settle = () => slotSettled({ before: { ...game(), date: 2, sceneLog }, closingCast: [npc], ledger }, spendPackage)
  settle()
  return { settle, record, result: relationships.read().outcomes.partner }
}

it('lets the reader’s default decide only a scene that never mentions protection, and charges once', () => {
  expect(quietScene('ask', 'flexible').result).toEqual({ kind: 'unclear', condom: 'unclear', percent: null })
  const safe = quietScene('condoms', 'flexible')
  expect(safe.result).toMatchObject({ condom: 'classic', percent: 0, assumed: true })
  safe.settle()
  expect(relationships.read().classic).toBe(2)
  game().loadSave(JSON.parse(JSON.stringify(game().toGameSave())), safe.record, {})
  expect(relationships.read()).toMatchObject({ habit: 'condoms', outcomes: { partner: { assumed: true } } })
  expect(quietScene('condoms', 'flexible', { stock: 0 }).result.condom).toBe('unclear')
  for (const spoken of [{ lines: ['She asks about a condom.'] }, { playerText: 'I look for protection.' }]) {
    expect(quietScene('without', 'flexible', spoken).result.condom).toBe('unclear')
    expect(quietScene('condoms', 'flexible', spoken).result.condom).toBe('unclear')
    expect(game().inventory[0].count).toBe(1)
  }
  const withdrawal = { lines: ['She asks you to pull out later.'] }
  expect(quietScene('without', 'flexible', withdrawal).result.condom).toBe('none')
  expect(quietScene('condoms', 'flexible', withdrawal).result.condom).toBe('unclear')
})

it.each([
  ['flexible', {}, 60], ['unprotected', {}, 60], ['condoms', {}, null],
  ['pills', {}, null], ['pills', { onPills: true }, null],
  ['flexible', { player: 'she', male: true }, 60], ['flexible', { player: 'she', male: true, onPills: true }, 0],
  ['pills', { player: 'she', male: true, onPills: true }, 0], ['pills', { player: 'she', male: true }, null],
  ['flexible', { player: 'she' }, 0], ['flexible', { player: 'they' }, null]
] as const)('goes without only where a partner preferring %s would, given %o', (preference, options, percent) => {
  expect(quietScene('without', preference, options).result.percent).toBe(percent)
})

it('keeps the default across a semester and reads an unknown one as deciding each time', () => {
  quietScene('without', 'flexible')
  const { data } = game().toGameSave().ex![id]
  const carried = carryModSlices({}, { [id]: data }, { term: 0, back: 90, characters: {} })
  const clean = JSON.parse(JSON.stringify(game().toGameSave()))
  game().loadSave({ ...clean, ex: carried }, playthroughRecord(), {})
  expect(relationships.read().habit).toBe('without')
  game().loadSave({ ...clean, ex: { [id]: { v: '0', data: { habit: 'constructor' } } } }, playthroughRecord(), {})
  expect(relationships.read().habit).toBe('ask')
})

it('names the default to a scene only when it can apply', () => {
  const woman = character()
  const man = character({ gender: 'male' })
  const line = (habit: 'ask' | 'condoms' | 'without', cast = [woman], reader: 'he' | 'she' = 'he', count = 1) => {
    relationships.set({ ...relationships.read(), habit, classic: 0, premium: 0 })
    return habitLine(cast, reader, { 'mod:private-affairs:classic': count })
  }
  expect([line('ask'), line('condoms', [woman], 'he', 0), line('without', [woman], 'she')]).toEqual(['', '', ''])
  expect([line('condoms'), line('without'), line('without', [man], 'she')].every(Boolean)).toBe(true)
})

it('remembers a condom that went out with a turn, and not one put back before', () => {
  for (const sent of [true, false]) {
    const { settle } = quietScene('without', 'flexible')
    useGameStore.setState({ sceneMods: { [id]: 'classic' } })
    if (sent) {
      sceneCallTags({} as never)
      sceneReplyLanded({ at: 0, reply: {}, modReply: {} } as never)
    } else sceneCut({ length: 0 })
    relationships.set({ ...relationships.read(), slot: undefined })
    settle()
    expect(relationships.read().outcomes.partner.condom).toBe(sent ? 'unclear' : 'none')
  }
})

it('takes her word for a decision on her pills, and no maybe, wish or later day', () => {
  freshRun('he')
  const info = charInfo()
  info.flags.benefits = true
  const { npc, state } = setup(info)
  const charId = npc.charId
  useGameStore.setState({ chars: [charId], characters: { [charId]: npc }, charInfo: state.charInfo })
  const stops = (text: string) => {
    relationships.set({ ...relationships.read(), pills: { [charId]: true }, pillsFrom: {} })
    afterDmReply({ charId, character: npc, reply: { messages: [text], ...{ [pillField]: { action: 'stop', quote: text } } } })
    return !npcPills(npc)
  }
  for (const text of ['okay i am not taking it anymore', 'yes i stopped taking it now as your request', 'i will stop the pills', 'I’ll stop. From now on.', 'I don’t take them anymore, they gave me headaches.', 'no more pills', 'I will not take it again']) expect([text, stops(text)]).toEqual([text, true])
  for (const text of ['maybe i’ll stop', 'I will not stop.', 'I’ll stop next month', 'i’ll stop after finals', 'I want to stop', 'If you want, I’ll stop.', 'should I stop?', 'I’m not on the pill.', 'I almost stopped once']) expect([text, stops(text)]).toEqual([text, false])
})

it('has a girl the reader sleeps with start or stop the pill with one new cycle in eight, once she has texted so', () => {
  freshRun('he')
  const { npc } = setup(charInfo())
  const info = charInfo()
  info.flags.hadSex = info.flags.isLover = true
  const girls = Array.from({ length: 400 }, (_, i) => ({ ...npc, charId: `girl${i}` }))
  const seen = (one: typeof npc, of = info) => Array.from({ length: 120 }, (_, date) => date).filter(date => cycleTurn(one, of, date))
  const days = girls.map(one => seen(one))
  const changes = days.flat().length / 5
  expect(changes / (girls.length * 4)).toBeGreaterThan(0.1)
  expect(changes / (girls.length * 4)).toBeLessThan(0.15)
  expect(girls.flatMap(one => seen(one, charInfo()))).toEqual([])
  const at = days.findIndex(all => all.length)
  const [day] = days[at]
  const { charId } = girls[at]
  const was = npcPills(girls[at])
  useGameStore.setState({ chars: [charId], characters: { [charId]: girls[at] }, charInfo: { [charId]: info }, date: day, time: 1 })
  const [asked] = modReachOut({ date: day, time: 1, ledger: null, canText: () => true })
  expect(asked?.charId).toBe(charId)
  const told = (said: boolean) => afterReachOut({ charId, reply: { [`privateAffairsPillNews_${charId}`]: said } } as never)
  told(false)
  expect(npcPills(girls[at])).toBe(was)
  told(true)
  expect([npcPills(girls[at]), npcCovered(girls[at], day), npcCovered(girls[at], day + 3)]).toEqual([!was, was, !was])
  expect(cycleTurn(girls[at], info, day)).toBeUndefined()
})

const transferField = 'privateAffairsTransfers'
const mask = 'mod:' + id + ':blindfold'

it('only asks the scene ledger about available gifts, retaining a sent offer until its turn is cut', () => {
  game().reset()
  const { npc, state, ledger } = discussion()
  const named = [{ speaker: READER_SPEAKER, text: 'Here is the blindfold.' }]
  expect(ledger([npc], named).schema.schema.required).not.toContain(transferField)
  Object.assign(state, { itemCounts: { [mask]: 1 } })
  expect(ledger().schema.schema.required).not.toContain(transferField)
  expect(ledger([npc], named).schema.schema.required).toContain(transferField)
  expect(ledger([npc], [{ speaker: READER_SPEAKER, text: 'You can keep it.' }]).schema.schema.required).toContain(transferField)
  useGameStore.setState({ sceneMods: { [id]: { item: 'blindfold' } } })
  sceneCallTags({} as never)
  sceneReplyLanded({ at: 0, reply: {}, modReply: {} } as never)
  expect(ledger().schema.schema.required).toContain(transferField)
  sceneCut({ length: 0 })
  expect(ledger().schema.schema.required).not.toContain(transferField)
})

it('moves one purchased copy only once on a confirmed gift without a sex act, even across reload and semester carry', () => {
  game().reset()
  const { npc } = discussion()
  const key = charKeyOf(npc.firstName, npc.lastName)
  const row = { item: 'blindfold', recipient: key, offer: 'You can keep it. We will use it later.', acceptance: "Thanks, I'll keep it!" }
  const sceneLog = [{ speaker: '', text: 'You put your blindfold away.' }, { speaker: READER_SPEAKER, text: row.offer }, { speaker: key, text: row.acceptance }]
  useGameStore.setState({ inventory: [{ itemId: mask, count: 2 }], sceneLog, date: 2, time: 1 })
  const ctx = { before: game(), closingCast: [npc], ledger: { acts: [], [transferField]: [row, row] } }
  slotSettled(ctx, spendPackage)
  const gift = { item: 'blindfold', to: npc.charId, term: 0, slot: 5, season: ctx.before.calendar.season }
  expect(relationships.read().gifts).toEqual([gift])
  expect(game().inventory[0].count).toBe(1)
  const saved = JSON.parse(JSON.stringify(game().toGameSave()))
  game().loadSave(saved, playthroughRecord({ chars: [npc.charId] }), { [npc.charId]: npc })
  slotSettled(ctx, spendPackage)
  expect(game().inventory[0].count).toBe(1)
  expect(relationships.read().gifts).toEqual([gift])
  const ex = carryModSlices({}, { [id]: saved.ex[id].data }, { term: 0, back: 150, characters: { [npc.charId]: npc } })
  game().loadSave({ ...saved, ex }, playthroughRecord(), {})
  expect(relationships.read().gifts).toEqual([gift])
  const inventory = supplies(relationships.read(), 0)
  expect(inventory.take(npc.charId, true, 'blindfold')).toBe(true)
  expect(inventory.get(npc.charId).total.blindfold).toBe(1)
  expect(relationships.read().term).toBe(1)
})

it('allows a terse direct acceptance but keeps the item on a refusal', () => {
  game().reset()
  const { npc } = discussion()
  const recipient = charKeyOf(npc.firstName, npc.lastName)
  useGameStore.setState({ inventory: [{ itemId: mask, count: 2 }] })
  const offer = 'You can keep my blindfold.'
  for (const acceptance of ['Fine, you keep it.', 'Fine.']) {
    const sceneLog = [{ speaker: READER_SPEAKER, text: offer }, { speaker: recipient, text: acceptance }]
    slotSettled({ before: { ...game(), sceneLog }, closingCast: [npc],
      ledger: { acts: [], ...{ [transferField]: [{ item: 'blindfold', recipient, offer, acceptance }] } } }, spendPackage)
    expect(game().inventory[0].count).toBe(acceptance === 'Fine.' ? 1 : 2)
  }
})

it('keeps stock when a transfer lacks evidence, has competing recipients, is temporary or is reversed', () => {
  game().reset()
  const { npc } = discussion()
  const key = charKeyOf(npc.firstName, npc.lastName)
  const other = character({ charId: 'bea', firstName: 'Bea' })
  const second = charKeyOf(other.firstName, other.lastName)
  const row = { item: 'blindfold', recipient: key, offer: 'You can keep my blindfold.', acceptance: 'Thank you!' }
  const offer = { speaker: READER_SPEAKER, text: row.offer }
  const yes = { speaker: key, text: row.acceptance }
  useGameStore.setState({ inventory: [{ itemId: mask, count: 1 }] })
  const tryGift = (sceneLog: typeof yes[], rows: unknown) => {
    const before = { ...game(), sceneLog }
    slotSettled({ before, closingCast: [npc, other], ledger: { acts: [], ...{ [transferField]: rows } } }, spendPackage)
    expect(game().inventory[0].count).toBe(1)
    expect(relationships.read().gifts).toEqual([])
  }
  tryGift([offer, yes], [null, {}, { ...row, offer: 1 }])
  tryGift([offer], [row])
  tryGift([yes, offer], [row])
  tryGift([offer, { ...yes, speaker: second }], [row])
  tryGift([offer, yes], [row, { ...row, recipient: second }])
  tryGift([offer, yes, { speaker: '', text: 'She hands it back to you.' }], [row])
  tryGift([offer, { ...yes, text: 'No thanks.' }], [{ ...row, acceptance: 'No thanks.' }])
  tryGift([{ ...offer, text: 'Borrow my blindfold.' }, yes], [{ ...row, offer: 'Borrow my blindfold.' }])
  tryGift([{ ...offer, text: 'Keep the blindfold on.' }, yes], [{ ...row, offer: 'Keep the blindfold on.' }])
  tryGift([offer, yes], [{ ...row, item: 'vibrator' }])
  useGameStore.setState({ inventory: [] })
  slotSettled({ before: { ...game(), sceneLog: [offer, yes] }, closingCast: [npc], ledger: { acts: [], ...{ [transferField]: [row] } } }, spendPackage)
  expect(relationships.read().gifts).toEqual([])
})

it('keeps the accepted accessory with the correct group member, excluding replay and created scenes', () => {
  game().reset()
  const { npc } = discussion()
  const other = character({ charId: 'bea', firstName: 'Bea' })
  const recipient = charKeyOf(other.firstName, other.lastName)
  const row = { item: 'vibrator', recipient, offer: 'Bea, the vibrator is yours.', acceptance: 'Bea accepts the gift.' }
  const sceneLog = [{ speaker: READER_SPEAKER, text: row.offer }, { speaker: '', text: row.acceptance }]
  useGameStore.setState({ inventory: [{ itemId: 'mod:' + id + ':vibrator', count: 1 }], sceneLog })
  const ctx = { before: game(), closingCast: [npc, other], ledger: { acts: [], [transferField]: [row] } }
  slotSettled({ ...ctx, before: { ...ctx.before, replaying: {} as never } }, spendPackage)
  slotSettled({ ...ctx, before: { ...ctx.before, createdScene: {} as never } }, spendPackage)
  expect(game().inventory[0].count).toBe(1)
  slotSettled(ctx, spendPackage)
  expect(game().inventory).toEqual([])
  expect(relationships.read().gifts).toMatchObject([{ item: 'vibrator', to: 'bea' }])
})

it('keeps the daily bag inside the same finite supply through saves, weeks and semester changes', () => {
  const { record } = encounter()
  const s = structuredClone(relationships.read())
  s.stock.partner.total.classic = 3
  const preview = supplies(s, 2)
  expect(preview.take('partner', false)).toBe(true)
  expect(preview.take('partner', false)).toBe(false)
  expect(preview.take('partner', true)).toBe(true)
  expect(s.stock.partner.total.classic).toBe(3)
  relationships.set({ ...s, stock: preview.stock })
  game().loadSave(JSON.parse(JSON.stringify(game().toGameSave())), record, {})
  const saved = relationships.read()
  expect(saved.stock.partner).toEqual(preview.stock.partner)
  expect(supplies(saved, 2).take('partner', false)).toBe(false)
  expect(validStock({ ...saved.stock.partner, bag: { ...saved.stock.partner.bag, classic: 2 } })).toBe(false)
  const many = supplies(saved, 6)
  const ids = Array.from({ length: 80 }, (_, i) => 'person' + i)
  for (const who of ids) many.get(who)
  const next = supplies({ ...saved, stock: many.stock }, 7)
  let bought = 0
  for (const who of ids) {
    const prior = many.get(who).total
    const now = next.get(who).total
    const diff = now.classic + now.premium - prior.classic - prior.premium
    expect([0, 3]).toContain(diff)
    if (diff) bought++
    expect(validStock(next.get(who))).toBe(true)
    expect(supplies({ ...saved, stock: next.stock }, 12).get(who).total).toEqual(now)
    expect(supplies({ ...saved, stock: many.stock }, 7).get(who)).toEqual(next.get(who))
  }
  expect(bought).toBeGreaterThan(0)
  expect(bought).toBeLessThan(ids.length)
  const ex = carryModSlices({}, { [id]: saved }, { term: 0, back: 90, characters: {} })
  expect(ex[id].data).toMatchObject({ stock: saved.stock, term: 1 })
})

it('takes only the named owner’s bottle in their room, even on duplicate marks and retries', () => {
  const { npc } = encounter()
  const owner = charKeyOf(npc.firstName, npc.lastName)
  const s = relationships.read()
  const partner = s.stock.partner
  relationships.set({ ...s, stock: { partner: { ...partner, total: { ...partner.total, oil: 1 } } } })
  const quote = `They applied ${npc.firstName}’s massage oil.`
  const row = { owner, quote, item: 'oil' }
  const ledger = { acts: [], privateAffairsItems: [row, row] }
  const before = { ...game(), date: 2, sceneLog: [{ speaker: '', text: quote, bg: owner + '_room' }], pendingLines: [] }
  for (let i = 0; i < 2; i++) slotSettled({ before, closingCast: [npc], ledger }, spendPackage)
  expect(relationships.read().stock.partner.total.oil).toBe(0)
  expect(game().inventory[0].count).toBe(1)
})

it('keeps valid siblings in order and retains the linked vow after a damaged save', () => {
  relationships.set({ ...relationships.read(), vows: { a: true }, babies: { a: [
    { on: -400, came: 'there' }, { on: 12, came: 'break' }
  ] } })
  const saved = JSON.parse(JSON.stringify(game().toGameSave()))
  saved.ex[id].data.babies.a.splice(1, 0, null, { came: 'there' })
  game().loadSave(saved, playthroughRecord({}), {})
  expect(relationships.read().babies.a.map(kid => kid.on)).toEqual([-400, 12])
  expect(relationships.read().vows.a).toBe(true)
})

it('leaves ten playable days on a warning without pausing the pregnancy or reopening a parting', () => {
  const warning = { how: 'family', on: 117, until: 127, now: 'living with her family' }
  const pregnancy = { since: 100, paused: 0, by: '@reader' }
  const next = carryModSlices({}, { [id]: { ...relationships.read(),
    pregnancies: { a: pregnancy, b: pregnancy },
    partings: { a: warning, b: { ...warning, done: true } }
  } }, { term: 0, back: 155, characters: {} })
  game().loadSave({ ...JSON.parse(JSON.stringify(game().toGameSave())), ex: next }, playthroughRecord({}), {})
  const state = relationships.read()
  expect(state.partings.a.until).toBe(10)
  expect(state.partings.b).toMatchObject({ done: true, until: -28 })
  expect(state.pregnancies.a.since).toBe(-55)
})

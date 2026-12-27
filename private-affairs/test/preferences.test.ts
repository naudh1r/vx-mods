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
import { gameEntered, profileTabs, contactTabs, slotSettled, afterDmReply, characterFromDraft, editorFields, editorWrites, promptFields, promptRequired, setHookRules } from '@game/src/renderer/mods/hooks'
import { carryModSlices } from '@game/packages/modkit/src/renderer/saveField'
import { id } from '../src/mod'
import { knownPreference, relationships, baseline, changePreference, currentPreference, draw, labels, valid } from '../src/preferences'
import '../src/renderer'

// Use the real kit dispatch and persistence without booting Electron's window bridge.
vi.mock('@vx/modkit/renderer', async () => {
  const { registerHooks } = await import('@game/src/renderer/mods/hooks')
  const { saveField, recordField } = await import('@game/packages/modkit/src/renderer/saveField')
  const character = (key: string) => game().characters[key]
  const characterInfo = (key: string) => game().charInfo[key]
  const scene = () => ({ cast: game().cast, created: !!game().createdScene, replay: !!game().replaying })
  const { formatNumericGameDate } = await import('@game/src/renderer/prompts/gameDate')
  const gameFacts = () => ({ playthroughId: game().playthroughId, readerPronouns: game().playerPronouns })
  const useClock = () => ({ date: game().date })
  return { gameFacts, useGameFacts: gameFacts, useClock, registerHooks, saveField, recordField, character, characterInfo, scene, formatNumericGameDate, useCharacter: character, useCharacterInfo: characterInfo }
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

it('gates the tab on the encounter milestone alone, including strangers and former partners', () => {
  const { info, npc } = discussion()
  const tabs = (isContact: boolean) => contactTabs({ charId: npc.charId, isContact }).map(row => row.tab.id)
  info.flags.isLover = true
  expect(tabs(true)).toEqual([])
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
  expect(tabs(true)).toEqual([])
})

it('keeps a default private until disclosed and persists knowledge without an override', () => {
  const { npc, info, reply, dm } = discussion(false)
  info.flags.hadSex = true
  expect(dm('Protection?').user).toContain(field)
  expect(knownPreference(npc)).toBeUndefined()
  const statement = 'I always require condoms.'
  reply(['I am not saying.'], 'condoms', statement)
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

it('supplies first-encounter context without unlocking early, then accepts a first-scene disclosure', () => {
  const { npc, info, ledger, state } = discussion(false)
  const scene = (text: string) => buildScenePrompt([npc], text, state, 'SETTING', 'READER').user
  expect(scene('Say hi')).not.toContain('requires condoms')
  expect(scene('What about protection?')).toContain('requires condoms')
  expect(contactTabs({ charId: npc.charId, isContact: false })).toEqual([])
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
  const html = renderToStaticMarkup(createElement(entry.tab.Panel, {
    theme: 'day',
    itemCount: (key: string) => {
      seen.push(key)
      return key === ids[0] ? 7 : 0
    }
  }))
  expect(seen).toEqual(ids)
  expect(html.includes('Cycle tracker')).toBe(playerPronouns === 'she')
  expect(html).not.toContain('%')
  expect(html).toContain('Classic Condoms')
  expect(html).toContain('>7</span>')
  expect(html).toContain('>0</span>')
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
    2,2,2,2,5,5,5,5,5,15,15,15,25,25,30,10,2,2,2,2,2,2,2,1,1,1,1,1,1,1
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

it('limits cycle discovery to a matching NPC statement and keeps it separate from preferences', () => {
  const { npc, state } = setup()
  const info = charInfo({ moodCycleOffset: 14 })
  const charId = npc.charId
  useGameStore.setState({ charInfo: { [charId]: info }, characters: { [charId]: npc } })
  const dm = (text: string) => buildTextingPrompt(npc, info, undefined, text, state, 'READER')
  const ask = 'What day of your cycle is it?'
  expect(dm(ask).user).not.toContain(cycleField)
  info.flags.hadSex = true
  expect(dm('Hi').user).not.toContain(cycleField)
  expect(dm(ask).user).toContain('day 15 of a 30-day cycle')
  expect(dm(ask).schema.schema.required).toContain(cycleField)
  const line = 'I am on day 15 of my cycle.'
  function reply(message: string, quote = message) {
    afterDmReply({ character: npc, charId, reply: { messages: [message], ...{ [cycleField]: quote } } })
  }
  reply('No.', line)
  reply('I will not discuss my cycle.')
  reply('My cycle is private.')
  expect(relationships.read().sharedCycles[charId]).toBeUndefined()
  reply(line)
  expect(relationships.read().sharedCycles[charId]).toBe(true)
  expect(knownPreference(npc)).toBeUndefined()
  expect(dm(ask).user).not.toContain(cycleField)
})

it('checks the NPC speaker at scene settlement before sharing a cycle', () => {
  const info = charInfo({ moodCycleOffset: 0 })
  info.flags.hadSex = true
  const { state } = setup(info)
  const npc = character({ charId: 'scene-cycle' })
  const key = charKeyOf(npc.firstName, npc.lastName)
  const quote = 'I started my period today.'
  const lines = [{ speaker: READER_SPEAKER, text: 'Can we talk about your cycle?' }, { speaker: key, text: quote }]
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
  const ctx = { closingCast: [npc], ledger: { memories: [], [cycleField]: quote } }
  slotSettled({ ...ctx, before: { ...game(), sceneLog: [{ speaker: READER_SPEAKER, text: quote }] } })
  expect(relationships.read().sharedCycles[npc.charId]).toBeUndefined()
  slotSettled({ ...ctx, before: game() })
  expect(relationships.read().sharedCycles[npc.charId]).toBe(true)
  const saved = { ...JSON.parse(JSON.stringify(game().toGameSave())), playthroughId: 'scene' }
  game().loadSave(saved, playthroughRecord(), { [npc.charId]: npc })
  expect(relationships.read().sharedCycles[npc.charId]).toBe(true)
})

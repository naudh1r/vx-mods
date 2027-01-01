import { seededRand } from '@vx/modkit/shared'
import { beforeEach, expect, it, vi } from 'vitest'
import { character, charInfo, playthroughRecord } from '@game/test/fixtures'
import { actWithReader, editMilestones, setHookRules, slotSettled } from '@game/src/renderer/mods/hooks'
import { useGameStore } from '@game/src/renderer/stores/gameStore'
import { spendPackage } from '@game/src/renderer/stores/inventoryActions'
import { id } from '../src/mod'
import { relationships } from '../src/preferences'
import '../src/renderer'

const playing = vi.hoisted(() => ({ cast: ['bob', 'lina'] as readonly string[], lines: [] as string[] }))
vi.mock('@vx/modkit/renderer', async () => {
  const { registerHooks } = await import('@game/src/renderer/mods/hooks')
  const { saveField, recordField } = await import('@game/packages/modkit/src/renderer/saveField')
  const { sceneField } = await import('@game/packages/modkit/src/renderer/sceneField')
  const { formatNumericGameDate, formatShortGameDate } = await import('@game/src/renderer/prompts/gameDate')
  const game = () => useGameStore.getState()
  const gameFacts = () => ({ playthroughId: game().playthroughId, readerPronouns: game().playerPronouns })
  return { registerHooks, saveField, recordField, sceneField, formatNumericGameDate, formatShortGameDate, gameFacts, useGameFacts: gameFacts, openPanel: () => true,
    startStagedScene: async () => {},
    // The game's own, but for the switch it asks first.
    leaveCampus: (_id: string, key: string, leaving: object) => { game().leaveCampus(key, leaving); return { ok: true, data: null } },
    npcRelationships: () => game().npcRelationships, clock: () => ({ date: game().date, time: game().time, season: 'spring' }), scene: () => ({ cast: playing.cast, created: false, replay: false, lines: playing.lines.map(text => ({ speaker: '', text })) }),
    charCommitment: () => null, readerCommitment: (date: number, time: number) => { const plans = game().events.filter(e => e.date === date && e.time === time); return plans.length ? { kind: 'plan', with: plans.flatMap(e => e.charIds) } : null }, freeForInvitation: () => true,
    addMemory: () => {},
    characterInfo: (key: string) => game().charInfo[key], character: (key: string) => game().characters[key],
    conversation: (key: string) => game().bunnyboard.conversations[key], currentRun: () => ({}), saveChanges: async () => ({ ok: true, data: null }),
    rosterIds: ({ alumni } = { alumni: false }) => alumni ? [...game().chars, ...game().alumni] : game().chars, botSays: () => true, bunnybotSays: () => true, useModOption: () => true }
})

const game = useGameStore.getState
const state = () => relationships.read()
const bob = character({ charId: 'bob', firstName: 'Bob', lastName: 'Ray', gender: 'male' }), lina = character({ charId: 'lina', firstName: 'Lina', lastName: 'Moss' })
const settled = { year: charInfo().year, dorm: charInfo().dorm, major: charInfo().major, schedule: {} }
const record = playthroughRecord({ playerPronouns: 'he', chars: ['bob', 'lina'], profiles: { bob: settled, lina: settled } })
const line = 'Bob groans and finishes deep inside Lina.'
const mine = 'You finish deep inside Lina, nothing between you.'

function start(run: number) {
  game().reset()
  const info = (hadSex: boolean) => { const i = charInfo({ nameKnown: true }); i.flags.gaveContactInfo = true; i.flags.hadSex = hadSex; return i }
  game().loadSave({ ...JSON.parse(JSON.stringify(game().toGameSave())), playthroughId: `p${run}`, charInfo: { bob: info(false), lina: info(true) }, ex: {} }, record, { bob, lina })
  // Cycle day 15.
  useGameStore.setState({ date: 44, time: 1 })
  relationships.set({ ...state(), pills: { lina: false }, overrides: { bob: 'unprotected', lina: 'unprotected' } })
}
const act = { kind: 'sex', inPublic: false, chars: ['bob_ray', 'lina_moss'] }
/** A night of the three, with who finished in Lina. */
function night({ his = true, own = true, sex = 'no' as string, quote = '' } = {}) {
  playing.lines = [line, mine]
  const ledger = { acts: [act], privateAffairsWithReader: [{ who: 'bob_ray', kissed: 'no', sex, line: quote }],
    privateAffairsOthers: his ? [{ man: 'bob_ray', woman: 'lina_moss', condom: 'none', finish: 'inside', line }] : [],
    privateAffairsEncounters: own ? [{ partner: 'lina_moss', kind: 'vaginal', condom: 'none', broke: false, actLine: mine, condomLine: mine, bareLine: mine }] : [{ partner: 'lina_moss', kind: 'vaginal', condom: 'none', broke: false, actLine: line, condomLine: '', bareLine: line }] } as never
  slotSettled({ before: { ...game(), cast: ['bob', 'lina'], sceneLog: playing.lines.map(text => ({ speaker: '', text })), pendingLines: [], npcOverlay: null }, ledger, closingCast: [bob, lina] }, spendPackage)
  return ledger
}
function later(days: number) {
  for (let i = 1; i <= days; i++) for (const time of [0, 1] as const) {
    useGameStore.setState({ date: 44 + i, time })
    slotSettled({ before: { ...game(), cast: [], sceneLog: [], pendingLines: [], npcOverlay: null }, ledger: null, closingCast: [] }, spendPackage)
  }
}

beforeEach(() => { setHookRules({ isOn: name => name === id, order: () => 0 }) })

it('counts a night only for who was with the reader, and goes by who they like where it is left open', () => {
  start(0)
  playing.lines = ['Bob pulls you into a kiss.']
  const ask = (likes: string, sex: string, quote = '') => {
    useGameStore.setState({ characters: { lina, bob: { ...bob, attractedTo: { female: likes !== 'men', male: likes !== 'women' } } } })
    return actWithReader({ charId: 'bob', kind: 'sex', charIds: ['bob', 'lina'], ledger: { privateAffairsWithReader: [{ who: 'bob_ray', kissed: 'no', sex, line: quote }] } as never })
  }
  expect(['women', 'both', 'men'].map(one => ask(one, 'unclear'))).toEqual([false, false, true])
  expect(['women', 'both', 'men'].map(one => ask(one, 'no'))).toEqual([false, false, false])
  expect([ask('women', 'yes', 'Bob pulls you into a kiss.'), ask('women', 'yes', 'Something nobody wrote.')]).toEqual([true, false])
  expect(actWithReader({ charId: 'lina', kind: 'sex', charIds: ['bob', 'lina'], ledger: {} as never })).toBe(true)
  useGameStore.setState({ characters: { lina: { ...lina, attractedTo: { female: true, male: true } }, bob } })
  const open = { privateAffairsWithReader: [{ who: 'lina_moss', kissed: 'no', sex: 'unclear', line: '' }] }
  expect(actWithReader({ charId: 'lina', kind: 'sex', charIds: ['bob', 'lina'], ledger: open as never })).toBe(true)
})

it('keeps the shared night on his milestones, where a box takes it off again', () => {
  start(0)
  expect(editMilestones('bob')).toMatchObject({ boxes: [{ label: 'Partner in crime', ticked: false }], hidden: expect.arrayContaining(['sex', 'crush']) })
  expect(editMilestones('lina')).toEqual({ boxes: [], hidden: [] })
  night({ his: false })
  const [box] = editMilestones('bob').boxes
  expect(box.ticked).toBe(true)
  box.onSave(false)
  expect(state().partners).toEqual({})
})

it('has either of two men be the father, and leaves it open only where both could be', () => {
  const seen = new Set<string>()
  for (let run = 0; run < 150; run++) {
    start(run)
    night()
    expect(state().outcomes).toMatchObject({ lina: { condom: 'none', percent: 60 } })
    later(4)
    const { couples, pregnancies } = state()
    expect(pregnancies).toEqual({})
    if (couples.lina) {
      expect(couples.lina).toMatchObject({ with: 'bob', on: 44, fling: true, doubt: { he: true } })
      seen.add(couples.lina.doubt?.mine ? 'mine' : 'his')
    } else seen.add('none')
  }
  expect(seen).toEqual(new Set(['mine', 'his', 'none']))
  // An answer with half of it missing is none.
  start(1)
  slotSettled({ before: { ...game(), cast: ['bob', 'lina'], sceneLog: [], pendingLines: [], npcOverlay: null }, ledger: { acts: [act], privateAffairsOthers: [{ man: 'bob_ray', woman: 'lina_moss', line }, { man: 'lina_moss', woman: 'bob_ray', condom: 'none', finish: 'inside', line }] } as never, closingCast: [bob, lina] }, spendPackage)
  expect(state().near).toEqual({})
  for (let run = 0; run < 150; run++) {
    start(run)
    // What Bob did, told as the reader's.
    night({ own: false })
    expect([state().chances, state().outcomes.lina?.percent ?? null]).toEqual([[], null])
    later(4)
    const roll = seededRand(`${id}:couple:conceive:v1:p${run}:lina:0:89:bob`)()
    expect(!!state().couples.lina).toBe(roll < 0.6)
    expect(state().couples.lina?.doubt).toBeUndefined()
  }
})

it('charges the named supplier for a confirmed NPC pair only once and ignores offers', () => {
  start(4)
  const bag = { classic: 2, premium: 0, lubricant: 0, oil: 0, blindfold: 0, vibrator: 0 }
  const stock = { term: 0, day: 44, bag, total: bag }
  relationships.set({ ...state(), stock: { bob: stock, lina: stock } })
  const proof = 'Bob uses Lina’s condom.'
  const offer = 'Bob offers a condom.'
  playing.lines = [offer, proof, line]
  const row = { man: 'bob_ray', woman: 'lina_moss', condom: 'worn', finish: 'unclear', line, supplier: 'lina_moss', proof }
  const ledger = { acts: [act], privateAffairsOthers: [{ ...row, supplier: 'bob_ray', proof: offer }, row, row] } as never
  const before = { ...game(), cast: ['bob', 'lina'], sceneLog: playing.lines.map(text => ({ speaker: '', text })), pendingLines: [], npcOverlay: null }
  for (let i = 0; i < 2; i++) slotSettled({ before, ledger, closingCast: [bob, lina] }, spendPackage)
  expect(state().stock.bob.total.classic).toBe(2)
  expect(state().stock.lina.total.classic).toBe(1)
})

it('keeps both chances on a shared line only when the reader also participated', () => {
  for (const [quote, shared] of [
    ['You and Bob each had unprotected vaginal sex with Lina.', true],
    ['Lina had unprotected vaginal sex with both Bob and you.', true],
    ['You and Bob had sex with Eva. Bob alone had unprotected vaginal sex with Lina.', false],
    ['You watched Bob have unprotected vaginal sex with Lina.', false],
    ['You and Bob talked before Bob had unprotected vaginal sex with Lina.', false]
  ] as const) {
    start(0)
    playing.lines = [quote]
    const ledger = { acts: [act], privateAffairsWithReader: [{ who: 'bob_ray', sex: 'no' }],
      privateAffairsOthers: [{ man: 'bob_ray', woman: 'lina_moss', condom: 'none', finish: 'unclear', line: quote }],
      privateAffairsEncounters: [{ partner: 'lina_moss', kind: 'vaginal', condom: 'none', actLine: quote, condomLine: quote }] } as never
    const before = { ...game(), cast: ['bob', 'lina'], sceneLog: [{ speaker: '', text: quote }], pendingLines: [], npcOverlay: null }
    slotSettled({ before, ledger, closingCast: [bob, lina] }, spendPackage)
    expect(state().near.lina.with).toBe('bob')
    expect(state().chances.map(c => [c.carrier, c.by, c.percent])).toEqual(shared ? [['lina', '@reader', 60]] : [])
  }
})

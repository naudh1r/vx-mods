import { beforeEach, expect, it, vi } from 'vitest'
import { character, charInfo, playthroughRecord } from '@game/test/fixtures'
import { afterDmReply, afterReachOut, setHookRules, slotSettled } from '@game/src/renderer/mods/hooks'
import { useGameStore } from '@game/src/renderer/stores/gameStore'
import { spendPackage } from '@game/src/renderer/stores/inventoryActions'
import { dinnerBooked, dinnerRequest, dinnerRow } from '../src/family'
import { applyVow, kinFieldOf, kinNews, lifeOf } from '../src/kin'
import { waiting } from '../src/saturdays'
import { stage } from '../src/stage'
import { ledgerRequest } from '../src/decisions'
import { field as encounters } from '../src/encounters'
import { id } from '../src/mod'
import { relationships, type Away, type Baby } from '../src/preferences'
import '../src/renderer'

const remembered = vi.hoisted(() => [] as string[])
const playing = vi.hoisted(() => ({ cast: [] as readonly string[], lines: [] as string[] }))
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
    npcRelationships: () => game().npcRelationships, clock: () => ({ date: game().date, time: game().time, season: 'fall' }), scene: () => ({ cast: playing.cast, created: false, replay: false, lines: playing.lines.map(text => ({ speaker: '', text })) }),
    charCommitment: () => null, readerSick: () => false, readerCommitment: (date: number, time: number) => { const plans = game().events.filter(e => e.date === date && e.time === time); return plans.length ? { kind: 'plan', with: plans.flatMap(e => e.charIds) } : null }, freeForInvitation: () => true,
    addMemory: (_id: string, _key: string, memory: { type: string; desc: string }) => { remembered.push(memory.desc) },
    characterInfo: (key: string) => game().charInfo[key], character: (key: string) => game().characters[key],
    conversation: (key: string) => game().bunnyboard.conversations[key], currentRun: () => ({}), saveChanges: async () => ({ ok: true, data: null }),
    rosterIds: ({ alumni } = { alumni: false }) => alumni ? [...game().chars, ...game().alumni] : game().chars, botSays: () => true, bunnybotSays: () => true, useModOption: () => true }
})

const game = useGameStore.getState
const state = () => relationships.read()
const ann = character({ charId: 'ann', firstName: 'Ann', lastName: 'Vale', backstory: 'Her father had her guarded all her life.' })
const settled = { year: charInfo().year, dorm: charInfo().dorm, major: charInfo().major, schedule: {} }
const record = playthroughRecord({ playerPronouns: 'he', chars: ['ann'], profiles: { ann: settled } })
const kid: Baby = { on: 0, came: 'there', name: 'Leo', sex: 'boy', knows: true, said: true, look: { hair: 'brown', eyes: 'blue' } }

/** Ann out of town, with her child or still expecting it. */
function start(more: Partial<Away> = {}, baby: Partial<Baby> | null = null, lover = false) {
  game().reset()
  const info = charInfo({ nameKnown: true }); Object.assign(info.flags, { gaveContactInfo: true, hadSex: true, isLover: lover })
  game().loadSave({ ...JSON.parse(JSON.stringify(game().toGameSave())), playthroughId: 'k', charInfo: { ann: info }, ex: {} }, record, { ann })
  game().leaveCampus('ann', { how: 'was expelled from Venus University after a hearing', now: 'living with her aunt' })
  relationships.set({ ...state(), away: { ann: { last: -120, stand: 'heart', ...more } }, asks: { ann: 0 },
    ...(baby ? { babies: { ann: [{ ...kid, ...baby }] } } : { pregnancies: { ann: { since: -60, paused: 0, by: '@reader', mark: 'm', day: 14 } }, told: { ann: '9/1' } }) })
  remembered.length = 0
}
const at = (date: number, time: 0 | 1) => { useGameStore.setState({ date, time }) }
function slot(date: number, time: 0 | 1, cast: string[] = [], ledger: object = {}) {
  at(date, time)
  slotSettled({ before: { ...game(), cast, sceneLog: [], pendingLines: [], npcOverlay: null }, ledger: { acts: [], ...ledger } as never, closingCast: cast.length ? [ann] : [] }, spendPackage)
}

beforeEach(() => { setHookRules({ isOn: name => name === id, order: () => 0 }) })

const strict = { privateAffairsFamily: { kind: 'strict', who: 'A rich father who has had her guarded.', heads: ['father'] } }
/** Asked of her family on day 5, long after she told the reader. */
function met(kind: object = strict, lover = false) {
  start({}, null, lover)
  relationships.set({ ...state(), toldAt: { ann: 0 } })
  slot(5, 0, ['ann'], kind)
}
const invited = () => {
  at(9, 0)
  expect(kinNews('ann', 9)?.topic).toBe('dinner')
  afterReachOut({ charId: 'ann', reply: { char: 'ann', texts: ['x'], [kinFieldOf('ann', 'dinner')]: true } } as never)
}
/** The dinner on day 12, with how the reader answered. */
function dinner(manners: string[], rude = false) {
  at(12, 1)
  stage.set({ item: null, dinner: { who: 'ann', notes: [{ at: 1, answers: manners.map((manner, i) => ({ question: (['plan', 'care', 'her'] as const)[i], manner: manner as never })), ...(rude ? { rude: true as const } : {}) }] } })
  slot(12, 1, ['ann'])
  stage.set({ item: null })
  return state().families.ann.result
}

it('has her family by her backstory, once, and none where it has none', () => {
  met()
  expect(state().families.ann).toEqual({ kind: 'strict', who: 'A rich father who has had her guarded.', heads: ['father'], since: 5 })
  slot(6, 0, ['ann'], { privateAffairsFamily: { kind: 'warm', who: 'A sweet grandmother.', heads: ['grandmother'] } })
  expect(state().families.ann.kind).toBe('strict')
  met({ privateAffairsFamily: { kind: 'warm', who: 'They are nice.', heads: ['butler'] } })
  expect([state().families.ann.kind, kinNews('ann', 40)]).toEqual(['nothing', undefined])
  met({ privateAffairsFamily: { kind: 'broken', who: 'Her parents gave her up.', heads: [] } })
  expect([kinNews('ann', 9)?.topic, lifeOf('ann', { privateAffairsKinNext_ann: 'family', privateAffairsKinNow_ann: 'living with her parents' }, 20)?.how]).toEqual(['alone', 'someone'])
})

it('has the reader win over a strict family by three good answers, or two and somebody who speaks up', () => {
  const how = (manners: string[], lover = false, rude = false, kind: object = strict) => { met(kind, lover); invited(); return dinner(manners, rude) }
  expect([how(['good', 'good', 'good']), how(['good', 'good', 'weak']), how(['good', 'good', 'weak'], true), how(['good', 'good', 'good'], true, true)]).toEqual(['won', 'lost', 'won', 'lost'])
  const warm = { privateAffairsFamily: { kind: 'warm', who: 'A loving father.', heads: ['father'] } }
  expect([how(['weak', 'good'], false, false, warm), how(['weak'], false, false, warm)]).toEqual(['won', 'lost'])
  // Whoever is not close to the reader thinks of going home, for ten days.
  expect(state().partings.ann).toMatchObject({ how: 'family', until: 22, why: 'family' })
  how(['weak'], true)
  expect(state().partings).toEqual({})
})

it('puts a dinner off once, and holds an empty chair against the reader', () => {
  met()
  invited()
  expect([state().families.ann.on, dinnerBooked(12, 1)?.with, dinnerRow({ date: 12, time: 1 }).length]).toEqual([12, ['ann'], 1])
  slot(10, 0, [], {})
  relationships.set({ ...state(), families: { ann: { ...state().families.ann, no: true } } })
  slot(10, 1)
  expect(state().families.ann).toMatchObject({ on: 19, moved: true })
  relationships.set({ ...state(), families: { ann: { ...state().families.ann, no: true } } })
  for (let date = 11; date <= 19; date++) for (const time of [0, 1] as const) slot(date, time)
  expect([state().families.ann.result, remembered.some(one => one.includes('never came to the dinner'))]).toEqual(['never', true])
})

it('lets the family speak at the table, and nobody end the evening before they have asked', () => {
  met()
  invited()
  at(12, 1)
  stage.set({ item: null, dinner: { who: 'ann', notes: [] } })
  const line = { type: 'object', properties: { speaker: { type: 'string', enum: ['', 'ann_vale'] }, text: { type: 'string' } }, required: ['speaker', 'text'] }
  const ask = () => dinnerRequest({ user: 'YOUR TURN', system: '', schema: { name: 's', schema: { properties: { lines: { type: 'array', items: line }, summary: {}, end_scene: {} }, required: ['lines', 'summary', 'end_scene'] } } } as never, 12)
  const fields = () => Object.keys(ask().schema.schema.properties as object)
  expect(JSON.stringify(ask().schema)).toContain("Ann's father")
  expect(fields()).toEqual(['lines', 'summary', 'privateAffairsAtTable'])
  stage.set({ item: null, dinner: { who: 'ann', notes: [{ at: 1, answers: (['plan', 'care', 'her'] as const).map(question => ({ question, manner: 'good' as const })) }] } })
  expect(fields()).toEqual(['lines', 'summary', 'end_scene'])
})

const furious = { privateAffairsFamily: { kind: 'furious', who: 'A rich father who has had her guarded.', heads: ['father'] } }
/** Ann on campus, with her family on its way for the evening of day 12. */
function fetched(lover = false) {
  start({}, null, lover)
  const info = charInfo({ nameKnown: true }); Object.assign(info.flags, { gaveContactInfo: true, hadSex: true, isLover: lover })
  game().loadSave({ ...JSON.parse(JSON.stringify(game().toGameSave())), leavers: [], charInfo: { ann: info } }, record, { ann })
  relationships.set({ ...state(), away: {}, pregnancies: { ann: { since: -60, paused: 0, by: '@reader', mark: 'm', day: 14 } }, told: { ann: '9/1' }, toldAt: { ann: 0 }, asks: { ann: 0 } })
  slot(5, 0, ['ann'], furious)
  at(8, 0)
  expect(kinNews('ann', 8)?.topic).toBe('fetch')
  afterReachOut({ charId: 'ann', reply: { char: 'ann', texts: ['x'], [kinFieldOf('ann', 'fetch')]: true } } as never)
  expect([state().families.ann.on, dinnerBooked(12, 1), dinnerRow({ date: 12, time: 1 })]).toEqual([12, undefined, []])
}
const promise = (date: number) => { at(date, 0); applyVow('ann', { vow: 'in' }, date) }

it('has somebody turn a furious family away for a promise or for being close, and lose it for good', () => {
  for (const lover of [false, true]) {
    fetched(lover)
    if (!lover) promise(11)
    slot(12, 1)
    expect([state().families.ann.result, state().away, state().partings, game().chars]).toEqual(['cut', {}, {}, ['ann']])
    expect([kinNews('ann', 13)?.topic, lifeOf('ann', { privateAffairsKinNext_ann: 'family', privateAffairsKinNow_ann: 'living with her parents' }, 20)?.how]).toEqual(['alone', 'someone'])
  }
})

it('has her fetched home without a promise, out of reach, until one brings her back or ten days are over', () => {
  const gone = () => {
    fetched()
    slot(12, 1)
    expect([state().families.ann.result, state().away.ann, game().chars, waiting(19)]).toEqual(['took', { last: 12, stand: 'seen', moved: 'home' }, [], []])
    expect(kinNews('ann', 13)?.topic).toBe('home')
    afterReachOut({ charId: 'ann', reply: { char: 'ann', texts: ['x'], [kinFieldOf('ann', 'home')]: true } } as never)
  }
  gone()
  promise(16)
  slot(16, 0)
  expect([state().families.ann.result, state().away.ann.stand, waiting(19)]).toEqual(['cut', 'heart', ['ann']])
  gone()
  for (let date = 13; date <= 24; date++) for (const time of [0, 1] as const) slot(date, time)
  expect([state().away.ann.stand, state().partings.ann.done, kinNews('ann', 25)]).toEqual(['parted', true, undefined])
})

it('has a loving family hear it from her, sooner where the reader has promised nothing, and any other by what has happened', () => {
  const warm = { privateAffairsFamily: { kind: 'warm', who: 'A loving father.', heads: ['father'] } }
  const heard = (kind: object, promised: boolean, since: number) => {
    start(promised ? {} : { stand: 'seen' })
    relationships.set({ ...state(), toldAt: { ann: 65 - since } })
    slot(4, 0, ['ann'], kind)
    at(9, 0)
    const topic = kinNews('ann', 9)?.topic
    if (topic) afterReachOut({ charId: 'ann', reply: { char: 'ann', texts: ['x'], [kinFieldOf('ann', topic)]: true } } as never)
    return state().families.ann.by
  }
  expect([heard(warm, false, 12), heard(warm, true, 12), heard(warm, true, 40), heard(strict, true, 40)]).toEqual(['scared', undefined, 'ready', 'expelled'])
})

it('keeps what her family is like through a reply written again, and takes back only what it said of the dinner', () => {
  met()
  invited()
  relationships.set({ ...state(), families: {} })
  const thread = (exReplyTo?: string) => ({ charId: 'ann', unread: 0, summary: null, messages: [{ id: 'p1', sender: 'player', text: 'so?', date: 9, time: 0 }, { id: 'r', sender: 'contact', text: 'x', date: 9, time: 0, ...(exReplyTo ? { exReplyTo } : {}) }] })
  const reply = (said: object, again?: string) => {
    useGameStore.setState(now => ({ bunnyboard: { ...now.bunnyboard, conversations: { ann: thread(again) } } }) as never)
    afterDmReply({ charId: 'ann', character: ann, reply: { messages: ['...'], ...said } as never })
  }
  reply(strict)
  reply({}, 'p1')
  expect(state().families.ann?.kind).toBe('strict')
  relationships.set({ ...state(), rewrites: {}, families: { ann: { ...state().families.ann, on: 12 } } })
  reply({ privateAffairsNoDinner: true })
  expect(state().families.ann.no).toBe(true)
  reply({ privateAffairsNoDinner: true }, 'p1')
  expect(state().families.ann.no).toBe(true)
  reply({ privateAffairsNoDinner: false }, 'p1')
  expect(state().families.ann).toMatchObject({ kind: 'strict', on: 12 })
  expect(state().families.ann.no).toBeUndefined()
})

it('skips encounter evidence only for fixed events, retaining it on open-ended medical visits', () => {
  start()
  playing.cast = ['ann']
  const asks = (event: Partial<ReturnType<typeof stage.read>>) => {
    stage.set({ item: null, ...event })
    const request = { user: '', system: '', schema: { name: 'ledger', schema: { properties: {}, required: [] } } }
    const result = ledgerRequest(request, { charKeys: ['ann_vale'], state: game() } as never)
    return result.schema.schema.required
  }
  try {
    expect(asks({ dinner: { who: 'ann', notes: [] } })).not.toContain(encounters)
    expect(asks({ birth: 'ann' })).not.toContain(encounters)
    expect(asks({ dna: 'ann' })).not.toContain(encounters)
    expect(asks({ checkup: 'ann' })).toContain(encounters)
    expect(asks({ sick: true })).toContain(encounters)
    expect(asks({})).toContain(encounters)
  } finally {
    stage.set({ item: null })
    playing.cast = []
  }
})

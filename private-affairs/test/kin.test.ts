import { READER_SPEAKER } from '@vx/modkit/shared'
import { beforeEach, expect, it, vi } from 'vitest'
import { character, charInfo, playthroughRecord } from '@game/test/fixtures'
import { afterReachOut, modReachOut, setHookRules, slotSettled } from '@game/src/renderer/mods/hooks'
import { useGameStore } from '@game/src/renderer/stores/gameStore'
import { spendPackage } from '@game/src/renderer/stores/inventoryActions'
import { carryModSlices } from '@game/packages/modkit/src/renderer/saveField'
import { babyLines, laborOf } from '../src/birth'
import { abandoned } from '../src/fallout'
import { settlePromise, kidTrip, kinFieldOf, kinNews, vowLines } from '../src/kin'
import { id } from '../src/mod'
import { moveOut } from '../src/moving'
import { relationships, type Away, type Baby } from '../src/preferences'
import { waiting } from '../src/saturdays'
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
const ann = character({ charId: 'ann', firstName: 'Ann', lastName: 'Vale' })
const settled = { year: charInfo().year, dorm: charInfo().dorm, major: charInfo().major, schedule: {} }
const record = playthroughRecord({ playerPronouns: 'he', chars: ['ann'], profiles: { ann: settled } })
const kid: Baby = { on: 0, came: 'there', name: 'Leo', sex: 'boy', knows: true, said: true, look: { hair: 'brown', eyes: 'blue' } }

/** Ann out of town, with her child or still expecting it. */
function start(more: Partial<Away> = {}, baby: Partial<Baby> | null = {}) {
  game().reset()
  const info = charInfo({ nameKnown: true }); Object.assign(info.flags, { gaveContactInfo: true, hadSex: true, isLover: true })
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
const vow = (answer: string, next = 'none', now = '') => ({ privateAffairsVow: { answer, next, now } })
const texts = (date: number, time: 0 | 1) => { at(date, time); return modReachOut({ date, time, ledger: null, canText: () => true }) }

beforeEach(() => { setHookRules({ isOn: name => name === id, order: () => 0 }) })

it('has each first time come once: seen on a visit, or told of after', () => {
  start()
  // The smile comes between day 40 and 60, on the Saturday before it.
  const saturday = [40, 47, 54, 61].find(date => kidTrip(['ann'], date).join().includes('very first time'))!
  slot(saturday, 0, ['ann'])
  expect(state().babies.ann[0]).toMatchObject({ firsts: { smile: 'seen' }, visits: 1, seen: saturday })
  expect(remembered.join()).toContain('first smile')
  expect(kidTrip(['ann'], saturday).join()).not.toContain('very first time')
  start()
  const missed = Array.from({ length: 40 }, (_, i) => 35 + i).find(date => kinNews('ann', date)?.topic === 'smile')!
  expect(texts(missed, 1)[0].about).toContain('Leo')
  const reply = { char: 'ann', texts: ['he smiled!!'], [kinFieldOf('ann', 'smile')]: true }
  afterReachOut({ charId: 'ann', reply } as never)
  expect([state().babies.ann[0].firsts, kinNews('ann', missed + 1)]).toEqual([{ smile: 'told' }, undefined])
})

it('goes separate ways in good faith once she has agreed, and keeps a promise', () => {
  start()
  at(26, 0)
  slot(26, 0, ['ann'], vow('out', 'someone', 'She is now living with Daniel in Hartwell.'))
  expect(state().partings.ann).toEqual({ how: 'someone', now: 'living with Daniel in Hartwell', on: 26, done: true })
  expect(state().away.ann.stand).toBe('parted')
  expect([waiting(33), abandoned(), game().charInfo.ann.flags.isLover, game().charInfo.ann.pursuing]).toEqual([[], [], false, 'living with Daniel in Hartwell'])
  expect(vowLines(ann, 40, 'our baby').join()).toContain('no hard feelings')
  // It is settled, and no later talk reopens it.
  slot(33, 0, [], vow('in'))
  expect(state().vows).toEqual({})
  start({ stand: 'seen' })
  slot(26, 0, ['ann'], vow('in'))
  expect([state().vows, state().away.ann.stand]).toEqual([{ ann: true }, 'heart'])
})

it('gives no child away against a promise, or once it is past its first weeks', () => {
  const says = (text: string) => { useGameStore.setState({ bunnyboard: { ...game().bunnyboard, conversations: { ann: { charId: 'ann', unread: 0, summary: null, messages: [{ id: 'm', sender: 'contact', text, date: 25, time: 1 }] } } } } as never) }
  const how = (baby: Partial<Baby> | null, promised = false, text = 'maybe adoption is right') => {
    start({ stand: 'seen' }, baby)
    says(text)
    if (promised) relationships.set({ ...state(), vows: { ann: true } })
    slot(26, 0, ['ann'], vow('out', 'adoption', 'studying law in another city'))
    return [state().partings.ann.how, state().babies.ann?.[0].adopted]
  }
  expect([how({ on: 5 }), how({ on: -60 }), how(null), how({ on: 5 }, true)]).toEqual([['adoption', true], ['family', undefined], ['adoption', undefined], ['family', undefined]])
  // Nor where she never spoke of it.
  expect(how({ on: 5 }, false, 'i miss campus')).toEqual(['family', undefined])
  for (const history of ['I was adopted', 'adopted myself', 'my own adoption']) expect(how({ on: 5 }, false, history)[0]).toBe('family')
  for (const offer of ['give her up', 'a family who would love our baby']) expect(how({ on: 5 }, false, offer)[0]).toBe('adoption')
  start({}, { on: 5 })
  says('maybe adoption is right')
  slot(26, 0, ['ann'], vow('out', 'adoption', 'studying law in another city'))
  expect(state().babies.ann[0].adopted).toBeUndefined()
  start({ stand: 'seen' }, null)
  relationships.set({ ...state(), babies: { ann: [{ ...kid, on: -470 }] } })
  says('maybe adoption is right')
  slot(26, 0, ['ann'], vow('out', 'adoption', 'studying law in another city'))
  expect(state().partings.ann.target).toBe('m')
  expect(state().babies.ann[0].adopted).toBeUndefined()
  start({ stand: 'seen' }, { on: 5 })
  says('maybe adoption is right')
  slot(26, 0, ['ann'], vow('out', 'adoption', 'studying law in another city'))
  expect(babyLines(ann, 30, 0, 'scene').join()).toContain('another family')
})

it('has her think of herself after too many empty Saturdays, until the reader answers', () => {
  start({ misses: 5 })
  const [text] = texts(62, 1)
  expect(text.about).toContain('without them')
  const says = { char: 'ann', texts: ['x'], [kinFieldOf('ann', 'leaves')]: true, privateAffairsKinNext_ann: 'family', privateAffairsKinNow_ann: 'moving in with her parents' }
  const leaves = () => { start({ misses: 5 }); at(60, 1); afterReachOut({ charId: 'ann', reply: says } as never) }
  leaves()
  expect(state().partings.ann).toEqual({ how: 'family', now: 'moving in with her parents', on: 60, until: 70 })
  expect(waiting(61)).toEqual(['ann'])
  for (let date = 60; date <= 70; date++) slot(date, 1)
  expect([state().partings.ann.done, state().away.ann.stand, abandoned()]).toEqual([true, 'parted', []])
  // Promising, or coming out after all, keeps her.
  leaves()
  slot(62, 0, ['ann'], vow('in'))
  expect([state().partings, state().vows]).toEqual([{}, { ann: true }])
  leaves()
  slot(61, 0, ['ann'])
  expect([state().partings, state().away.ann.stand]).toEqual([{}, 'heart'])
})

it('breaks a promise by staying away, and has only a new one mend it', () => {
  start({ misses: 2, asked: 61 })
  slot(26, 0, ['ann'], vow('in'))
  expect(state().vows).toEqual({ ann: true })
  relationships.set({ ...state(), away: { ann: { last: -120, stand: 'heart', misses: 2, asked: 61 } } })
  slot(61, 1)
  slot(62, 0)
  expect([state().vows, state().away.ann]).toMatchObject([{}, { stand: 'over', left: 61, word: 65 }])
  slot(62, 1, ['ann'], vow('in'))
  expect([state().vows, state().away.ann.stand, state().away.ann.left]).toEqual([{ ann: true }, 'heart', undefined])
})

it('leaves a warning open to a visit and the baby with her until it is done', () => {
  const warned = { how: 'adoption' as const, now: 'studying law in another city', on: 60, until: 70 }
  start({ stand: 'seen', misses: 3 })
  relationships.set({ ...state(), partings: { ann: warned } })
  expect([waiting(61), waiting(75)]).toEqual([['ann'], []])
  slot(61, 0, ['ann'])
  expect([state().partings, state().away.ann.stand]).toEqual([{}, 'heart'])
  start({}, null)
  relationships.set({ ...state(), pregnancies: { ann: { since: -200, paused: 0, by: '@reader', mark: 'm', day: 14 } } })
  const { end } = laborOf('ann', state())!
  relationships.set({ ...state(), partings: { ann: { ...warned, on: (end >> 1) - 1, until: (end >> 1) + 5 } } })
  slot(end >> 1, (end & 1) as 0 | 1)
  expect(state().babies.ann[0].adopted).toBeUndefined()
  for (let date = end >> 1; date <= (end >> 1) + 5; date++) slot(date, 1)
  expect([state().babies.ann[0].adopted, state().partings.ann.done]).toEqual([true, true])
})

it('carries what was settled on campus over the break', () => {
  const over = (said: object) => {
    start({}, null)
    relationships.set({ ...state(), away: {} })
    const { pursuing: _pursuing, left: _left, ...info } = game().charInfo.ann
    useGameStore.setState({ chars: ['ann'], alumni: [], charInfo: { ann: info } })
    slot(100, 1, ['ann'], said)
    expect(state().partings.ann?.done).toBeUndefined()
    at(122, 1)
    moveOut({ graduating: [] })
    return state()
  }
  expect(over(vow('out', 'family', 'living with her parents'))).toMatchObject({ away: { ann: { stand: 'parted', moved: 'out' } }, partings: { ann: { done: true, how: 'family' } } })
  expect(over(vow('in')).away.ann.stand).toBe('heart')
  const ex = carryModSlices({}, { [id]: over(vow('out', 'family', 'living with her parents')) }, { term: 0, back: 155, characters: {} }) as Record<string, { data?: unknown }>
  expect(JSON.stringify(ex)).toContain('"parted"')
})

it('accepts only a real reader promise naming one eligible person in a group', () => {
  start()
  const other = character({ charId: 'bea', firstName: 'Bea' })
  const run = (text: string, quote = text, speaker: string = READER_SPEAKER) => settlePromise({
    before: { sceneLog: [{ speaker, text }], pendingLines: [], date: 40 },
    closingCast: [ann, other], ledger: { privateAffairsPromise: quote }
  } as never)
  const line = 'Ann, I promise to be there for you and our child for good.'
  run(line, line, 'bea')
  run('Ann and Bea, I promise.')
  run('Bea, I promise.')
  run('Hello', line)
  run('Ann, I cannot promise to be there.')
  expect(state().vows).toEqual({})
  run(line)
  expect(state().vows).toEqual({ ann: 'new' })
})

import { beforeEach, expect, it, vi } from 'vitest'
import { character, charInfo, playthroughRecord } from '@game/test/fixtures'
import { setHookRules, slotSettled, slotStatusLines } from '@game/src/renderer/mods/hooks'
import { useGameStore } from '@game/src/renderer/stores/gameStore'
import { spendPackage } from '@game/src/renderer/stores/inventoryActions'
import { charKeyOf } from '@shared/types'
import { field, foresee } from '../src/encounters'
import { id } from '../src/mod'
import { changePreference, relationships, type State } from '../src/preferences'
import '../src/renderer'

vi.mock('@vx/modkit/renderer', async () => {
  const { registerHooks } = await import('@game/src/renderer/mods/hooks')
  const { saveField, recordField } = await import('@game/packages/modkit/src/renderer/saveField')
  const { sceneField } = await import('@game/packages/modkit/src/renderer/sceneField')
  const { formatNumericGameDate } = await import('@game/src/renderer/prompts/gameDate')
  const game = () => useGameStore.getState()
  const gameFacts = () => ({ playthroughId: game().playthroughId, readerPronouns: game().playerPronouns })
  return { registerHooks, saveField, recordField, sceneField, formatNumericGameDate, gameFacts, useGameFacts: gameFacts,
    clock: () => ({ date: game().date, time: game().time, season: 'spring' }),
    characterInfo: (key: string) => game().charInfo[key], character: (key: string) => game().characters[key],
    conversation: (key: string) => game().bunnyboard.conversations[key],
    rosterIds: () => game().chars, botSays: () => true, bunnybotSays: () => true, useModOption: () => true }
})
const game = useGameStore.getState
type Row = { who?: string; kind?: string; condom?: string; broke?: boolean; act: string; line?: string; bare?: string; out?: string }

function play(rows: Row[], o: { cast?: string[]; male?: boolean; player?: 'he' | 'she'; state?: Partial<State>; packs?: Record<string, number>
  lines?: string[]; log?: string[]; pref?: 'pills' | 'flexible'; mods?: object; settle?: boolean } = {}) {
  game().reset()
  game().loadSave({ ...JSON.parse(JSON.stringify(game().toGameSave())), playthroughId: 'encounters', ex: {} },
    playthroughRecord({ playerPronouns: o.player ?? 'he' }), {})
  const cast = (o.cast ?? ['Ann']).map(n => character({ charId: n.toLowerCase(), firstName: n, ...(o.male ? { gender: 'male' as const } : {}) }))
  const info = () => { const i = charInfo({ nameKnown: true }); i.flags.hadSex = true; return { ...i, moodCycleOffset: 12 } }
  useGameStore.setState({ date: 2, time: 1, chars: cast.map(c => c.charId), characters: Object.fromEntries(cast.map(c => [c.charId, c])),
    charInfo: Object.fromEntries(cast.map(c => [c.charId, info()])), sceneMods: (o.mods ?? {}) as never,
    inventory: Object.entries(o.packs ?? { classic: 1 }).filter(([, n]) => n).map(([b, count]) => ({ itemId: `mod:${id}:${b}`, count })) })
  for (const c of cast) changePreference(c.charId, o.pref ?? 'flexible')
  relationships.set({ ...relationships.read(), offset: 12, pills: Object.fromEntries(cast.map(c => [c.charId, false])), ...o.state })
  const key = (n: string) => { const c = cast.find(c => c.firstName === n)!; return charKeyOf(c.firstName, c.lastName) }
  const log = o.log ?? [...new Set([...(o.lines ?? []), ...rows.flatMap(r => [r.line, r.act, r.bare, r.out])])].filter((t): t is string => !!t)
  const ledger = { memories: [], acts: [{ kind: 'sex' as const, chars: cast.map(c => key(c.firstName)), inPublic: false }],
    [field]: rows.map(r => ({ partner: key(r.who ?? 'Ann'), kind: r.kind ?? 'vaginal', condom: r.condom ?? 'unclear', broke: r.broke ?? false, actLine: r.act, condomLine: r.line ?? '', bareLine: r.bare ?? '', outLine: r.out ?? '' })) } as never
  const ctx = { before: { ...game(), sceneLog: log.map(text => ({ speaker: '', text })), pendingLines: [] }, ledger, closingCast: cast }
  const seen = foresee(ctx)
  const report = slotStatusLines({ nextSlot: 6, ...ctx }).map(l => l.text)
  if (o.settle !== false) slotSettled(ctx, spendPackage)
  const s = relationships.read()
  const packs = (b: string) => game().inventory.find(i => i.itemId === `mod:${id}:${b}`)?.count ?? 0
  return { outcomes: s.outcomes, seen, report, chances: s.chances.length, left: { classic: 3 * packs('classic') + s.classic, premium: 3 * packs('premium') + s.premium } }
}
beforeEach(() => setHookRules({ isOn: name => name === id, order: () => 0 }))
const without = { habit: 'without' as const }

it('takes no pregnancy from sex the model calls something else, and leaves vaginal sex alone', () => {
  const other = (act: string, more = {}) => play([{ kind: 'other', act }], { state: without, ...more })
  for (const result of [
    other('Ann uses her mouth on you.', { log: ['Ann takes you in her mouth until you finish.'] }),
    play([{ kind: 'nonpenetrative', act: 'Ann strokes you.' }], { state: without, log: ['Her hand works you until you finish.'] }),
    play(['Ann', 'Bea'].map(who => ({ who, kind: 'other', act: 'She takes you in her mouth.' })), { state: without, cast: ['Ann', 'Bea'] }),
    play([{ kind: 'other', act: 'She takes you in her mouth.' }, { kind: 'unclear', act: 'You hold her afterwards.' }], { state: without }),
    play([{ kind: 'unclear', act: 'She takes you in her mouth.' }], { state: without }),
    play([{ condom: 'none', act: 'You finish inside her mouth, no condom.' }]),
    play([{ condom: 'none', act: 'You push into her ass without a condom.' }]),
    play([{ condom: 'none', act: 'It is anal tonight, and you push inside her without a condom.' }])
  ]) {
    expect(result.outcomes.ann.percent || 0).toBe(0)
    expect(result.chances).toBe(0)
  }
  for (const act of [
    'After the blowjob you slide inside her, no condom.', 'You grip her ass and push inside her, no condom.',
    'She moans into your mouth as you push inside her, no condom.', 'Her breath catches in her throat as you slide into her, no condom.',
    'She digs her nails into your ass, pulling you deeper inside her, no condom.', 'You kiss down her throat as you thrust into her pussy, no condom.'
  ]) {
    expect(play([{ condom: 'none', act }]).outcomes.ann).toMatchObject({ kind: 'vaginal', percent: 60 })
  }
  // Foreplay called something else says nothing about the sex after it.
  expect(play([{ kind: 'other', act: 'She takes you in her mouth.' }, { act: 'She sinks down onto you.' }], { state: without }).outcomes.ann)
    .toMatchObject({ kind: 'vaginal', condom: 'none', percent: 60 })
})

it('believes a break unless the scene says the condom held', () => {
  const worn = { condom: 'classic', broke: true, act: 'You sink inside her.', line: 'You roll on one of your classic condoms.' }
  expect(play([worn], { lines: ['You feel it give.'] }).outcomes.ann.broke).toBe(true)
  for (const lines of [
    ['The condom never broke before, but it tore tonight.'], ['The latex gives way.', 'She didn’t break the kiss.'],
    ['You feel it break.'], ['You pull out and stare at the torn condom.'], ['The condom breaks. "Did you feel that?" she whispers.'],
    ['The condom slid off inside her, and she held your gaze.'], ['The condom snapped, you realise, as she held it up to the light.']
  ]) expect(play([worn], { lines }).outcomes.ann.broke).toBe(true)
  expect(play([worn], { lines: ['Her heart breaks a little.', 'You check: the condom is intact.'] }).outcomes.ann).toMatchObject({ condom: 'classic', percent: 0 })
})

it('takes a scene with nothing but that at its word when the model names no act', () => {
  const none = (...log: string[]) => play([], { state: without, log })
  for (const log of ['She takes you in her mouth until you finish.', 'You go down on her until she shakes.', 'It is a slow blowjob, and you finish.']) {
    expect(none(log)).toMatchObject({ outcomes: { ann: { kind: 'oral', percent: 0 } }, chances: 0 })
  }
  // Nor does holding each other, though the game took it for more.
  expect(none('She curls up against you under the blanket.', 'You hold her until you both fall asleep.')).toMatchObject({ outcomes: { ann: { kind: 'nonpenetrative', percent: 0 } }, chances: 0 })
  // One that says nothing, or more than that, is still left to the setting.
  for (const log of [['You sleep together.'], ['Later she curls up against you, and you hold her.'], ['She takes you in her mouth.', 'Then you push inside her.'], ['She takes you in her mouth.', 'Then she climbs on top and sinks down.'],
    ['You go down on her until she shakes.', 'You enter her slowly, and finish deep.']]) expect(none(...log).outcomes.ann.percent).toBe(60)
})

it('goes by the most of what a night had in it, and spends nothing the scene does not show on oral', () => {
  const [oral, anal, sex] = ['She takes you in her mouth.', 'You ease into her ass.', 'You sink inside her, no condom.']
  const row = { oral: { kind: 'oral', act: oral }, anal: { kind: 'anal', act: anal }, sex: { kind: 'vaginal', condom: 'none', act: sex, line: sex } }
  const kind = (...rows: Row[]) => play(rows).outcomes.ann
  expect([kind(row.oral), kind(row.oral, row.anal), kind(row.anal, row.oral)].map(one => [one.kind, one.percent])).toEqual([['oral', 0], ['anal', 0], ['anal', 0]])
  expect(kind(row.anal, row.sex, row.oral)).toMatchObject({ kind: 'vaginal', percent: 60 })
  const left = (one: Row) => play([one], { state: { habit: 'condoms' } }).left.classic
  expect([left(row.oral), left(row.anal)]).toEqual([3, 2])
})

it('spends one condom for one, however many rows and lines speak of it', () => {
  const line = 'You roll on one of your classic condoms and sink inside her.'
  const spent = (rows: object[], lines: string[] = []) => play(rows as never, { lines }).left.classic
  expect(spent([{ condom: 'classic', act: line }, { condom: 'classic', act: 'one of your classic condoms and sink inside her' }])).toBe(2)
  expect(spent([{ condom: 'classic', act: 'You sink inside her.', line: 'You roll on one of your classic condoms.' }, { condom: 'classic', act: 'You move inside her, the classic condom snug.' }])).toBe(2)
  const off = ['You roll on one of your classic condoms.', 'You sink inside her.', 'You move inside her, the classic condom snug.', 'You pull the condom off.', 'You finish inside her.']
  expect(play([{ condom: 'classic', act: off[1], line: off[0], bare: off[4] }, { condom: 'classic', act: off[2], line: off[2] }], { log: off }).left.classic).toBe(2)
  // A second round with one put on for it is a second one, whatever became of the first.
  const rounds = ['You put on one of your classic condoms.', 'An hour later she wants you again. You put on one of your classic condoms.']
  expect(spent(rounds.map((put, i) => ({ condom: 'classic', act: `You sink inside her, round ${i + 1}.`, line: put })))).toBe(1)
})

it('settles every partner of a shared line, and spends one condom for one line', () => {
  const both = { cast: ['Ann', 'Bea'] }
  const bare = play(['Ann', 'Bea'].map(who => ({ who, condom: 'none', act: 'Ann and Bea each pull you inside them, no condom.' })), both)
  expect([bare.outcomes.ann.percent, bare.outcomes.bea.percent, bare.report.length]).toEqual([60, 60, 2])
  const worn = play(['Ann', 'Bea'].map(who => ({ who, condom: 'classic', act: `You sink inside ${who}.`, line: 'You roll on a classic condom for each of them.' })), both)
  expect([worn.outcomes.ann.condom, worn.outcomes.bea.condom, worn.left.classic]).toEqual(['classic', 'classic', 1])
  const line = 'You roll on one of your classic condoms.'
  const rows = play(['You sink inside her.', 'You move inside her until you finish.'].map(act => ({ condom: 'classic', act, line })))
  expect(rows).toMatchObject({ outcomes: { ann: { condom: 'classic', percent: 0 } }, left: { classic: 2 } })
  // "She" is whoever the model says, but a line about somebody else alone is not hers.
  expect(play([{ who: 'Bea', condom: 'none', act: 'She pulls you inside her, no condom.' }], both).outcomes.bea.percent).toBe(60)
  expect(play([{ who: 'Bea', condom: 'none', act: 'Ann pulls you inside her, no condom.' }], both).outcomes.bea.percent).toBeNull()
})

it('shows the same whether or not she takes pills she has not mentioned', () => {
  const shown = (pills: boolean, run: (state: Partial<State>) => ReturnType<typeof play>) => {
    const { outcomes: { ann: { kind, condom } }, report } = run({ pills: { ann: pills } })
    return { kind, condom, report }
  }
  const mixed = (state: Partial<State>) => play([{ condom: 'none', act: 'You sink inside her with no condom.' }, { act: 'Later you move inside her again.' }], { state })
  const prefers = (state: Partial<State>) => play([{ act: 'You sink inside her.' }], { state: { ...without, ...state }, pref: 'pills' })
  expect(shown(true, mixed)).toEqual(shown(false, mixed))
  expect(shown(true, prefers)).toEqual(shown(false, prefers))
  expect(prefers({ pills: { ann: true }, sharedPills: { ann: true } }).outcomes.ann).toMatchObject({ condom: 'none', percent: 0, assumed: true })
})

it('foresees the brands settling spends, whatever is open or sealed', () => {
  const uses = ['classic', 'premium', 'reader']
  for (let n = 0; n < 81; n++) {
    const [a, b, c, d] = [n % 3, Math.floor(n / 3) % 3, Math.floor(n / 9) % 3, Math.floor(n / 27)]
    for (const [x, y] of uses.flatMap(one => uses.map(two => [one, two]))) {
      const cast = ['Ann', 'Bea', 'Cat']
      const rows = [x, y, 'reader'].map((condom, i) => ({ who: cast[i], condom, act: `You sink inside ${cast[i]}.`, line: `For ${cast[i]} you roll on a condom, classic or premium.` }))
      const { seen, outcomes, left } = play(rows, { cast, packs: { classic: a, premium: b }, state: { classic: c as 0, premium: d as 0 } })
      expect(seen.map(one => one.outcome)).toEqual(cast.map(name => outcomes[name.toLowerCase()]))
      for (const brand of ['classic', 'premium'] as const) {
        const last = seen.findLast(one => one.outcome.condom === brand)
        if (last) expect(last.left).toBe(left[brand])
      }
    }
  }
})

it('tells pulling out from finishing inside, where the scene shows it for every round', () => {
  const [act, out, fin] = ['She pulls you inside her, no condom.', 'You pull out just in time and finish across her stomach.', 'You finish deep inside her.']
  const how = (rows: Row[], log?: string[]) => { const { outcomes, report } = play(rows, log ? { log } : {}); return [outcomes.ann.condom, outcomes.ann.finish, outcomes.ann.percent, /pulled out/.test(report[0] ?? '')] }
  const row = { condom: 'none', act, line: act }
  expect(how([{ ...row, out }])).toEqual(['none', 'out', 60, true])
  expect(relationships.read().chances).toMatchObject([{ out: true }])
  expect(how([{ ...row, bare: fin }])).toEqual(['none', 'inside', 60, false])
  expect(how([{ ...row, out }, { condom: 'none', act: 'Later she climbs on top of you again, no condom.', line: 'Later she climbs on top of you again, no condom.' }])).toEqual(['none', undefined, 60, false])
  expect(how([{ ...row, out }, { condom: 'none', act: fin, line: act, bare: fin }])).toEqual(['none', 'inside', 60, false])
  // Not in the scene, or no such thing.
  expect(how([{ ...row, out }], [act])).toEqual(['none', undefined, 60, false])
  expect(how([{ ...row, out: fin }], [act, fin])).toEqual(['none', undefined, 60, false])
  expect(how([{ act: 'She pulls you inside her.', out }])).toEqual(['none', 'out', 60, true])
})

it('counts a finish with no condom on, however the model rows it', () => {
  const [on, act, off, fin] = ['You roll on one of your classic condoms.', 'You sink inside her.', 'You pull the condom off and push back inside her.', 'You finish inside her.']
  const log = [on, act, off, fin]
  const worn = { condom: 'classic', act, line: on }
  for (const rows of [[{ ...worn, bare: fin }], [{ condom: 'none', act: fin, line: off, bare: fin }], [worn, { condom: 'none', act: fin, bare: fin }]]) {
    const { outcomes, left, report, seen } = play(rows, { log })
    expect(outcomes.ann).toEqual({ kind: 'vaginal', condom: 'none', percent: 60, removed: true, finish: 'inside' })
    expect(seen[0].outcome).toEqual(outcomes.ann)
    expect(left.classic).toBe(2)
    expect(report[0]).toContain('came off')
  }
  // Still on, on again, finished elsewhere, or never said to be off.
  expect(play([{ ...worn, bare: fin }], { log: [on, act, fin] }).outcomes.ann.percent).toBe(0)
  expect(play([{ ...worn, bare: fin }], { log: [on, act, off, 'You roll on another condom.', fin] }).outcomes.ann.percent).not.toBe(60)
  expect(play([{ ...worn, bare: 'You finish inside her mouth.' }], { log: [on, act, off, 'You finish inside her mouth.'] }).outcomes.ann.percent).not.toBe(60)
  expect(play([worn], { log }).outcomes.ann.percent).toBe(0)
})

it('follows a condom through the scene line by line', () => {
  const [on, act, off, fin] = ['You roll on one of your classic condoms.', 'You sink inside her.', 'You pull the condom off and push back inside her.', 'You finish inside her.']
  const go = (lines: string[], row: Partial<Row> = {}) => {
    const { outcomes, left, seen } = play([{ condom: 'classic', act, line: on, bare: lines.at(-1), ...row }], { log: lines })
    expect(seen[0].outcome).toEqual(outcomes.ann)
    return [outcomes.ann.percent, left.classic]
  }
  for (const one of ['You pull the condom free.', 'She tugs the condom from you.', 'You get rid of the condom.', 'You peel it off and toss it aside.']) expect(go([on, act, one, fin])).toEqual([60, 2])
  for (const one of ['You finish inside her, the condom forgotten on the floor.', 'You are not wearing a condom as you finish inside her.', 'You can’t hold back inside her and spill deep.']) expect(go([on, act, off, one])).toEqual([60, 2])
  expect(go(['You tear open one of your classic condoms.', 'You roll it on.', act, off, fin], { line: 'You roll it on.' })).toEqual([60, 2])
  // One is on at the end.
  const still = [['She pulls off her shirt and drops it.'], ['You peel off the condom and roll on a fresh one.'], ['You pull the condom off.', 'You reach for another condom and roll it on.'], []]
  for (const more of still) expect(go([on, act, ...more, fin])[0]).not.toBe(60)
  expect(go(['You put on one of your classic condoms and toss the wrapper aside.', act, fin], { line: 'You put on one of your classic condoms and toss the wrapper aside.' })).toEqual([0, 2])
  expect(go([on, act, off, 'You pull out and finish across her stomach.'])[0]).not.toBe(60)
  // The same condom once, and never one of the partner's.
  expect(play([{ condom: 'classic', act, line: on }, { condom: 'classic', act: fin, bare: fin }], { log: [on, act, off, fin] }).left.classic).toBe(2)
  const hers = 'She rolls her own condom down your length.'
  expect(play([{ condom: 'none', act: fin, bare: fin }], { log: [hers, act, off, fin] })).toMatchObject({ left: { classic: 3 }, outcomes: { ann: { percent: 60 } } })
  const both = play([{ who: 'Ann', condom: 'classic', act: 'You sink inside Ann.', line: on }, { who: 'Bea', condom: 'none', act: 'You finish inside Bea.', bare: 'You finish inside Bea.' }],
    { cast: ['Ann', 'Bea'], log: [on, 'You sink inside Ann.', 'You peel the condom off and turn to Bea.', 'You finish inside Bea.'] })
  expect(both).toMatchObject({ left: { classic: 2 }, outcomes: { ann: { percent: 0 }, bea: { percent: 60 } } })
})

it('counts a finish in a scene that never mentions a condom, after the reader’s own setting', () => {
  const row = { act: 'You sink inside her.', bare: 'You finish inside her.' }
  const go = (state: Partial<State>, packs?: Record<string, number>) => play([row], { state, packs, pref: 'pills' }).outcomes.ann
  expect([go({}), go(without), go({ habit: 'condoms' }, {})].map(o => o.percent)).toEqual([60, 60, 60])
  expect(go({ habit: 'condoms' })).toMatchObject({ condom: 'classic', percent: 0 })
  for (const log of [[row.act, 'You pull out, turn her over and slide back in.', row.bare], ['After the oral you sink inside her.', row.bare]]) {
    expect(play([{ act: log[0], bare: row.bare }], { log, state: { habit: 'condoms' } }).outcomes.ann).toMatchObject({ condom: 'classic', percent: 0 })
  }
  expect(play([{ ...row, bare: 'Said by nobody in the scene.' }], { log: [row.act] }).outcomes.ann.percent).toBeNull()
  // Between women no line about it makes a chance.
  expect(play([row], { player: 'she' }).chances).toBe(0)
})

it('reads a condom left out as left out, in any form of the verb', () => {
  const [act, fin] = ['You sink all the way into her in a single, heavy thrust.', 'You bury yourself to the hilt and empty yourself deep inside her.']
  for (const line of ['You pull back, not bothering with a condom as you press against her opening.', 'You are not using a condom.', 'You never reached for a condom.']) {
    expect(play([{ condom: 'none', act, line, bare: fin }]).outcomes.ann).toMatchObject({ condom: 'none', percent: 60 })
    expect(play([{ condom: 'none', act, line }]).outcomes.ann).toMatchObject({ condom: 'none', percent: 60 })
  }
})

it('takes the model at its word where it answers none and quotes the bare finish', () => {
  const [on, act, fin] = ['You roll on one of your classic condoms.', 'You sink inside her.', 'You finish inside her.']
  const log = [on, act, 'She drags the latex down and out of the way.', fin]
  const { outcomes, seen } = play([{ condom: 'none', act, bare: fin }], { log })
  expect(outcomes.ann).toMatchObject({ condom: 'none', percent: 60 })
  expect(seen[0].outcome).toEqual(outcomes.ann)
  // Half of the answer, a finish elsewhere or one the line itself has a condom on for is not enough.
  expect(play([{ condom: 'none', act }], { log }).outcomes.ann.percent).toBeNull()
  for (const bare of ['You finish inside her mouth.', 'You finish inside her, filling the condom.']) {
    expect(play([{ condom: 'none', act, bare }], { log: [on, act, bare] }).outcomes.ann.percent).not.toBe(60)
  }
})

it('previews partner supply without spending it and charges each partner per distinct round', () => {
  const bag = { classic: 2, premium: 0, lubricant: 0, oil: 0, blindfold: 0, vibrator: 0 }
  const stock = { term: 0, day: 2, bag, total: bag }
  const options = { cast: ['Ann', 'Bea'], state: { stock: { ann: stock, bea: stock } } }
  const rows = [
    { who: 'Ann', condom: 'partner', line: 'You put on Ann’s condom.', act: 'You have sex with Ann.' },
    { who: 'Ann', condom: 'partner', line: 'You put on another condom from Ann.', act: 'You have sex with Ann again.' },
    { who: 'Bea', condom: 'partner', line: 'You put on Bea’s condom.', act: 'You have sex with Bea.' }
  ]
  const preview = play(rows, { ...options, settle: false })
  expect(relationships.read().stock).toEqual(options.state.stock)
  const result = play(rows, options)
  expect(preview.seen.map(one => one.outcome)).toEqual([result.outcomes.ann, result.outcomes.bea])
  expect(result.left.classic).toBe(3)
  expect(relationships.read().stock.ann.total.classic).toBe(0)
  expect(relationships.read().stock.bea.total.classic).toBe(1)
})

it('charges shared reader evidence once, and separate changes twice', () => {
  const first = 'You put on your classic condom.'
  const charge = (second: string) => play(['Ann', 'Bea'].map((who, i) => ({
    who, condom: 'classic', act: `You sink inside ${who}.`, line: i ? second : first
  })), { cast: ['Ann', 'Bea'] })
  const shared = charge(first)
  expect(shared.left.classic).toBe(2)
  expect([shared.outcomes.ann.percent, shared.outcomes.bea.percent]).toEqual([0, 0])
  expect(charge('You put on a fresh classic condom.').left.classic).toBe(1)
})

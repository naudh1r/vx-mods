import { character, type ModHooks } from '@vx/modkit/renderer'
import { genderOf, PRONOUNS, type StructuredRequest } from '@vx/modkit/shared'
import { fateOf, heldOn } from './hearing'
import { relationships, type Fate } from './preferences'
import { atHearing } from './stage'

/** The words a playthrough ends on once the Dean has expelled the reader. */

const farewellField = 'privateAffairsFarewell'
/** How many lines a written goodbye has to have, and how many are played. */
const least = 4
const most = 10
const longest = 320

const nameOf = (charId: string | undefined) => (charId && character(charId)?.firstName) || 'somebody'
const listed = (ids: readonly string[]) => ids.length < 2 ? ids.map(nameOf).join('') : `${ids.slice(0, -1).map(nameOf).join(', ')} and ${nameOf(ids.at(-1))}`

type Scene = { title: string; over: (names: string, gone?: true) => string; lines: (fate: Fate) => string[] }

const scenes: Record<Fate['kind'], Scene> = {
  together: {
    title: 'The last tram',
    over: names => `You and ${names} were expelled, and you left together.`,
    lines({ who: [one] }) {
      const { They, they } = PRONOUNS[genderOf(character(one))]
      return [
        'You pack without a word. Everything you own in Veridan fits into one suitcase and two boxes.',
        `${nameOf(one)} is already waiting downstairs with a bag in each hand.`,
        `Campus security walks you both to the gates, slowly, because ${they} asked them to.`,
        'Somebody yells good luck from a Lowrise window. It might even be meant.',
        `You find two seats at the back of the last tram. ${They} takes the window, then takes your hand.`,
        'In the next draw they’ll pull two more numbers, and somewhere two strangers will scream and call home, the way you once did.',
        `Veridan gets smaller behind the glass, and ${nameOf(one)} doesn’t let go.`
      ]
    }
  },
  behind: {
    title: 'Left behind',
    over: names => `You were expelled. ${names} stayed.`,
    lines({ who: [one] }) {
      const { They, them, they } = PRONOUNS[genderOf(character(one))]
      return [
        'You have until five to clear your room. It takes you twenty minutes.',
        `${nameOf(one)} sits on your bare mattress and folds the same shirt three times.`,
        `${They} is registered now, and safe. You keep telling yourself that was the point.`,
        'Campus security gives you a minute at the gates. You both spend it badly.',
        `From the tram you can still see ${them}, one hand up, until the road turns.`,
        'Somebody out there will win your seat in the next draw. They’ll scream and call home, the way you once did.',
        `Back on campus, ${they} has class in the morning.`
      ]
    }
  },
  missed: {
    title: 'The empty chair',
    over: (names, gone) => names ? `The Dean decided without you, and you were expelled. ${names} went in alone${gone ? ', and was expelled too' : ''}.` : 'The Dean decided without you, and you were expelled.',
    lines({ who: [one], gone }) {
      return [
        'The letter is under your door before dinner. This one is short.',
        'The Dean writes that he waited until half past ten, and that your chair stayed empty.',
        ...(one ? [`${nameOf(one)} sat next to it and answered for both of you.${gone ? ' It wasn’t enough for either.' : ''}`] : []),
        'Campus security hovers over you as you pack your stuff, then walks you to the gates.',
        ...(one ? ['Your phone buzzes once on the tram. "I really thought you’d come."', 'You read it until the screen goes dark.'] : ['On the tram you think of three good things you could have said.']),
        'Somebody else will win your seat in the next draw. They’ll probably show up.'
      ]
    }
  },
  alone: {
    title: 'One seat free',
    over: () => 'You were expelled, and you left Veridan with a lot to decide.',
    lines({ by }) {
      return [
        'You pack around a secret that isn’t one anymore.',
        ...(by ? [`${nameOf(by)} carries the heavier box without being asked, and says goodbye twice.`] : []),
        'Campus security walks a few steps behind you, as if you were the dangerous one.',
        'At the gates you look back once. Somebody is already watering the gardens for tomorrow.',
        'You were one number out of thousands. Now it goes back into the draw.',
        'The tram hums through Veridan, and you look straight ahead.',
        'Whatever comes next, it’s yours to decide.'
      ]
    }
  },
  father: {
    title: 'Two tickets',
    over: names => `You were expelled. ${names} gave up a seat at VU to go with you.`,
    lines({ who: [one] }) {
      const { They, them, they, their } = PRONOUNS[genderOf(character(one))]
      return [
        `${nameOf(one)} is at your door before you’ve found the tape, with a bag of ${their} own.`,
        `You tell ${them} that nobody expelled ${them}. ${They} says ${they} knows.`,
        'Campus security walks you both to the gates and doesn’t ask which of you has to go.',
        `On the tram ${they} hands you your ticket, then checks twice that ${they} still has the other one.`,
        'Two seats go back into the draw today. Somewhere two strangers will scream and call home, the way you both once did.',
        'Veridan slides past the window, and for the first time today you breathe out.'
      ]
    }
  }
}

const told: Record<Fate['kind'], (names: string) => string> = {
  together: names => `The reader and ${names} have both been expelled at the hearing and leave Veridan together tonight.`,
  behind: names => `The reader has been expelled at the hearing. ${names} was let stay, and stays behind.`,
  missed: names => `The reader never went to the hearing and was expelled without being heard, by a letter from the Dean this afternoon.${names ? ` ${names} went in alone and sat beside the empty chair. That the reader never came is the heart of this goodbye: say so plainly in one line, let ${names} answer it in their own way, and do not let it be forgiven in passing.` : ''}`,
  alone: () => 'The reader, who is pregnant, has been expelled at the hearing and leaves Veridan alone.',
  father: names => `The reader, who is pregnant, has been expelled at the hearing. ${names}, the father, was not, and leaves with the reader all the same.`
}

/** Has the opening nobody will play write the reader's goodbye instead. */
export function farewellRequest(request: StructuredRequest, date: number, time: number): StructuredRequest | undefined {
  const fate = time === 1 ? fateOf(atHearing(), atHearing() ? [] : heldOn(date, true), date) : undefined
  const { properties, required } = request.schema.schema
  if (!fate || !properties || typeof properties !== 'object' || !Array.isArray(required)) return undefined
  const names = listed(fate.who)
  const { kind, by, gone } = fate
  return {
    ...request,
    user: [request.user, '',
      'THE LAST EVENING',
      `Forget the evening above: the story ends here. ${told[kind](names)}${kind === 'missed' && gone ? ` ${names} was expelled too.` : ''}${by ? ` ${nameOf(by)} had come to the hearing to speak for the reader.` : ''}`,
      `For ${farewellField}, write the reader's goodbye to Venus University in six to nine lines of narration, one entry each, one or two short sentences apiece: packing up, who comes to see them off or does not, the walk to the gates with campus security, and the Loop tram out of Veridan. Second person, present tense, dry and warm rather than sentimental, with small things only this story would have. Take from RECENTLY what was really said and done, and how people parted. Every student got in by a lottery draw, so this seat goes to a stranger in the next one and cannot be won back; let one line touch on that, without saying when the reader's own number was drawn. End on a quiet image.`,
      'Nobody brings in a birth, a due date or the years after, nobody is let back in, and there are no headings or dates.',
      'Only this is read. Keep every other field as short as it may be, with one short line in "lines" and empty lists.'
    ].join('\n'),
    schema: { ...request.schema, schema: {
      ...request.schema.schema, properties: { ...properties, [farewellField]: { type: 'array', items: { type: 'string' } } }, required: [...required, farewellField]
    } }
  }
}

/** The goodbye as it was written, or nothing where it was not. */
function written(opening: Readonly<Record<string, unknown>> | null): string[] | undefined {
  const raw = opening?.[farewellField]
  const lines = (Array.isArray(raw) ? raw : []).flatMap(one => typeof one === 'string' && one.trim() && one.trim().length <= longest ? [one.trim()] : [])
  return lines.length >= least ? lines.slice(0, most) : undefined
}

export const gameOverWords: ModHooks['gameOverWords'] = ({ reason, opening }) => {
  const { fate } = relationships.read()
  if (reason !== 'expulsion' || !fate) return undefined
  const { title, over, lines } = scenes[fate.kind]
  return { title, lines: written(opening) ?? lines(fate), message: [`Your university life is over. ${over(listed(fate.who), fate.gone)} You can load an earlier save from the main menu.`] }
}

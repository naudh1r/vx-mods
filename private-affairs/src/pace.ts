import { scene } from '@vx/modkit/renderer'
import { READER_SPEAKER } from '@vx/modkit/shared'

/** How a visit to a doctor unfolds, the same wherever it is: getting there, being called in, and time to talk. */

/** How many turns the reader has had in this scene since the one that began it. */
export const turnsIn = () => Math.max(0, (scene()?.lines ?? []).filter(line => line.speaker === READER_SPEAKER).length - 1)

/** What holds once it is under way. */
export const unhurried = 'What SCENE SO FAR shows of it is done and not played again. Nobody hurries it: where the doctor or anybody else asks the reader something, the reply ends there for the answer.'

/** What the reply about to be written plays of it, `arrival` being how the reader gets there. */
export function pace(arrival: string): string {
  const turn = turnsIn()
  return turn === 0 ? `This first reply only brings them there: ${arrival}, a name is given at the front desk and they sit down to wait. Nobody is called in yet. It ends on something for the reader to answer.`
    : turn === 1 ? `The doctor may call them in now. The visit is not over in this reply and nobody leaves the building. ${unhurried}` : unhurried
}

/** Whether a visit has only begun, and cannot be over. */
export const early = () => turnsIn() < 2

import { useCharacter, useProfileImageUrl } from '@vx/modkit/renderer'

/** Somebody's face with their first name. */
export function Face({ charId }: { charId: string }) {
  const npc = useCharacter(charId)
  const face = useProfileImageUrl(charId)
  return <span className="pa-face"><span className="vu-arch"><span className="vu-crop">{face && <img className="vu-crop-img" src={face} alt="" />}</span></span>{npc?.firstName}</span>
}

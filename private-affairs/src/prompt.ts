// Only a continuation whose stage removed end_scene needs this. The text between headers is editable.
export function keepSceneOpen(user: string): string {
  const turn = user.lastIndexOf('\nYOUR TURN\n')
  if (turn < 0 && !user.startsWith('YOUR TURN\n')) return user
  const start = user.indexOf('\nENDING THE SCENE\n', Math.max(0, turn))
  const end = user.indexOf('\nSUMMARY\n', start + 1)
  return start < 0 || end < 0 ? user : user.slice(0, start) + user.slice(end)
}

// Only the quoted conversation, never the instructions that follow it.
export function visibleText(user: string, header: 'RECENT MESSAGES' | 'SCENE SO FAR'): string {
  const block = user.split(header + "\n'''\n")[1]
  return block?.split("\n'''")[0] ?? ''
}

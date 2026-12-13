const cameraMessages: Partial<Record<number, string>> = {
  1: "Can't see you.",
  2: 'Only one face, please.',
  3: 'Centre your face.',
  5: 'Too dark.',
  6: 'Too bright.',
  12: 'Hold still.',
  13: 'Move back.',
  14: 'Come closer.',
  17: 'Look at the screen.'
}

export function validationMessage(code: number, hint: string): string {
  if (code === 0) return ''
  return cameraMessages[code] ?? (hint.trim() || 'Adjust your camera and try again.')
}

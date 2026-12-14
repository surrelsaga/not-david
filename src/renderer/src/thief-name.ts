export const THIEF_NAMES = [
  'The Grey Fox', 'Velvet Hands', 'Night Owl', 'The Shadow',
  'Silk Gloves', 'Quiet Cat', 'Silver Mask', 'The Magpie',
  'Black Kite', 'Ghost Step', 'The Moth', 'Sly Jack'
] as const

export function randomThiefName(random = Math.random): string {
  return THIEF_NAMES[Math.floor(random() * THIEF_NAMES.length)]
}

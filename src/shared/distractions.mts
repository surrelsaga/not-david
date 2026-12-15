export const DISTRACTION_PRICES = { pigeon: 3, spider: 5, fly: 8, slime: 5 } as const
export type Distraction = keyof typeof DISTRACTION_PRICES
export const DISTRACTIONS = Object.keys(DISTRACTION_PRICES) as Distraction[]

export const isDistraction = (value: unknown): value is Distraction =>
  typeof value === 'string' && Object.hasOwn(DISTRACTION_PRICES, value)

export const priceFor = (kind: Distraction, targetIsLeader: boolean): number =>
  Math.max(1, DISTRACTION_PRICES[kind] - Number(targetIsLeader))

export const canAfford = (coins: number, kind: Distraction, targetIsLeader = false): boolean =>
  coins >= priceFor(kind, targetIsLeader)

export const coinInReach = (coin: { x: number; y: number }, feet: { x: number; y: number }): boolean =>
  Math.abs(coin.x - feet.x) <= 10 && Math.abs(coin.y - feet.y) <= 14

export const DISTRACTION_MS = 4000
export type IncomingDistraction = { kind: Distraction; from: string; expiresAt: number }

export function activeDistraction(
  incoming: IncomingDistraction | undefined, now: number, showFlies: boolean
): IncomingDistraction | undefined {
  if (incoming && now < incoming.expiresAt && (showFlies || incoming.kind !== 'fly')) return incoming
}

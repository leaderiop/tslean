// T-P6-321: state that code the model does not run gives to its caller, in a program whose own writes (a field of an instance, a
// map, a module binding) cannot change a literal of data. `../input.ts` has writes that could: there the same state is refused.

const LIMITS = { low: 1, high: 9 }
const cache = new Map<string, number>()
let current: number[] = [1]

export class Cart {
  private total = 0
  add(n: number): void {
    this.total = this.total + n
  }
}
export function fill(cart: Cart): object {
  cart.add(LIMITS.high)
  return LIMITS
}
export function remember(key: string): object {
  cache.set(key, 1)
  return LIMITS
}
export function rebind(next: number[]): object {
  current = next
  return current.length > 1 ? LIMITS : {}
}
export const limits = (n: number): number => LIMITS.low * 10 + LIMITS.high + n

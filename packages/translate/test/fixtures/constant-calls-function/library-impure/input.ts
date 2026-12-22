// T-OUT-19 (C10.16): a callee whose library call has no value Lean can compute stays refused, and the detail names the call.
// The call is `Math.sin`, an unmodelled function of its argument: the front end refuses `Math.random` itself (T-P6-89).
export const roll = (): number => Math.sin(1)
export const ROLL: number = roll()
// `Date.now()` reads the clock (T-P6-60): `stamp` takes its reads as a parameter, and the front end refuses `STAMP`
// (TSL-E214: the module's load reads the clock), which never reaches the translator
export const stamp = (): number => Date.now()
export const STAMP: number = stamp()
// partial in the model (T-OUT-17's class): a library call whose run leaves the model stays a located refusal
export const floorHalf = (n: number): number => Math.floor(n / 2)
export const FRAC: number = floorHalf(7)
export const viaRoll = (): number => roll() + 1
export const VIA_ROLL: number = viaRoll()
export const DIRECT: number = Math.sin(1)
// `sort` of more than one element is a merge sort Lean's evaluator does not unfold: the run names the call, in a callee as directly
export const sorted = (xs: ReadonlyArray<number>): ReadonlyArray<number> => [...xs].sort((a, b) => a - b)
export const SORTED: ReadonlyArray<number> = sorted([3, 1, 2])
export const DIRECT_SORTED: ReadonlyArray<number> = [3, 1, 2].sort((a, b) => a - b)
// a recursive callee that reaches an external: the walk that names the call ends on the cycle (self, and mutual). The
// recursive call comes first in reference order, so the walk meets the cycle before it meets the external.
export function rec(n: number): number { return n > 0 ? rec(n - 1) : Math.sin(1) }
export const RC: number = rec(2)
export function ping(n: number): number { return n > 0 ? pong(n - 1) : Math.sin(1) }
export function pong(n: number): number { return ping(n) }
export const PP: number = pong(1)
// a function that reaches it passed as a value: the external is reached over the value edge, and named
export function apply(f: () => number): number { return f() }
export function viaValue(): number { return apply(roll) }
export const VV: number = viaValue()

// T-OUT-19 (C10.16): a callee whose library call has no value Lean can compute stays refused, and the detail names the call.
export const roll = (): number => Math.random()
export const ROLL: number = roll()
export const stamp = (): number => Date.now()
export const STAMP: number = stamp()
// partial in the model (T-OUT-17's class): a library call whose run leaves the model stays a located refusal
export const floorHalf = (n: number): number => Math.floor(n / 2)
export const FRAC: number = floorHalf(7)
export const viaRoll = (): number => roll() + 1
export const VIA_ROLL: number = viaRoll()
export const DIRECT: number = Math.random()
// `sort` of more than one element is a merge sort Lean's evaluator does not unfold: the run names the call, in a callee as directly
export const sorted = (xs: ReadonlyArray<number>): ReadonlyArray<number> => [...xs].sort((a, b) => a - b)
export const SORTED: ReadonlyArray<number> = sorted([3, 1, 2])
export const DIRECT_SORTED: ReadonlyArray<number> = [3, 1, 2].sort((a, b) => a - b)

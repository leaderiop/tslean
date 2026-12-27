/** T-P6-350: a constant whose initialiser runs a function that another constant holds. Lean computes no value of a call of a recursive
 * function, so a constant `c…`, whose initialiser makes one, is refused; `k…` only holds such a function, or does not reach the call. */
import { heldElsewhere } from "./held.ts"

type Step = (n: number) => number
interface Box { readonly step: Step; readonly k: number }

function down(n: number): number {
  return n === 0 ? 7 : down(n - 1)
}
function isEven(n: number): boolean {
  return n === 0 ? true : isOdd(n - 1)
}
function isOdd(n: number): boolean {
  return n === 0 ? false : isEven(n - 1)
}
const inc: Step = (n) => n + 1
const heldDown: Step = down
const heldEven: (n: number) => boolean = isEven
const heldInc: Step = inc
const again: Step = heldDown
const list: readonly Step[] = [inc, down]
const box: Box = { step: down, k: 2 }
const maybe: Step | undefined = down
const runs: Step = (n) => down(n) + 1
const guarded: Step = (n) => (n > 5 ? down(n) : n)
const looping: Step = (n) => {
  let i = 0
  while (i < n) i++
  return i
}
const heldLooping: Step = looping
const thrower: Step = (n) => {
  if (n > 5) throw new Error("large")
  return n
}
const heldThrower: Step = thrower
function circle(n: number): number {
  return n === 0 ? 1 : heldCircle(n - 1)
}
const heldCircle: Step = circle
const apply = (f: Step, n: number): number => f(n)
const through = (n: number): number => heldDown(n)

// The recursion runs.
export const cDown: number = heldDown(3) + 1
export const cEven: number = heldEven(4) ? 1 : 0
// Each member of a cycle, at an argument it answers without a call of the other.
export const cEvenZero: number = isEven(0) ? 1 : 0
export const cOddZero: number = isOdd(0) ? 1 : 0
export const cElsewhere: number = heldElsewhere(2) + 1
export const cAgain: number = again(3) + 1
export const cBox: number = apply(box.step, 3) + 1
export const cMaybe: number = (maybe === undefined ? 0 : maybe(3)) + 1
export const cRuns: number = runs(3) + 1
export const cApplied: number = apply(heldDown, 3) + 1
export const cThrough: number = through(3) + 1
export const cReduced: number = [1, 2].reduce((n, m) => heldDown(n) + m, 0)
export const cGuarded: number = guarded(6) + 1
export const cCircle: number = heldCircle(2) + 1
export const cDirect: number = down(3)
// Another reason, through a constant.
export const cLooping: number = heldLooping(3) + 1
export const cThrower: number = heldThrower(3) + 1
// The recursion does not run.
export const kInc: number = heldInc(3) + 1
export const kFirst: number = box.k + 1
export const kLength: number = list.length + 1
export const kTested: number = (maybe === undefined ? 0 : 5) + 1
export const kNever: number = (box.k > 5 ? heldDown(3) : 4) + 1
export const kAppliedInc: number = apply(heldInc, 3) + 1
export const kGuarded: number = guarded(2) + 1
export const kNeverDirect: number = (box.k > 5 ? down(3) : 4) + 1

/** T-P6-351: a constant whose functions throw at two types is refused where it stands; so is a call the model has no place for. */
import { Effect } from "effect"
import { strict } from "./elsewhere.ts"

type Step = (n: number) => number
interface Worse { readonly why: string }
interface Box { readonly step: Step }

const other = (n: number): number => {
  const worse: Worse = { why: "w" }
  if (n < 0) throw worse
  return n
}
const untyped = (n: number): number => {
  if (n < 0) throw "s"
  return n
}
const plain: Step = (n) => n + 1
const held: Step = strict

export const twoTypes: readonly Step[] = [strict, other]
export const typedAndNot: readonly Step[] = [untyped, held]
export const writtenAndNot: readonly Step[] = [(n) => {
  if (n < 0) throw "s"
  return n
}, strict]
export const inField: Box = { step: strict }
export const inFieldOfList: readonly Box[] = [{ step: plain }, { step: held }]
export const lambdaInField: Box = { step: (n) => held(n) + 1 }
export const value: number = held(3) + 1
export const valueOfTwo: number = held(3) + other(2)
export const inEffect = (n: number): Effect.Effect<number> => Effect.gen(function* () { return held(n) })
// No declared thrower in a field: a value, as before.
export const plainField: Box = { step: plain }
export const untypedField: Box = { step: untyped }
export const readsField = (n: number): number => { const g = untypedField.step; return g(n) }
export const stepOfField: Step = plainField.step
export const fieldAndThrower: readonly Step[] = [plainField.step, held]
// The field is the other constant's: this one holds one declared thrower.
export const boxAndThrower: readonly [Box, Step] = [plainField, held]

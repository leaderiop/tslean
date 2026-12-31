/** T-P6-722: a constant that puts a function which throws a declared type into a field, or takes one out of a field beside such a function.
 * The field has `TslValue`, and so have the thrower and all that names it: each was refused (T-P6-351). */
import { strict } from "./elsewhere.ts"

type Step = (n: number) => number
interface Box { readonly step: Step }

const plain: Step = (n) => n + 1
const held: Step = strict
const inField: Box = { step: strict }
const inFieldOfList: readonly Box[] = [{ step: plain }, { step: held }]
const lambdaInField: Box = { step: (n) => held(n) + 1 }
const plainField: Box = { step: plain }
const fieldAndThrower: readonly Step[] = [plainField.step, held]

const run = (box: Box, n: number): number => {
  const step = box.step
  return step(n)
}
export const ofField = (n: number): number => run(inField, n)
export const ofLambda = (n: number): number => run(lambdaInField, n)
export const ofFieldOfList = (n: number): number => {
  const box = inFieldOfList[1]
  return box === undefined ? 0 : run(box, n)
}
export const ofBoth = (n: number): number => {
  const step = fieldAndThrower[1]
  return step === undefined ? 0 : step(n)
}
export const ofHeld = (n: number): number => held(n)

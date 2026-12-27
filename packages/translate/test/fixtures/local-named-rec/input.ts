/** T-P6-276: the words that Lean reads as syntax only at some places (`let rec`), as every kind of name. */
export interface Words {
  readonly rec: number
  readonly assert: number
  readonly requires: number
  readonly ensures: number
}
const words = (n: number): Words => ({ rec: n, assert: n + 1, requires: n + 2, ensures: n + 3 })

export const taken = ({ rec }: { readonly rec: number }): number => rec
export const destructured = (n: number): number => {
  const { rec, assert, requires, ensures } = words(n)
  return rec + assert * 2 + requires * 3 + ensures * 4 + taken({ rec })
}

export const constants = (n: number): number => {
  const rec = n > 1 ? 1 : 2
  const assert = rec + n
  const requires = assert * 2
  const ensures: number | undefined = n > 1 ? requires : undefined
  if (ensures === undefined) return rec
  return ensures
}

export const reassigned = (n: number): number => {
  let rec = n
  let assert = 1
  let requires = 2
  let ensures = 3
  rec = rec + 1
  assert += rec
  requires += assert
  while (ensures < requires) ensures += rec
  return ensures
}

export const loops = (n: number): number => {
  let sum = 0
  for (const rec of [n, 1]) sum += rec
  for (const assert of [n, 2]) sum += assert * 2
  for (const requires of [n, 3]) sum += requires * 3
  for (const ensures of [n, 4]) sum += ensures * 4
  return sum
}

export const lambdas = (n: number): number => {
  const rec = (x: number): number => x + 1
  const assert = (requires: number): number => rec(requires) * 2
  return [n].map((rec) => rec + 1).map((assert) => assert + 1).map((requires) => requires * 2).map((ensures) => ensures * 3).reduce((a, b) => a + b, assert(n))
}

export const parameters = (rec: number, assert: number, requires: number, ensures: number): number => {
  rec = rec + 1
  assert += rec
  requires += assert
  ensures += requires
  return ensures
}
export const allGiven = (n: number): number => parameters(n, 1, 2, 3)

const failing = (n: number): number => {
  if (n > 1) throw new RangeError("above")
  return n
}
export const caught = (n: number): number => {
  let sum = 0
  try {
    sum = failing(n)
  } catch (rec) {
    sum = 5
  }
  try {
    return sum + failing(n)
  } catch (ensures) {
    return sum * 2
  }
}

export function rec(n: number): number {
  return n <= 0 ? 0 : rec(n - 1) + 1
}
export function assert(n: number): void {
  if (n < 0) throw new RangeError("below")
}
export const requires = (n: number): number => n + 1
export const ensures = 3
export const functions = (n: number): number => {
  assert(n)
  const given = requires(n)
  assert(given)
  return rec(given) + ensures
}

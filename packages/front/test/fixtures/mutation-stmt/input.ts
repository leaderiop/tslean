// T-P2-128: statement forms of lower/stmt.ts that no other front test reaches, each a declaration of its own.
export function debuggerInBody(): number {
  debugger
  return 1
}
export function classInBody(): number {
  class Local {}
  return 1
}
export function parenAssign(): number {
  let x = 0
  ;(x = 2)
  return x
}
export function nonNullIncrement(o: { n?: number }): number {
  o.n!++
  return 1
}
export function callResultIncrement(f: () => { n: number }): number {
  f().n++
  return 1
}
export function recordLogical(r: Record<string, number | undefined>): number {
  r["k"] ??= 1
  return 1
}
export function defaultAfterCase(x: number): number {
  switch (x) {
    case 1:
    default:
      return 2
  }
}
export function lastCaseFallsOut(x: number): number {
  switch (x) {
    case 1:
  }
  return 0
}
export function caseFallsThrough(x: number): number {
  let y = 0
  switch (x) {
    case 1:
      y = 1
    case 2:
      return y
  }
  return y
}
export function forOfExpressionHead(xs: number[]): number {
  let a = 0
  for (a of xs) {
    break
  }
  return a
}
export function forOfDestructure(xs: [number, number][]): number {
  for (const [a] of xs) return a
  return 0
}
export function forOfVar(xs: number[]): number {
  for (var a of xs) return a
  return 0
}
export function catchDestructure(): number {
  try {
    return 1
  } catch ({ message }) {
    return 2
  }
}
export function breakOutside(): number {
  // @ts-expect-error a break outside a loop
  break
  return 1
}
export function breakUnknownLabel(xs: number[]): number {
  for (const x of xs) {
    // @ts-expect-error no such label
    break nowhere
  }
  return 1
}
export function continueOutside(): number {
  // @ts-expect-error a continue outside a loop
  continue
  return 1
}
export function continueUnknownLabel(xs: number[]): number {
  for (const x of xs) {
    // @ts-expect-error no such label
    continue nowhere
  }
  return 1
}
export function continueOuter(): number {
  let s = 0
  outer: for (let i = 0; i < 3; i++) {
    for (let j = 0; j < 3; j++) {
      if (j === 1) continue outer
      s += j
    }
  }
  return s
}
export function fieldThenCounter(): number {
  const o = { p: { x: 0 }, m: 1 }
  o.p.x = o.m++
  return o.p.x
}
export function elementCounter(xs: [number]): number {
  const o = { p: { x: 0 } }
  o.p.x = xs[0]++
  return o.p.x
}
export function letPattern(): number {
  // @ts-expect-error a destructuring declaration needs an initializer
  let [a]: number[]
  return 1
}
export function tupleRest(...xs: [number, string]): number {
  return xs[0]
}
export function callsTupleRest(): number {
  return tupleRest(1, "a")
}
export function powAssign(): number {
  let x = 2
  x **= 2
  return x
}

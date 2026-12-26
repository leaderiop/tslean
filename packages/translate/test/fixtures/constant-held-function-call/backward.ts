/** Functions that write their parameter back and call a function a constant holds. The front end does not admit one, so the test builds
 * their TSIR by hand; Node runs them here. */
type Counter = { n: number }
type Holder = { readonly g: () => number }

const five = (): number => 5
const fail = (): number => {
  throw "y"
}
/** Declares no throw, and its error type is fixed: it calls what a record field holds. */
const ask = (): number => {
  const h: Holder = { g: () => 4 }
  const g = h.g
  return g()
}
const held: () => number = five
const maybe: (() => number) | undefined = five
const heldFail: () => number = fail
const maybeFail: (() => number) | undefined = fail

export function setHeld(c: Counter): number {
  c.n = held()
  return c.n + 1
}
export function setNarrowed(c: Counter): number {
  c.n = maybe === undefined ? 0 : maybe()
  return c.n + 1
}
export function setThenFail(c: Counter): number {
  c.n = c.n + 5
  return heldFail()
}
export function setThenFailNarrowed(c: Counter): number {
  c.n = c.n + 5
  return maybeFail === undefined ? 0 : maybeFail()
}
export function lateWrite(c: Counter): number {
  const f = (): number => heldFail()
  c.n = c.n + 5
  return f()
}
export function setThenAsk(c: Counter): number {
  c.n = c.n + 5
  return ask()
}
export function lateWriteAsk(c: Counter): number {
  const f = (): number => ask()
  c.n = c.n + 5
  return f()
}
export function lateWriteHeld(c: Counter): number {
  const f = (): number => held()
  c.n = c.n + 5
  return f()
}

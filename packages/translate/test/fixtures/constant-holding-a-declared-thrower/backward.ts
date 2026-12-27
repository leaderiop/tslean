/** Functions that write their parameter back and call a constant that holds a declared thrower. The front end does not admit one, so the
 * test builds their TSIR by hand; Node runs them here. */
type Counter = { n: number }
interface Bad { readonly code: number }

const fail = (): number => {
  const bad: Bad = { code: 3 }
  throw bad
}
const held: () => number = fail
const maybe: (() => number) | undefined = fail

export function setThenFail(c: Counter): number {
  c.n = c.n + 5
  return held()
}
export function setThenFailNarrowed(c: Counter): number {
  c.n = c.n + 5
  return maybe === undefined ? 0 : maybe()
}

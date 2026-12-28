/** The functions of `input.ts` that hand on what they read under a key nobody knows. That may be the built-in Function, which makes code out of a
 * text and can write any object, so beside a call out of data they refuse the module state of the program (T-P6-461), and have one of their own. */
type Fn = (n: number) => number

const dbl = (n: number): number => n * 2
const inc = (n: number): number => n + 1

export const viaIndex = (gs: ReadonlyArray<Fn>, i: number, n: number): number => {
  const g = gs[i]
  return g === undefined ? -1 : g(n)
}
export const indexPresent = (n: number): number => viaIndex([dbl, inc], 1, n)
export const indexAbsent = (n: number): number => viaIndex([dbl, inc], 2, n)

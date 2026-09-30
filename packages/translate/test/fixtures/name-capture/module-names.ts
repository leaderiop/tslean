// T-P2-40: module declarations spelled like names the emitted Lean uses
// unqualified. In the module's namespace Lean prefers its own `none` to the
// root one, so `return undefined` (emitted `return none`) returned the
// constant below: useNone(3) was `some 5` in Lean, `undefined` in Node.

const flag: boolean = true
const inner: number | undefined = flag ? 5 : undefined
export const none: number | undefined = inner

export function useNone(a: number): number | undefined {
  if (a > 0) return undefined
  return a
}

export function some(a: number): number {
  return a + 1
}

export function optOf(a: number): number | undefined {
  if (a > 0) return some(a)
  return undefined
}

export function readNone(): number | undefined {
  return none
}

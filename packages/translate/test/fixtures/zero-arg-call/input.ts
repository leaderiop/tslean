// T-P2-38: calls of functions of no parameter — a local lambda, a parameter,
// a module function passed as a value, thunks in a list. Every function is
// checked against a fresh Node run (`packages/translate/test/zero-arg-call.test.ts`).

export interface Err {
  readonly _tag: "Err"
  readonly code: number
}

export const shorthand = (k: number): { readonly k: number } => {
  const f = (): { readonly k: number } => ({ k })
  return f()
}

export function thunkParam(a: number): number {
  const run = (g: () => number): number => g() + 1
  return run(() => a * 2)
}

export function lazyThrow(a: number): number {
  const boom = (): number => {
    throw { _tag: "Err", code: a } as Err
  }
  if (a > 0) return boom()
  return 0
}

export function five(): number {
  return 5
}

export function passModuleFn(a: number): number {
  const run = (g: () => number): number => g() + a
  return run(five)
}

export function callTwice(a: number): number {
  const f = (): number => a + 1
  return f() + f()
}

export function thunks(xs: readonly number[]): number {
  const fs = xs.map((x) => () => x * 3)
  let s = 0
  for (const f of fs) s = s + f()
  return s
}

/** A module function read as a value by a declaration that sorts before it
 * (reviewer, T-P2-38): its definition must be emitted first. */
export function aliasLater(a: number): number {
  const g = seven
  return g() + a
}

export function seven(): number {
  return 7
}

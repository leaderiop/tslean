// T-FLOW-27 (C01.21): a call that omits a trailing optional parameter passes `none` for it.

export type Fn = (x: number) => number

// A function-typed optional parameter: omitted, present, explicit `undefined`.
export const optParam = (n: number, g?: Fn): number => (g === undefined ? n : g(n))
export const callOmit = (n: number): number => optParam(n)
export const callPresent = (n: number): number => optParam(n, (x) => x + 1)
export const callUndefined = (n: number): number => optParam(n, undefined)

// A plain optional parameter.
export const optNum = (n: number, k?: number): number => (k === undefined ? n * 2 : n + k)
export const numOmit = (n: number): number => optNum(n)
export const numPresent = (n: number): number => optNum(n, 5)
export const numUndefined = (n: number): number => optNum(n, undefined)

// Two trailing optionals: none given, the first given, both given.
export function two(n: number, a?: number, b?: Fn): number {
  const x = a === undefined ? n : n + a
  return b === undefined ? x : b(x)
}
export const twoNone = (n: number): number => two(n)
export const twoFirst = (n: number): number => two(n, 10)
export const twoBoth = (n: number): number => two(n, 10, (x) => x * 3)
export const twoSkip = (n: number): number => two(n, undefined, (x) => x * 3)

// A local lambda callee.
export function localCallee(n: number): number {
  const f = (m: number, k?: number): number => (k === undefined ? m - 1 : m - k)
  return f(n) + f(n, 4)
}

// A recursive group: each calls the other with the trailing optional omitted.
export function evenSteps(n: number, acc?: number): number {
  const a = acc === undefined ? 0 : acc
  return n <= 0 ? a : oddSteps(n - 1, a + 1)
}
export function oddSteps(n: number, acc?: number): number {
  const a = acc === undefined ? 100 : acc
  return n <= 0 ? a : evenSteps(n - 1)
}
export const recStart = (n: number): number => evenSteps(n)

// A string (text) optional.
export const greet = (name: string, greeting?: string): string => (greeting === undefined ? "hello " : greeting) + name
export const greetOmit = (name: string): string => greet(name)
export const greetPresent = (name: string): string => greet(name, "hi ")

// A self-recursive callee that calls itself with the trailing optional omitted.
export function countdown(n: number, acc?: number): number {
  const a = acc === undefined ? 1000 : acc
  return n <= 0 ? a : n === 1 ? countdown(0) : countdown(n - 1, a + n)
}

// Only an optional parameter, called with no argument: a local lambda (not the `()` thunk) and a module function.
export const onlyOpt = (k?: number): number => (k === undefined ? 1 : k)
export function zeroArgs(n: number): number {
  const f = (k?: number): number => (k === undefined ? n : n * k)
  return f() + f(2) + onlyOpt() + onlyOpt(7)
}

// An Option-typed callee: the narrowed optional function parameter `g` has its own trailing optional `k`, which the
// call `g(n)` omits (the padding reads `g`'s signature through the `Option` layer).
export const optG = (n: number, g?: (x: number, k?: number) => number): number => (g === undefined ? n : g(n))
export const callOptG = (n: number): number => optG(n, (x, k) => (k === undefined ? x + 1 : x + k))
export const callOptGOmit = (n: number): number => optG(n)

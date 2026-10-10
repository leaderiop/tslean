type Fn = (n: number) => number
type Holder = { readonly k: number; readonly run: Fn }

export const ENABLED = true
export const FACTOR = 3

export const dbl = (n: number): number => n * 2
export const inc = (n: number): number => n + 1
export const apply = (f: Fn, n: number): number => f(n)
export const scale = (n: number): number => n * FACTOR

// ---- a constant that names a module function ------------------------------------------------------------------------
export const DIRECT: Fn = dbl
export const HANDLER: Fn | undefined = ENABLED ? dbl : undefined
export const OFF: Fn | undefined = !ENABLED ? dbl : undefined
export const IN_LAMBDA: Fn = (n) => dbl(n) + 1
export const LAMBDA_ARRAY: ReadonlyArray<Fn> = [(n) => inc(n), (n) => dbl(inc(n))]
export const FUNCTIONS: ReadonlyArray<Fn> = [dbl, inc]
export const PICK: Fn = FUNCTIONS[1] ?? dbl
export const BOX: Holder = { k: 7, run: dbl }
// A constant that CALLS a function is not a pure term (TSL-E502, unchanged): the refusal line takes its place after the function.
export const CALLED: number = dbl(21)

// ---- chains ---------------------------------------------------------------------------------------------------------
export const CHAIN: Fn | undefined = HANDLER
export const CHAIN2: Fn | undefined = CHAIN

// ---- a function that reads such a constant ---------------------------------------------------------------------------
export const useDirect = (n: number): number => DIRECT(n)
export const useHandler = (n: number): number => (HANDLER === undefined ? -1 : HANDLER(n))
export const useOff = (n: number): number => (OFF === undefined ? -1 : OFF(n))
export const useInLambda = (n: number): number => IN_LAMBDA(n)
export const useArray = (n: number): number => {
  const f = LAMBDA_ARRAY[1]
  return f === undefined ? -1 : f(n)
}
export const useFunctions = (n: number): number => {
  const f = FUNCTIONS[0]
  return f === undefined ? -1 : f(n)
}
export const usePick = (n: number): number => PICK(n)
export const useBox = (n: number): number => {
  const run = BOX.run
  return run(n) + BOX.k
}
export const useChain = (n: number): number => (CHAIN2 === undefined ? -1 : CHAIN2(n))

// ---- higher-order, a constant record holding a constant that names a function, a mutual block a constant names ------------
export const useApply = (n: number): number => apply(DIRECT, n) + apply(inc, n)
export const BOX2: Holder = { k: 1, run: DIRECT }
export const useBox2 = (n: number): number => {
  const run = BOX2.run
  return run(n) + BOX2.k
}
export function isEven(n: number): boolean {
  return n === 0 ? true : isOdd(n - 1)
}
export function isOdd(n: number): boolean {
  return n === 0 ? false : isEven(n - 1)
}
export const PARITY: ReadonlyArray<(n: number) => boolean> = [isEven, isOdd]
export const useParity = (n: number): number => {
  const f = PARITY[0]
  return f !== undefined && f(n) ? 1 : 0
}

// ---- a constant after a function that reads a constant that names a function -------------------------------------------
export const TWICE: Fn = (n) => useDirect(useDirect(n))
export const useTwice = (n: number): number => TWICE(n)

// ---- the controls: a constant that names no function keeps its place before every function --------------------------------
export const PLAIN_A = 10
export const PLAIN_B: ReadonlyArray<number> = [PLAIN_A, 20]
export const readPlain = (n: number): number => n + PLAIN_A + (PLAIN_B[1] ?? 0)

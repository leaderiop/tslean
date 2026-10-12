export function sum(...xs: number[]): number {
  let total = 0
  for (const x of xs) total = total + x
  return total
}

export function callLiteral(): number {
  return sum(1, 2, 3)
}

export function callEmpty(): number {
  return sum()
}

export function callSpread(ys: number[]): number {
  return sum(...ys)
}

export function callMixed(ys: number[]): number {
  return sum(1, ...ys)
}

export const lambdaRest = (): number => {
  const f = (...xs: number[]): number => xs.length
  return f(1, 2)
}

export function tupleRest(...pair: [number, number]): number {
  return pair[0]
}

export function ok(n: number): number {
  return n + 1
}

export function fnParam(f: (...xs: number[]) => number): number {
  return f(1, 2)
}

export function apply2(f: (a: number, b: number) => number): number {
  return f(1, 2)
}

export function passLambda(): number {
  return apply2((...xs: number[]) => xs.length)
}

export function lamAsVar(): number {
  const f = (...xs: number[]) => xs.length
  return apply2(f)
}

export function ret(): (a: number, b: number) => number {
  return (...xs: number[]) => xs.length
}

export function mapLam(ys: number[]): number[] {
  return ys.map((...a: number[]) => a.length)
}

export function everyRest(xs: ReadonlyArray<string>): boolean {
  return xs.every((...seen: string[]) => seen.length > 0)
}

export function fnExprRest(): number {
  return apply2(function (...xs: number[]) { return xs.length })
}

export function objMethodRest(): number {
  const o = { m(...xs: number[]) { return xs.length } }
  return o.m(1, 2)
}

export function condRest(c: boolean): number {
  return apply2(c ? (...xs: number[]) => 1 : (a: number, b: number) => a + b)
}

export function coalesceRest(g: ((a: number, b: number) => number) | undefined): number {
  return apply2(g ?? ((...xs: number[]) => xs.length))
}

export function arrayElemRest(): number {
  const fs = [(...xs: number[]) => xs.length]
  return apply2(fs[0]!)
}

export function genericCb<T>(f: (a: T, b: T) => number, v: T): number {
  return f(v, v)
}

export function genericRest(): number {
  return genericCb((...xs: number[]) => xs.length, 1)
}

export function satisfiesRest(): number {
  return apply2(((...xs: number[]) => xs.length) satisfies (a: number, b: number) => number)
}

export function asRest(): number {
  return apply2(((...xs: number[]) => xs.length) as (a: number, b: number) => number)
}

export function iifeRest(): number {
  return ((...xs: number[]) => xs.length)(1, 2)
}

export function recordRest(): number {
  const r = { f: (...xs: number[]) => xs.length }
  return apply2(r.f)
}

export function defaultRest(f: (a: number, b: number) => number = (...xs: number[]) => xs.length): number {
  return f(1, 2)
}

// bind/call/apply of a rest function: refused by kind (TSL-E313: the IR carries no function value to invoke), never lowered as a different call.
export function sum2(...xs: number[]): number {
  return xs.length
}

export function bindRest(a: number): number {
  const g = sum2.bind(null, a)
  return g(1, 2)
}

export function callRest(a: number): number {
  return sum2.call(null, a, 2)
}

export function applyRestMethod(a: number): number {
  return sum2.apply(null, [a, 2])
}

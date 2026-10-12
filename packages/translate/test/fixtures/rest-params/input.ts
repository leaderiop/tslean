export function sum(...xs: number[]): number {
  let total = 0
  for (const x of xs) total = total + x
  return total
}

export function callLiteral(a: number, b: number, c: number): number {
  return sum(a, b, c)
}

export function callEmpty(): number {
  return sum()
}

export function callSpread(ys: number[]): number {
  return sum(...ys)
}

export function callMixed(a: number, ys: number[]): number {
  return sum(a, ...ys)
}

export function callBoth(ys: number[], zs: number[]): number {
  return sum(...ys, 7, ...zs)
}

export function leadingRest(first: number, ...rest: number[]): number {
  return first * 100 + rest.length
}

export function callLeading(a: number, ys: number[]): number {
  return leadingRest(a, ...ys) + leadingRest(a) + leadingRest(a, 1, 2)
}

export function optionalRest(a?: number, ...rest: number[]): number {
  return (a ?? -1) * 10 + rest.length
}

export function callOptional(x: number, ys: number[]): number {
  return optionalRest() + optionalRest(x) + optionalRest(x, ...ys)
}

export function readonlyRest(...xs: readonly number[]): number {
  return xs.length
}

export function callReadonly(ys: readonly number[]): number {
  return readonlyRest(...ys) + readonlyRest(1)
}

export function applyTwo(f: (a: number, b: number) => number, a: number, b: number): number {
  return f(a, b)
}

export function restToFixed(a: number, b: number): number {
  return applyTwo(sum, a, b)
}

export function lambdaToFixed(a: number, b: number): number {
  return applyTwo((...xs: number[]) => xs.length * 10 + (xs[0] ?? 0), a, b)
}

export function applyRest(f: (...xs: number[]) => number, ys: number[]): number {
  return f(...ys) + f() + f(1, 2)
}

export function restToRest(ys: number[]): number {
  return applyRest(sum, ys)
}

export function lambdaToRest(ys: number[]): number {
  return applyRest((...xs: number[]) => xs.length, ys)
}

export function returnsRest(): (...xs: number[]) => number {
  return (...xs: number[]) => xs.length + 1
}

export function callReturned(a: number): number {
  const g = returnsRest()
  return g(a, a) + g()
}

export function viaRecord(ys: number[]): number {
  const r = { f: sum }
  return applyRest(r.f, ys)
}

export function viaCond(c: boolean, ys: number[]): number {
  return applyRest(c ? sum : (...xs: number[]) => xs.length, ys)
}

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

export function everyRest(xs: ReadonlyArray<string>): boolean {
  return xs.every((...seen: string[]) => seen.length > 0)
}

// T-P6-45: destructuring parameters. Each entry point takes numbers (or an array of numbers) and is run in Node and,
// translated, in the real Lean compiler (destructuring-parameters.test.ts).

/** A declaration's tuple pattern. */
function tupleDecl([a, b]: readonly [number, number]): number {
  return a * 10 - b
}

export function declTuple(a: number, b: number): number {
  return tupleDecl([a, b]) + tupleDecl([b, a])
}

/** A lambda's tuple pattern, a string member read by index. */
export function lambdaTuple(a: number, b: number): number {
  const f = ([k, v]: readonly [string, number]): number => k.length * 100 + v
  return f([a < 0 ? "neg" : "pos!", b])
}

/** A lambda's object pattern. */
export function lambdaObject(a: number, b: number): number {
  const f = ({ a, b }: { a: number; b: number }): number => a - 2 * b
  return f({ a, b })
}

/** A contextually typed callback of `map`: `([k, v]) => …` over pairs. */
export function mapPairs(a: number, b: number): number[] {
  const ps: (readonly [number, number])[] = [[a, b], [b, a], [a, a]]
  return ps.map(([k, v]) => k * 3 + v)
}

/** A nested object pattern in a declaration. */
function nested({ q: { r }, x }: { readonly x: number; readonly q: { readonly r: number } }): number {
  return r * x + r
}

export function declNested(a: number, b: number): number {
  return nested({ x: a, q: { r: b } })
}

/** A pattern with a default, and a later default that reads one of its names. */
function defaulted([x, y]: readonly [number, number] = [1, 2], z: number = x): number {
  return x * 100 + y * 10 + z
}

export function declDefault(a: number, b: number): number {
  return defaulted() + defaulted([a, b]) + defaulted([b, a], 5)
}

/** A lambda's pattern with a default that reads captured locals. */
export function lambdaDefault(a: number, b: number): number {
  const f = ([x, y]: readonly [number, number] = [a, b]): number => x - 3 * y
  return f() * 1000 + f([b, a])
}

/** A declaration assigns one of its names. */
function assigns([x, y]: readonly [number, number]): number {
  x = x + y
  return x * y
}

export function declAssigns(a: number, b: number): number {
  return assigns([a, b])
}

/** An exported entry point whose parameter is an array pattern with a hole: the element may be absent. */
export function second([, s]: readonly number[]): number | undefined {
  return s
}

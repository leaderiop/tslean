// T-P6-31: parameters with default values. Each function is exercised by
// packages/front/test/default-parameter-values.test.ts against Node.

// A trailing default: omitted, `undefined` and given.
export function inc(x: number, step: number = 1): number {
  return x + step
}
export function incOmit(x: number): number {
  return inc(x)
}
export function incUndefined(x: number): number {
  return inc(x, undefined)
}
export function incGiven(x: number): number {
  return inc(x, 5)
}

// A default that reads an earlier parameter, evaluated per call.
export function width(lo: number, hi: number = lo + 10): number {
  return hi - lo
}
export function widthOmit(lo: number): number {
  return width(lo)
}

// Two defaults, the second reading the first.
export function pair(a: number = 2, b: number = a * 3): number {
  return a * 100 + b
}
export function pairNone(): number {
  return pair()
}
export function pairFirst(a: number): number {
  return pair(a)
}
export function pairSkip(b: number): number {
  return pair(undefined, b)
}

// A default with a side effect: it throws, and only when it is evaluated (per call, never at definition).
function required(): number {
  throw new Error("missing")
}
export function need(x: number = required()): number {
  return x * 2
}
export function needGiven(x: number): number {
  return need(x)
}
export function needOmitted(x: number): number {
  try {
    return need()
  } catch {
    return -x
  }
}

// A fresh array per call, built from an earlier parameter.
export function seed(n: number, xs: readonly number[] = [n, n]): number {
  return xs.length * 10 + (xs[0] ?? 0)
}
export function seedOmit(n: number): number {
  return seed(n) + seed(n + 1)
}

// The @std/semver shape: list defaults.
export function compareLists(v1: ReadonlyArray<string | number> = [], v2: ReadonlyArray<string | number> = []): number {
  return v1.length - v2.length
}
export function compareOmit(): number {
  return compareLists()
}

// A text default.
export function greet(name: string = "world"): string {
  return "hello " + name
}
export function greetOmit(): string {
  return greet()
}

// A parameter already typed `T | undefined`: the body still reads `T`.
export function optTyped(x: number | undefined = 4): number {
  return x + 1
}

// The body reassigns the defaulted parameter.
export function countdown(n: number = 3): number {
  let s = 0
  while (n > 0) {
    s = s + n
    n = n - 1
  }
  return s
}

// Lambdas: a module-level arrow, a local arrow called with and without the argument.
export const scale = (a: number, k: number = 2): number => a * k
export function scaleOmit(a: number): number {
  return scale(a)
}
export function localDefault(n: number): number {
  const f = (k: number = 3): number => n + k
  return f() * 100 + f(1)
}
export function localBlockDefault(n: number): number {
  const f = (k: number = n): number => {
    const d = k * 2
    return d
  }
  return f() + f(7)
}
// The default reads `b`, the body `a` and `b` again: captures in source order, each once (review F1).
export function localOrderDefault(a: number, b: number): number {
  const f = (k: number = b): number => a * 10 + b + k
  return f() * 1000 + f(1)
}

// A boolean default.
export function flag(x: number, neg: boolean = false): number {
  return neg ? -x : x
}
export function flagOmit(x: number): number {
  return flag(x)
}

// A function-typed parameter whose default is a rest lambda, adapted to the fixed-arity type at the flow site.
export function restDefault(f: (a: number, b: number) => number = (...xs: number[]) => xs.length): number {
  return f(1, 2)
}
export function restDefaultOmit(): number {
  return restDefault()
}
export function restDefaultGiven(n: number): number {
  return restDefault((a, b) => a * b + n)
}

// A `T | undefined` result that can fall off its end (`@std/semver`'s `difference`, extracted once its callee's
// defaults are lowered): JavaScript returns `undefined` there.
export function above(x: number, floor: number = 0): number | undefined {
  if (x > floor) {
    return x
  }
}
export function aboveOmit(x: number): number | undefined {
  return above(x)
}

// An initializer that may itself be `undefined`: the body reads `T | undefined`.
function pick(n: number): number | undefined {
  return n > 0 ? n : undefined
}
export function maybeDefault(n: number, x: number | undefined = pick(n)): number {
  return x ?? -1
}
export function maybeDefaultOmit(n: number): number {
  return maybeDefault(n)
}
// The initializer IS `undefined` (TSIR `undef`, not an `option`): the body reads `T | undefined` as well.
export function revUndef(x: number | undefined = undefined): number {
  return x ?? 7
}
export function revUndefOmit(): number {
  return revUndef()
}

// A `this` parameter is no argument: the defaulted parameter's position in the signature skips it.
export function thisDefault(this: void, x: number, k: number = 3): number {
  return x * k
}
export function thisDefaultOmit(x: number): number {
  return thisDefault(x)
}
export function fnExprDefault(x: number): number {
  const f = function (this: void, k: number = 4): number {
    return x + k
  }
  return f() * 10 + f(1)
}

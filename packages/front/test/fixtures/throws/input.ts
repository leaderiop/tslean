export const singleThrow = (b: boolean): number => {
  if (b) {
    throw "boom"
  }
  return 1
}

export const knownCatch = (b: boolean): number => {
  try {
    if (b) {
      throw "boom"
    }
  } catch {
    return -1
  }
  return 1
}

export const swallower = (s: string): string => {
  try {
    console.log(s)
  } catch {
    return "unavailable"
  }
  return s
}

export const externalCaller = (s: string): void => {
  console.log(s)
}

export const mixedThrower = (b: boolean): number => {
  if (b) {
    throw "boom"
  }
  throw 42
}

export const reduceCaller = (xs: number[]): number => xs.reduce((a, b) => a + b, 0)

export const chainThrower = (b: boolean): number => singleThrow(b)

// T-P0-30: no initial value throws a TypeError on an empty array; it stays the
// opaque external, whose thrown type is the unknown one.
export const reduceNoInitCaller = (xs: number[]): number => xs.reduce((a, b) => a + b)

// T-P0-33: the thrown-type walk visits EVERY expression position. `boomCode`
// throws a record; each `at*` function calls it from one position only.
type Boom = { readonly code: number }
export const boomCode = (x: number): boolean => {
  if (x < 0) {
    throw { code: 1 } as Boom
  }
  return true
}
const boomList = (x: number): number[] => {
  if (x < 0) {
    throw { code: 2 } as Boom
  }
  return [x]
}
type Box = { readonly n: number }
export const atIfCond = (x: number): number => {
  if (boomCode(x)) return 1
  return 0
}
export const atWhileCond = (x: number): number => {
  let i = 0
  while (boomCode(i) && i < x) i = i + 1
  return i
}
export const atForCond = (x: number): number => {
  let s = 0
  for (let i = 0; boomCode(i) && i < x; i = i + 1) s = s + 1
  return s
}
export const atForUpdate = (x: number): number => {
  let s = 0
  for (let i = 0; i < x; i = boomCode(i) ? i + 1 : i + 2) s = s + 1
  return s
}
export const atAssignValue = (x: number): number => {
  let r = 0
  r = boomCode(x) ? 1 : 2
  return r
}
export const atSwitchScrutinee = (x: number): number => {
  switch (boomList(x)[0]) {
    case 1:
      return 10
    default:
      return 0
  }
}
export const atForOfIterable = (x: number): number => {
  let s = 0
  for (const y of boomList(x)) s = s + y
  return s
}
export const atObjectField = (x: number): Box => ({ n: boomCode(x) ? 1 : 2 })
export const atArrayItem = (x: number): number[] => [boomCode(x) ? 1 : 2, 3]
export const atLogicOperand = (x: number): boolean => x > 0 && boomCode(x)
export const atCondOperand = (x: number): number => (x > 0 ? (boomCode(x) ? 1 : 2) : 3)
export const atStrConcat = (x: number): string => `a${boomCode(x)}b`
export const atSpreadUpdate = (b: Box, x: number): Box => ({ ...b, n: boomCode(x) ? 1 : 2 })
export const atReceiver = (x: number): number[] => boomList(x).slice(1)
export const atTypeTest = (x: number): boolean => typeof boomCode(x) === "boolean"
export const atNonNull = (x: number): boolean => (boomCode(x) as boolean)
export const atLambdaExpr = (x: number): number[] => [1, 2].map((y) => (boomCode(y + x) ? y : 0))
export const atIndexExpr = (xs: number[], x: number): number => xs[boomCode(x) ? x : x + 1] as number

// The catch policy sees the same positions: a `try` whose function calls an
// opaque external from a NON-`let` position is refused like the `let` form.
const ext = (n: number): boolean => n.toLocaleString("en") > "5"
export const catchAtIfCond = (x: number): number => {
  try {
    if (ext(x)) return 1
    return 2
  } catch {
    return 0
  }
}
export const catchAtAssign = (x: number): number => {
  let r = 0
  try {
    r = ext(x) ? 1 : 2
  } catch {
    r = 0
  }
  return r
}
export const catchNested = (x: number): number => {
  if (x > 0) {
    try {
      return ext(x) ? 1 : 2
    } catch {
      return 0
    }
  }
  return 3
}
// TSL-E240 through a non-`let` position: a record thrown here and a string
// thrown by the callee reached from an `if` condition.
export const mixedAtCond = (x: number): number => {
  if (singleThrow(x > 0)) return 1
  if (boomCode(x)) return 2
  return 3
}

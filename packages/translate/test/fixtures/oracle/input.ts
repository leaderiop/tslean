export interface Denied {
  readonly _tag: "Denied"
  readonly reason: string
}

export const checkedDiv = (a: number, b: number): number => {
  if (b === 0) {
    throw { _tag: "Denied", reason: "division by zero" } as Denied
  }
  return a / b
}

export const sumTo = (n: number): number => (n <= 0 ? 0 : n + sumTo(n - 1))

export const spin = (n: number): number => spin(n)

export const half = (n: number): number => n / 2

export const isNaNSelf = (n: number): boolean => n !== n

export const forever = (n: number): number => {
  let i = n
  while (i === i) {
    i = i
  }
  return i
}

export const sumBelow = (n: number): number => {
  let s = 0
  let i = 0
  while (i < n) {
    s = s + i
    i = i + 1
  }
  return s
}

export const breakContinue = (n: number): number => {
  let s = 0
  for (let i = 0; i < n; i = i + 1) {
    if (i === 2) continue
    if (i === 5) break
    s = s + i
  }
  return s
}

export const firstAbove = (x: number, limit: number): number => {
  while (true) {
    if (x > limit) return x
    x = x * 2
  }
}

// T-P0-52: `++`/`--`, compound assignment, `continue outer`, switch cases
// ending in jumps (the seeded differential in `oracle.test.ts`).

export const sumUpTo = (n: number): number => {
  let s = 0
  for (let i = 0; i < n; i++) {
    s += i
  }
  return s
}

export const stepDown = (n: number): number => {
  let k = 0
  for (let i = n; i > 0; i -= 2) {
    k++
    --k
    ++k
  }
  return k
}

export const compound = (x: number): number => {
  let y = x
  y *= 3
  y -= 1
  y %= 7
  y /= 2
  return y
}

export const bump = (x: number): number => {
  let y = x
  y++
  y--
  y++
  return y
}

export const skipRows = (n: number): number => {
  let s = 0
  outer: for (let i = 0; i < n; i++) {
    for (let j = 0; j < n; j++) {
      if (j > i) continue outer
      s += j
    }
    s += 100
  }
  return s
}

export const caseJumps = (n: number): number => {
  let s = 0
  outer: for (let i = 0; i < n; i++) {
    for (let j = 0; j < 3; j++) {
      switch (j) {
        case 0:
          s += 1
          continue
        case 1:
          if (i === 3) break outer
          s += 10
          continue outer
        default:
          s += 1000
          break
      }
    }
  }
  return s
}

// An unmodelled library call (no form: `Number.isSafeInteger`) is an opaque external (T-P2-26 moved this witness here:
// the corpus's `Number.is*` calls are interpreted now, so no corpus function reaches an external).
export const safeOrZero = (n: number): number => (Number.isSafeInteger(n) ? n : 0)

// A plain default-exported function (T-P4-18): the module exports it as `default` only, so Node calls it through
// `default` (`TsirFunction.defaultExport`, tsir/0.12), never through `quadruple`.
export default function quadruple(n: number): number {
  return n * 4
}

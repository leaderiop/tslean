// Statement-lowering corpus (T-P0-07). Every supported statement form lives
// in a function whose BODY the statement lowering consumes directly; the
// refused forms live here too (unit tests do not run the type-validity gate,
// so TS-illegal forms like `with` coexist with the legal ones).

export interface Label {
  readonly _tag: string
}

export interface Point {
  readonly name: string
  readonly x: number
}

// --- supported forms ---

export const constThenAssign = (): number => {
  const base = 2
  let n = base
  n = n + 1
  return n
}

export const letNoInit = (): number => {
  let u: number | undefined
  u = 3
  if (u === undefined) {
    return 0
  }
  return u
}

export const multiDecl = (): number => {
  const a = 1
  let b = 2
  b = a + b
  return b
}

export const assignField = (p: Point): Point => {
  const copy = { ...p, name: p.name }
  copy.name = "moved"
  return copy
}

export const assignIndex = (xs: number[]): number => {
  xs[0] = 1
  return xs[0]
}

export const ifElse = (n: number): string => {
  if (n > 0) {
    return "pos"
  } else {
    return "neg"
  }
}

export const elseIfChain = (n: number): string => {
  if (n > 0) {
    return "pos"
  } else if (n === 0) {
    return "zero"
  } else {
    return "neg"
  }
}

export const nonBlockBranch = (n: number): number => {
  if (n > 0) return n
  return 0 - n
}

export const switchTag = (l: Label): string => {
  switch (l._tag) {
    case "A": {
      return "alpha"
    }
    case "B": {
      return "beta"
    }
    default: {
      return "other"
    }
  }
}

export const switchGrouping = (l: Label): string => {
  switch (l._tag) {
    case "A":
    case "B": {
      return "ab"
    }
    default: {
      return "other"
    }
  }
}

export const forOfSum = (xs: number[]): number => {
  let sum = 0
  for (const x of xs) {
    sum = sum + x
  }
  return sum
}

export const whileCount = (n: number): number => {
  let i = 0
  while (i < n) {
    i = i + 1
  }
  return i
}

export const doWhileCount = (n: number): number => {
  let i = 0
  do {
    i = i + 1
  } while (i < n)
  return i
}

export const forLoop = (n: number): number => {
  let acc = 0
  for (let i = 0; i < n; i = i + 1) {
    acc = acc + i
  }
  return acc
}

export const forNoCond = (): number => {
  let guard = 0
  for (;;) {
    guard = guard + 1
    if (guard > 3) {
      break
    }
  }
  return guard
}

export const breakInner = (xs: number[]): number => {
  let first = 0
  for (const x of xs) {
    if (x > 2) {
      first = x
      break
    }
  }
  return first
}

export const continueEven = (xs: number[]): number => {
  let odds = 0
  for (const x of xs) {
    if (x % 2 === 0) {
      continue
    }
    odds = odds + 1
  }
  return odds
}

export const nestedLoopsBreak = (n: number, m: number): number => {
  let hits = 0
  for (let i = 0; i < n; i = i + 1) {
    for (let j = 0; j < m; j = j + 1) {
      if (j > i) {
        break
      }
      hits = hits + 1
    }
  }
  return hits
}

export const labeledBreak = (n: number, m: number): number => {
  let total = 0
  outer: for (let i = 0; i < n; i = i + 1) {
    for (let j = 0; j < m; j = j + 1) {
      if (i * j > 3) {
        break outer
      }
      total = total + 1
    }
  }
  return total
}

export const tryCatchFinally = (n: number): string => {
  let out = "none"
  try {
    if (n > 0) {
      throw "boom"
    }
    out = "no-throw"
  } catch (message) {
    out = typeof message === "string" ? `caught ${message}` : "caught"
  } finally {
    out = `${out}!`
  }
  return out
}

export const tryFinally = (n: number): number => {
  let v = 0
  try {
    v = n + 1
  } finally {
    v = v * 2
  }
  return v
}

export const expressionStatement = (xs: number[]): number => {
  let seen = 0
  for (const x of xs) {
    seen = x
  }
  return seen
}

export const emptyStatementBody = (): void => {
  ;
}

// --- refused forms (each pins a statement E-code) ---

export const hasVar = (): number => {
  var legacy = 1
  return legacy
}

export const hasFunctionDecl = (): number => {
  function inner(): number {
    return 1
  }
  return inner()
}

export const hasForIn = (o: Record<string, number>): number => {
  let total = 0
  for (const key in o) {
    total = total + 1
  }
  return total
}

export const hasWith = (o: Point): string => {
  with (o) {
    return name
  }
}

export const hasFallThrough = (l: Label): string => {
  switch (l._tag) {
    case "A": {
      return "alpha"
    }
    case "B":
      l._tag = "seen"
    case "C": {
      return "cee"
    }
    default: {
      return "other"
    }
  }
}

export const hasLabeledBlock = (b: boolean): number => {
  spot: {
    if (b) {
      break spot
    }
    return 1
  }
  return 2
}

export const hasContinueOuter = (n: number, m: number): number => {
  let count = 0
  outer: for (let i = 0; i < n; i = i + 1) {
    for (let j = 0; j < m; j = j + 1) {
      if (j === 1) {
        continue outer
      }
      count = count + 1
    }
  }
  return count
}

export const hasYield = function* (): Generator<number> {
  yield 1
}

// --- T-P0-52 ------------------------------------------------------------------

export const forPlusEqUpdate = (n: number): number => {
  for (let i = 0; i < 3; i += 1) {
    if (i === 1) return n
  }
  return 1
}

export const forIncUpdate = (n: number): number => {
  for (let i = 0; i < 3; i++) {
    if (i === 1) return n
  }
  return 1
}

export const updateForms = (n: number): number => {
  let k = n
  k++
  k--
  ++k
  --k
  k *= 2
  k /= 4
  k %= 3
  for (let i = 0, j = 5; i < j; ++i, j -= 1) k -= 1
  return k
}

export const bigintInc = (n: bigint): bigint => {
  let k = n
  k++
  return k
}

export const valueUpdate = (xs: readonly number[]): number => {
  let i = 0
  const x = xs[i++] ?? 0
  return x + i
}

export const power = (a: number): number => a ** 2

export const powerChain = (a: number, b: number, c: number): number => a ** b ** c

export const powerBigint = (a: bigint): bigint => a ** 2n

export const continueOuterWhile = (n: number): number => {
  let i = 0
  let s = 0
  outer: while (i < n) {
    i++
    for (let j = 0; j < 2; j++) s += j
    if (i === 2) continue outer
    s += 10
  }
  return s
}

export const caseTerminators = (n: number): number => {
  let s = 0
  outer: for (let i = 0; i < n; i++) {
    switch (i) {
      case 0:
        continue
      case 1:
        continue outer
      case 2:
        break outer
      case 3:
        if (s > 0) return s
        else return -1
      default:
        s += i
    }
  }
  return s
}

export const switchBreakNoLoop = (k: number): number => {
  let r = 0
  switch (k) {
    case 1:
      r = 1
      break
    default:
      r = 2
  }
  return r
}

// --- T-P0-61: updates at a value position --------------------------------------

export const valuePost = (n: number): number => {
  let k = n
  const a = k++
  return a + k
}

export const valuePre = (n: number): number => {
  let k = n
  return ++k
}

export const valueCompound = (o: { n: number }): number => {
  const a = (o.n *= 2)
  return a
}

export const chainAssign = (n: number): number => {
  let a = 0
  let b = 0
  a = b = n
  return a + b
}

export const fieldChain = (o: { p: number; q: number }, n: number): number => {
  o.p = o.q = n
  return o.p
}

export const exprBodyAssign = (n: number): number => (n *= 2)

export const logicalStmts = (n: number | undefined, p: boolean, q: boolean): boolean => {
  let v = n
  v ??= 3
  let a = p
  a ||= q
  let b = p
  b &&= q
  const c = (a ||= b)
  return c && v > 0
}

/** A logical assignment to an optional property reads the property's READ
 * type (`number | undefined`), not the write type the checker gives the
 * target under `exactOptionalPropertyTypes` (T-P0-61 review F1). */
interface OptField { n?: number; m: number }
export const optionalLogical = (x: number): number => {
  let o: OptField = { m: 1 }
  o.n ??= x
  o["n"] ||= x
  o.m ||= x
  const w = (o.n ??= 9)
  return w + o.m
}

/** Through a non-literal element key (`const k = "n"`): the property is
 * resolved on the receiver, not from the key's symbol (T-P0-61 review F2). */
export const optionalLogicalKey = (x: number): number => {
  const k = "n"
  const j = "m"
  let o: OptField = { m: 1 }
  o[k] ??= x
  o[j] ||= x
  const w = (o[k] ||= 9)
  return w + o.m
}

/** A property declared with a computed name (`[SURROGATE]`, a lone surrogate
 * the checker reports lossily) is found by its exact name (review F2). */
const SURROGATE = "\uD800"
interface SurrogateField { [SURROGATE]?: number }
export const optionalLogicalComputedKey = (x: number): number => {
  let o: SurrogateField = {}
  o[SURROGATE] ??= x
  return o[SURROGATE] ?? 0
}

/** An element's read type is not its write type (`noUncheckedIndexedAccess`):
 * a logical assignment to an element is refused, as a statement and at a value
 * position (T-P0-61 review F2 audit). */
export const elementLogical = (x: number): number => {
  let xs: number[] = [x]
  xs[0] ??= 7
  return xs.length
}

export const elementLogicalValue = (x: number): number => {
  let xs: number[] = [x]
  const w = (xs[0] ||= 7)
  return w
}

export const operandUpdate = (n: number): number => {
  let k = n
  const y = k + k++
  return y
}

export const whileUpdate = (n: number): number => {
  let k = n
  while ((k -= 1) > 0) {
    k = k - 0
  }
  return k
}

export const compoundRhsUpdate = (n: number): number => {
  let y = n
  let k = n
  y += k++
  return y + k
}

export const powerAssign = (n: number): number => {
  let k = n
  k **= 2
  return k
}

export const bigintValue = (n: bigint): bigint => {
  let k = n
  const y = (k += 1n)
  return y
}

export const indexTargetUpdate = (xs: number[], n: number): number => {
  let i = 0
  xs[i] = i++
  return n + i
}

interface Cell {
  n: Cell | number
}

export const rootOverwrite = (a: Cell, b: Cell): Cell => {
  let x = a
  x.n = (x = b)
  return x
}

export const returnUpdateOperand = (n: number): number => {
  let k = n
  return (k++) * 2
}

export const forFirstDeclarator = (n: number): number => {
  let k = n
  let s = 0
  for (let i = k++, j = 0; i < n + 2; i++) s += i + j
  return s + k
}

export const forExprInit = (n: number): number => {
  let a = 0
  let b = 0
  for (a = b = n; a < n + 2; a++) b += a
  return a + b
}

export const forLaterDeclarator = (n: number): number => {
  let k = n
  let s = 0
  for (let j = 0, i = k++; i < n + 2; i++) s += i + j
  return s + k
}

export const forAssignInit = (n: number): number => {
  let i = 0
  for (i = 1; i < n; i++) i += 0
  return i
}

export const chain3 = (n: number): number => {
  let a = 0
  let b = 0
  let c = 0
  a = b = c = n
  return a + b + c
}

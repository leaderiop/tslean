// T-P2-36: the constructs T-P2-32 refused only for lack of an emission. The expected values are what Node prints.

// 1. Type tests decided by the static type (`Array.isArray`; `isUndef`/`isNull` are rewritten from the comparisons
//    below by the test, the front-end lowers `x === undefined` to an equality).
export function isArrNums(xs: number[]): boolean {
  return Array.isArray(xs)
}

export function isArrTuple(t: [number, string]): boolean {
  return Array.isArray(t)
}

export function isArrStr(s: string): boolean {
  return Array.isArray(s)
}

export function isArrOpt(xs: number[] | undefined): boolean {
  return Array.isArray(xs)
}

export function missing(x: number | undefined): boolean {
  return x === undefined
}

export function nulled(x: string | null): boolean {
  return x === null
}

// 2. `for…of` over a string (code points) and over a Map (entries in insertion order).
export function countCodePoints(s: string): number {
  let n = 0
  for (const c of s) {
    if (c.length === 2) n = n + 10
    else n = n + 1
  }
  return n
}

export function joinCodePoints(s: string): string {
  let out = ""
  for (const c of s) out = out + "[" + c + "]"
  return out
}

export function sumMap(m: Map<string, number>): number {
  let total = 0
  for (const e of m) total = total + e[1] + e[0].length
  return total
}

export function valuesInOrder(m: Map<number, string>): string {
  let out = ""
  for (const e of m) {
    if (e[0] < 0) break
    out = out + e[1]
  }
  return out
}

// 3. `let x: T;` written on every path before any read.
export function pick(c: boolean): number {
  let n: number
  if (c) n = 1
  else n = 2
  return n
}

export function sign(k: number): string {
  let s: string
  if (k > 0) s = "pos"
  else if (k < 0) s = "neg"
  else return "zero"
  return s
}

export function lateWrite(xs: number[]): number {
  let r: number
  let seen = false
  if (xs.length > 0) seen = true
  r = seen ? 1 : 0
  for (const x of xs) r = r + x
  return r
}

// the bigint and the literal-type placeholders (T-P2-36 review F3): each must be well-typed Lean
export function pickBig(c: boolean, a: bigint, b: bigint): bigint {
  let n: bigint
  if (c) n = a
  else n = b
  return n
}

export function litWrite(c: boolean): string {
  let r: "a"
  if (c) r = "a"
  else return "b"
  return r
}

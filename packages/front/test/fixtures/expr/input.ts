import { Schema } from "effect"

export const numLit = 42
export const strLit = "hello"
export const boolLit = true
export const nullLit = null
export const bigintLit = 1n
export const nanConst = NaN
export const piConst = Math.PI
export const maxSafeConst = Number.MAX_SAFE_INTEGER
export const undefConst = undefined

export const numAdd = (x: number, y: number): number => x + y
export const strConcat = (s: string) => s + "!"
export const badPlus = (b: boolean, c: boolean) => b + c
export const subMul = (x: number, y: number) => x - y * 2
export const divMod = (x: number, y: number) => (x / y) % 3
export const cmp = (x: number, y: number) => x <= y
export const numEq = (x: number, y: number) => x === y
export const numNe = (x: number, y: number) => x !== y
export const strEq = (a: string, b: string) => a === b
export const condExpr = (n: number) => (n > 0 ? "pos" : "neg")
export const notIt = (b: boolean) => !b
export const negIt = (n: number) => -n
export const nullishExpr = (o?: number) => o ?? 0
export const logicAnd = (b: boolean) => b && true

export const typeofTest = (x: unknown) => typeof x === "string"
export const typeofNegTest = (x: unknown) => typeof x !== "number"
export const tagTest = (x: { _tag: string }) => x._tag === "A"
export const isArrayTest = (x: unknown) => Array.isArray(x)

export const arrLit = (x: number, y: number) => [x, y]
export const spreadArr = (xs: number[], y: number) => [...xs, y]
export const objLit = (x: number) => ({ v: x, w: "k" })
export const spreadObj = (o: { a: number }) => ({ ...o, b: 2 })
export const elemAccess = (xs: string[], i: number) => xs[i]
export const fieldAccess = (o: { a: { b: number } }) => o.a.b
export const optChain = (o: { b: number } | undefined) => o?.b
export const outerLambda = (x: number) => (y: number) => x + y
export const asCast = (x: unknown) => x as number
export const nonNullCast = (x?: number) => x!
export const satisfied = (o: { a: number }) => o satisfies { a: number }
export const tplUse = (s: string, n: number) => `s=${s} n=${n}`
export const parenExpr = (x: number) => (x + 1) * 2

export const looseCmp = (a: unknown, b: unknown) => a == b
export const inOp = (o: Record<string, number>) => "a" in o
export const voidOp = (x: number) => void x
export const commaOp = (x: number) => (x, 2)
export const newError = new Error("boom")
export const regexLit = /ab+c/
export const evalCall = eval("1 + 1")
export const tag = (parts: TemplateStringsArray) => parts[0]
export const tagged = (x: string) => tag`v${x}`

export enum Color2 {
  Red = "red",
}
export const usesEnum = (c: Color2) => c === Color2.Red

export const classExpr = class {}
export const assignExpr = (x: number) => (x = 3)
export const methodOwner = { m() { return this } }
export function argsFn(): unknown {
  return arguments
}
export const objIs = Object.is(1, 1)
export const simpleMap = new Map<string, number>()

// T-P0-24: object-literal shorthand, conditional record literals, empty arrays.
export interface Pair {
  readonly a: number
  readonly b: number
}
export interface Bag {
  readonly xs: ReadonlyArray<number>
}
export interface OptFields {
  readonly fields?: ReadonlyArray<string>
}
export const shortA = (a: number, b: number): Pair => ({ a, b })
export const shortMixed = (a: number): Pair => ({ a, b: 1 })
export const shortSpread = (s: Pair, a: number) => ({ ...s, a })
export const twoSpreads = (s: Pair, t: Pair) => ({ ...s, ...t })
export const withMethod = (a: number) => ({ a, get b() { return a } })
export const emptyOrRecord = (f: ReadonlyArray<string> | undefined): OptFields =>
  f === undefined ? {} : { fields: f }
export const emptyBag = (): Bag => ({ xs: [] })
export const propBeforeSpread = (s: Pair, a: number): Pair => ({ a, ...s })
// T-P0-25: several sources, kept in JavaScript order (spreadMerge).
export interface OptDepth {
  readonly depth?: number
}
export interface UndefKey {
  readonly a?: number | undefined
}
export const optMerge = (o: OptFields, p: OptDepth) => ({ ...o, ...p })
export const propsAroundSpread = (s: Pair, o: OptFields) => ({ b: 1, ...s, ...o, a: 2 })
export const condSpread = (s: Pair, c: boolean, o: OptFields) => ({ ...s, ...(c ? {} : o) })
export const literalSpread = (s: Pair) => ({ ...s, ...{ a: 1 } })
export const effectfulBefore = (o: OptFields, x: number) => ({ n: Number.isFinite(x), ...o })
export const undefSpread = (s: Pair, u: UndefKey) => ({ ...s, ...u })
export const maybeSpread = (s: Pair, t: Pair | undefined) => ({ ...s, ...t })
// Reviewer (T-P0-24): a local whose declared type has no TSIR shape must be refused, never lowered with a diagnostic-shaped type.
export const mixedLocal = (): number => {
  const out: Array<string | number[]> = []
  return out.length
}

// T-P0-23: member calls keep their receiver.
export const findFirst = (xs: ReadonlyArray<number>, f: (n: number) => boolean) => xs.find(f)
export const everyWithIndex = (xs: ReadonlyArray<string>, ys: ReadonlyArray<string>) => xs.every((x, i) => x === ys[i])
// T-P2-30: a callback reading the array argument stays the opaque external.
export const everyWithArray = (xs: ReadonlyArray<string>) => xs.every((x, i, arr) => x === arr[i])
// T-CHK-04: a rest parameter reads the arguments the facade form does not pass.
export const everyWithRest = (xs: ReadonlyArray<string>) => xs.every((...seen: string[]) => seen.length > 0)
export const staticIsSafeInteger = (x: number | undefined) => Number.isSafeInteger(x)
export const chainedFind = (xs: ReadonlyArray<number>, f: (n: number) => boolean) => xs.slice(1).find(f)

// T-P2-18: static members of the global Math object are library calls with no receiver.
export const mathMax = (a: number, b: number) => Math.max(a, b)
export const mathMin3 = (a: number, b: number, c: number) => Math.min(a, b, c)
export const mathMaxNone = () => Math.max()
export const mathFloor = (a: number) => Math.floor(a)
export const mathCeil = (a: number) => Math.ceil(a)
export const mathTrunc = (a: number) => Math.trunc(a)
export const mathRound = (a: number) => Math.round(a)
export const mathSign = (a: number) => Math.sign(a)
export const mathPow = (a: number, b: number) => Math.pow(a, b)
export const mathPowSpread = (xs: ReadonlyArray<number>) => Math.pow(...(xs as unknown as [number, number]))
export const mathMaxSpread = (xs: ReadonlyArray<number>) => Math.max(...xs)

// T-CHK-04: an optional key typed by an enum holds no `undefined`; a computed key is a program constant only when it is a `const`.
// T-CHK-26: a string enum, since a numeric one is refused (TSL-E114) and now refuses the record that holds it.
export enum Level {
  Low = "low",
  High = "high",
}
export interface EnumKeyed {
  readonly a?: Level
}
export const enumOptMerge = (o: EnumKeyed, p: OptDepth) => ({ ...o, ...p })
export const CONST_KEY = "k"
export let letKey = "m"
export const constKeyed = (): { readonly [k: string]: number } => ({ [CONST_KEY]: 1 })
export const letKeyed = (): { readonly [k: string]: number } => ({ [letKey]: 1 })
export type MaybeNum = number | undefined
export interface AliasKeyed {
  readonly a?: MaybeNum
}
export const aliasOptMerge = (o: AliasKeyed, p: OptDepth) => ({ ...o, ...p })
// --- T-BLT-03: calls resolved through the catalogue (forms selected once, constructors and constants are rows) ---
export const newMapFromMap = (m: ReadonlyMap<string, number>) => new Map<string, number>(m)
export const newSetFromString = () => new Set<string>("ab")
export const newSetFromArray = (xs: ReadonlyArray<number>) => new Set<number>(xs)
export const newDate = () => new Date(0)
export const shadowedMap = (Map: new () => object) => new Map()
export const shadowedArray = (Array: { isArray(x: unknown): boolean }, x: unknown) => Array.isArray(x)
export const numberIsInteger = (x: number) => Number.isInteger(x)
export const threeParamMap = (xs: ReadonlyArray<number>) => xs.map((x, i, all) => x + i + all.length)
export const objectIs = (a: number, b: number) => Object.is(a, b)
export const sortOneParam = (xs: number[]) => xs.sort((a) => a)

// T-CHK-42: a function-typed record field as a callee is refused TSL-E214 (the lower-panic sweep reaches its reads here).
export type FieldRunner = { readonly k: number; readonly run: (n: number) => number }
export const fieldCallee = (h: FieldRunner, n: number): number => h.run(n)

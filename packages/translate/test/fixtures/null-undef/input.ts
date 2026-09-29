// T-P0-37 fixture. `null` and `undefined` are distinct JS values (ECMA-262
// §7.2.14: `null === undefined` is false). Functions before the marker are the
// sound single-absent forms and must extract; the `both*` family types a value
// as `T | null | undefined` and must be refused.

// ---- controls: exactly one absent value -------------------------------------
export const nullIsNull = (a: number | null): boolean => a === null
export const nullNotNull = (a: number | null): boolean => a !== null
export const nullVsUndef = (a: number | null): boolean => a === undefined
export const nullNotUndef = (a: number | null): boolean => a !== undefined
export const undefVsNull = (a: number | undefined): boolean => a === null
export const undefNotNull = (a: number | undefined): boolean => a !== null
export const undefIsUndef = (a: number | undefined): boolean => a === undefined
export const strNullIsNull = (a: string | null): boolean => a === null
export const boolUndefVsNull = (a: boolean | undefined): boolean => a === null
export const nullNarrow = (a: number | null, d: number): number => (a === null ? d : a)
export const nullCoalesce = (a: number | null, d: number): number => a ?? d
export const undefCoalesce = (a: number | undefined, d: number): number => a ?? d
export const nullEqNull = (a: number | null, b: number | null): boolean => a === b
export const nullEqUndef = (a: number | null, b: number | undefined): boolean => a === b
export const strNullEqUndef = (a: string | null, b: string | undefined): boolean => a === b
export const litNull = (a: number | null): boolean => a === 3
export const mkNull = (flag: boolean): number | null => (flag ? 1 : null)
export const mkUndef = (flag: boolean): number | undefined => (flag ? 1 : undefined)
export const nullArg = (): boolean => nullIsNull(null)

export const typeofUndef = (a: number | undefined): boolean => typeof a === "undefined"
export const typeofNullUndef = (a: number | null): boolean => typeof a === "undefined"
export const typeofNullObj = (a: number | null): boolean => typeof a === "object"
export const typeofUndefObj = (a: number | undefined): boolean => typeof a === "object"
export const typeofNullNum = (a: number | null): boolean => typeof a === "number"
export const typeofNumUndef = (a: number): boolean => typeof a === "undefined"
export const switchNull = (a: number | null): number => {
  switch (a) {
    case 1:
      return 10
    default:
      return 0
  }
}
export const undefTernary = (a: string | undefined): string => (a !== undefined ? a : "none")
export const nullTernary = (a: string | null): string => (a !== null ? a : "none")
export const nullPlain = (a: number): boolean => a === null
export const undefPlain = (a: number): boolean => a === undefined
export const voidUndef = (): void | undefined => undefined

export interface Rec {
  readonly a: number | null
  readonly b?: number
  readonly c?: string | undefined
}
export const recNull = (r: Rec): boolean => r.a === null
export const recOpt = (r: Rec): boolean => r.b === undefined
export const recOptNull = (r: Rec): boolean => r.b === null
export const nullChain = (r: Rec | null): number | undefined => r?.b
export const optParam = (a?: number): boolean => a === undefined

// ---- refused: both absent values in one type -----------------------------------
export const bothUndef = (a: number | null | undefined): boolean => a === undefined
export const bothNull = (a: number | null | undefined): boolean => a === null
export const bothEq = (a: number | null | undefined, b: number | null | undefined): boolean => a === b
export const strBothEq = (a: string | null | undefined, b: string | null | undefined): boolean => a === b
export const boolBothEq = (a: boolean | null | undefined, b: boolean | null | undefined): boolean => a === b
export const bothRet = (flag: boolean): number | null | undefined => (flag ? 1 : undefined)
export const bothOptParam = (a?: number | null): boolean => a === undefined
export const bothLocal = (flag: boolean): boolean => {
  const l: number | null | undefined = flag ? 1 : null
  return l === undefined
}
export const bothCoalesce = (a: number | null | undefined, d: number): number => a ?? d
export const bothTypeof = (a: number | null | undefined): boolean => typeof a === "undefined"
export interface BothRec {
  readonly x: number | null | undefined
}
export const bothField = (r: BothRec): boolean => r.x === undefined
export interface BothOpt {
  readonly x?: number | null
}
export const bothOptField = (r: BothOpt): boolean => r.x === undefined
export const bothArray = (xs: (number | null | undefined)[]): number => xs.length
export const bothInfer = (flag: boolean) => {
  const v = flag ? 1 : (undefined as number | null | undefined)
  return v
}
export type MaybeNum = number | null | undefined
export const aliasBoth = (a: MaybeNum): boolean => a === undefined
export const mapGetNull = (m: Map<string, number | null>): boolean => m.get("k") === undefined
export const idxNull = (xs: (number | null)[]): boolean => xs[0] === undefined
export const chainBoth = (r: Rec | null): boolean => r?.a === undefined
export const nested = (r: { readonly v: number | null } | undefined): boolean => r?.v === null

// ---- refused: a default value is not modelled ------------------------------
// The Lean parameter takes the caller's argument as is; JavaScript selects the
// default for an omitted or `undefined` argument, and for `T | null` the model
// would read that `undefined` as the `null` the option carries.
export const defaultParam = (a: number = 4): number => a
export const nullDefault = (a: number | null = 5): boolean => a === null
export const bothDefault = (a: number | null | undefined = 3): boolean => a === undefined
export const callNullDefault = (): boolean => nullDefault(undefined)
export const lambdaDefault = (xs: number[]): number[] => xs.map((x, i = 1) => x + i)

// ---- refused: a type parameter instantiated with an absent-able type ----------
// `T | undefined` with `T = number | null` nests `null` under `undefined`: the
// Lean `Option (Option _)` passes the argument `null` as the OUTER `none`, so
// `nestU<number | null>(null) === undefined` would answer true (JS: false).
// Same-kind nests (`T = number | undefined` under `| undefined`) are one
// absent value and stay exact.
export const nestU = <T,>(x: T | undefined): boolean => x === undefined
export const callNestU = (): boolean => nestU<number | null>(null)
export const callNestUNull = (): boolean => nestU<null>(null)
export const nestN = <T,>(x: T | null): boolean => x === null
export const callNestN = (): boolean => nestN<number | undefined>(undefined)
export const voidNull = (x: void | null): boolean => x === undefined
export const voidNullRet = (): void | null => null
export const nestOk = <T,>(x: T | undefined): boolean => x === undefined
export const callNestOk = (): boolean => nestOk<number>(undefined)
export const callNestOkUndef = (): boolean => nestOk<number | undefined>(undefined)

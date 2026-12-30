import type { TsirConst, TsirExpr, TsirFunction, TsirParam, TsirStmt, TsirType } from "@ts-lean/tsir"
import { int, sameValueZero, strictEq } from "./numbers.ts"
import type { Num } from "./numbers.ts"

/** The values of a run, the scopes that hold them, and how a block ends. */

export interface Arr { readonly k: "arr"; readonly a: readonly Value[] }
export interface Rec { readonly k: "rec"; readonly f: ReadonlyMap<string, Value> }
export interface SetV { readonly k: "set"; readonly a: readonly Value[]; readonly seeded?: Seeding }
export interface MapV { readonly k: "map"; readonly e: readonly (readonly [Value, Value])[]; readonly seeded?: Seeding }
/** What building a map or a set from a list takes: the keys that are texts, one for each element of the list, and the steps of the
 * comparisons of each with those before it (`shared`: along the units they share). */
export interface Seeding { readonly texts: readonly string[]; readonly compares: number; readonly shared: number }
interface Big { readonly k: "big"; readonly v: bigint }

export interface Fn {
  readonly k: "fn"
  readonly params: readonly TsirParam[]
  readonly body: readonly TsirStmt[] | TsirExpr
  readonly scope: Scope
  readonly result: TsirType | undefined
  /** Why no call of the function has a value Lean can compute (`calls.ts#uncomputable`). */
  readonly blocker?: string
}

export type Value = Num | string | boolean | undefined | null | Big | Arr | Rec | SetV | MapV | Fn

/** How deep the kernel nests on a value (`DEPTH` in `costs.ts`). */
export interface Held {
  /** The operations put off on it. */
  readonly deferred: number
  /** The run of the constant the value is, or 0: it is still to be evaluated, where something needs it. */
  readonly unread: number
}

export const NOTHING: Held = { deferred: 0, unread: 0 }

export interface Cell {
  v: Value
  /** The declared type, for the narrowing of an optional local read at its value type. */
  readonly t: TsirType | undefined
  /** How deep the kernel nests on the value. */
  held: Held
}

export class Scope {
  readonly up: Scope | null
  readonly cells = new Map<string, Cell>()
  /** The declaration whose text runs in the scope: its flow sites say where a read lands ({@link landingOf}). */
  readonly home: TsirFunction | TsirConst
  constructor(up: Scope | null, home: TsirFunction | TsirConst) {
    this.up = up
    this.home = home
  }
  /** A scope inside this one, of the same declaration. */
  inner(): Scope {
    return new Scope(this, this.home)
  }
  find(id: string): Cell | undefined {
    for (let s: Scope | null = this; s !== null; s = s.up) {
      const cell = s.cells.get(id)
      if (cell !== undefined) return cell
    }
    return undefined
  }
}

/** Where a block of the emission runs: how deep the kernel nests there. */
export interface Frame {
  readonly depth: number
}

export type Completion =
  | { readonly k: "normal" }
  | { readonly k: "return"; readonly v: Value }
  | { readonly k: "break"; readonly label: string | null }
  | { readonly k: "continue"; readonly label: string | null }

export const NORMAL: Completion = { k: "normal" }

/** A JavaScript `throw` inside the run (caught by a `try` of the run, or a load failure). */
export class Thrown extends Error {
  readonly value: Value
  constructor(value: Value) {
    super("throw")
    this.value = value
  }
}

export const isNum = (v: Value): v is Num => typeof v === "object" && v !== null && (v.k === "int" || v.k === "frac" || v.k === "nan" || v.k === "pinf" || v.k === "ninf")
export const isNil = (v: Value): v is undefined | null => v === undefined || v === null
export const isArr = (v: Value): v is Arr => typeof v === "object" && v !== null && v.k === "arr"
export const isRec = (v: Value): v is Rec => typeof v === "object" && v !== null && v.k === "rec"
export const isSet = (v: Value): v is SetV => typeof v === "object" && v !== null && v.k === "set"
export const isMap = (v: Value): v is MapV => typeof v === "object" && v !== null && v.k === "map"
export const isFn = (v: Value): v is Fn => typeof v === "object" && v !== null && v.k === "fn"
export const arr = (a: readonly Value[]): Arr => ({ k: "arr", a })
export const UNSEEDED: Seeding = { texts: [], compares: 0, shared: 0 }

/** How many code units `a`, from the position `from`, and `b` share from their start: what a comparison of the two goes through
 * before it answers. */
export function sharedPrefix(a: string, b: string, from = 0): number {
  let i = 0
  while (from + i < a.length && i < b.length && a[from + i] === b[i]) i++
  return i
}

/** The texts a value holds, at any depth. */
export function textsOf(v: Value): readonly string[] {
  if (typeof v === "string") return [v]
  if (isArr(v) || isSet(v)) return v.a.flatMap(textsOf)
  if (isRec(v)) return [...v.f.values()].flatMap(textsOf)
  if (isMap(v)) return v.e.flat().flatMap(textsOf)
  return []
}

/** ECMA-262 ToBoolean (`expr.ts#truthiness`): a non-integral number is truthy, `0` and `NaN` are falsy. */
export function truthy(v: Value): boolean {
  if (typeof v === "boolean") return v
  if (typeof v === "string") return v.length > 0
  if (v === undefined || v === null) return false
  if (isNum(v)) return !(v.k === "nan" || (v.k === "int" && v.v === 0n))
  if (v.k === "big") return v.v !== 0n
  return true
}

const isMinusZero = (v: Value): boolean => isNum(v) && v.k === "int" && v.minus === true

/** Lean's structural `==` below the top level (derived `BEq`/`DecidableEq`): a `frac` equals one of the same value, a `nan` a `nan`. */
function structuralEq(a: Value, b: Value): boolean {
  if (isNum(a) && isNum(b)) return a.k === b.k && ((a.k !== "int" && a.k !== "frac") || a.v === (b as { readonly v: bigint | number }).v) && isMinusZero(a) === isMinusZero(b)
  if (typeof a !== "object" || a === null || typeof b !== "object" || b === null) return a === b
  if (a.k === "big" && b.k === "big") return a.v === b.v
  if (isArr(a) && isArr(b)) return a.a.length === b.a.length && a.a.every((x, i) => structuralEq(x, b.a[i]))
  if (isSet(a) && isSet(b)) return a.a.length === b.a.length && a.a.every((x, i) => structuralEq(x, b.a[i]))
  if (isRec(a) && isRec(b)) {
    const keys = new Set([...a.f.keys(), ...b.f.keys()])
    return [...keys].every((k) => structuralEq(a.f.get(k), b.f.get(k)))
  }
  if (isMap(a) && isMap(b)) return a.e.length === b.e.length && a.e.every(([k, v], i) => structuralEq(k, b.e[i]![0]) && structuralEq(v, b.e[i]![1]))
  return false
}

/** `a === b` as the `eq` node emits it: numbers go through `JsNum.strictEq` (a `frac` on both sides fails), anything else
 * is Lean's `==`. */
export function strictEquals(a: Value, b: Value): boolean {
  if (isNum(a) && isNum(b)) return strictEq(a, b)
  if (isNum(a) || isNum(b)) return false
  return structuralEq(a, b)
}

/** `JsKey.canonical`: the key that a map or a set keeps for `key`. */
export const canonicalKey = (key: Value): Value => (isMinusZero(key) ? int(0n) : key)

/** `JsKey.sameValueZeroM`: numbers by SameValueZero (two `frac` fail), strings and booleans exactly. */
export function keyEq(a: Value, b: Value): boolean {
  if (isNum(a) && isNum(b)) return sameValueZero(a, b)
  if (typeof a === "string" || typeof b === "string" || typeof a === "boolean" || typeof b === "boolean") return a === b
  return false
}

/** A value as the tests write it: numbers as JavaScript writes them, strings quoted, arrays and sets in
 * brackets, records in braces. */
export function show(v: Value): string {
  if (typeof v === "string") return JSON.stringify(v)
  if (v === undefined) return "undefined"
  if (v === null) return "null"
  if (typeof v === "boolean") return String(v)
  if (isMinusZero(v)) return "-0"
  switch (v.k) {
    case "int": return v.v.toString()
    case "frac": return String(v.v)
    case "nan": return "NaN"
    case "pinf": return "Infinity"
    case "ninf": return "-Infinity"
    case "big": return `${v.v}n`
    case "arr": return `[${v.a.map(show).join(", ")}]`
    case "set": return `Set[${v.a.map(show).join(", ")}]`
    case "map": return `Map[${v.e.map(([k, x]) => `${show(k)} => ${show(x)}`).join(", ")}]`
    case "rec": return `{${[...v.f].map(([k, x]) => `${k}: ${show(x)}`).join(", ")}}`
    case "fn": return "<function>"
  }
}

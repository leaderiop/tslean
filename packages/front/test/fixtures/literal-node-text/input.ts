// T-P2-50: an object-literal key is the key JavaScript uses. A computed key
// `[e]` is the VALUE of `e` (never its text), a quoted key is its exact value
// (never the API's text, which drops a leading U+FEFF), and an element access
// `o[e]` on a record reads the field `e` denotes. Every exported function
// either agrees with Node in the real Lean compiler or is refused, located.

const p = "q"
const q = "p"
export interface PQ { readonly p: number; readonly q: number }

// The review probe (claude-reviewer-48): the key texts `p`, `q` swap the fields.
export const swapP = (n: number): number => {
  const o: PQ = { [p]: n, [q]: n + 1 }
  return o.p
}
export const swapQ = (n: number): number => {
  const o: PQ = { [p]: n, [q]: n + 1 }
  return o.q
}

// A computed key whose text is no field (was `Fields missing: a`).
const KEY = "a"
export const keyA = (n: number): number => {
  const o = { [KEY]: n }
  return o.a
}

export const litKey = (n: number): number => {
  const o: PQ = { ["q"]: n, ["p"]: n + 1 }
  return o.p
}

export const tplKey = (n: number): number => {
  const o: PQ = { [`q`]: n, [`${q}` as const]: n + 1 }
  return o.p
}

export enum K { A = "q", B = "p" }
export const enumKey = (n: number): number => {
  const o: PQ = { [K.A]: n, [K.B]: n + 1 }
  return o.p
}

const r = "q" as const
export const asConstKey = (n: number): number => {
  const o: PQ = { [r]: n, [("p" as const)]: n + 1 }
  return o.p
}

const KEYS = { first: "q", second: "p" } as const
export const memberKey = (n: number): number => {
  const o: PQ = { [KEYS.first]: n, [KEYS.second]: n + 1 }
  return o.p
}

export const satisfiesKey = (n: number): number => {
  const o: PQ = { [p satisfies string]: n, [q]: n + 1 }
  return o.q
}

export interface Num { readonly 1: number; readonly 2: number }
export const numKey = (n: number): number => {
  const o: Num = { 1.0: n, [2]: n + 1 }
  return o[1] * 10 + o[2]
}

export interface Neg { readonly "-1": number; readonly "1e+21": number }
export const negKey = (n: number): number => {
  const o: Neg = { [-1]: n, [1e21]: n + 1 }
  return o["-1"] * 10 + o["1e+21"]
}

const b = "\uFEFFq"
export interface BomQ { readonly "\uFEFFq": number; readonly q: number }
export const bomComputed = (n: number): number => {
  const o: BomQ = { [b]: n, q: n + 1 }
  return o["\uFEFFq"] * 10 + o.q
}

export const shorthandKey = (n: number): number => {
  const q = n
  const p = n + 1
  const o: PQ = { q, p }
  return o.q
}

export const spreadKey = (n: number): number => {
  const base: PQ = { p: 7, q: 8 }
  const o: PQ = { ...base, [p]: n }
  return o.q * 10 + o.p
}

export const escKey = (n: number): number => {
  const o: PQ = { p: n, q: n + 1 }
  return o.q
}

// A quoted key keeps a leading U+FEFF (the API's text drops it).
export const objBomA = (n: number): number => {
  const o: { readonly "\uFEFFa": number; readonly a: number } = { a: n + 2, "\uFEFFa": n + 1 }
  return o.a
}
export const objBomB = (n: number): number => {
  const o: { readonly "\uFEFFa": number; readonly a: number } = { a: n + 2, "\uFEFFa": n + 1 }
  return o["\uFEFFa"]
}

// An element access on a record reads the field its key denotes (it emitted
// an array index before, which did not elaborate).
export const elemLit = (n: number): number => {
  const o: PQ = { p: n, q: n + 1 }
  return o["q"]
}
export const elemComputed = (n: number): number => {
  const o: PQ = { p: n, q: n + 1 }
  return o[p]
}
export const elemOptional = (n: number): number => {
  const o: PQ | undefined = n > 0 ? { p: n, q: n + 1 } : undefined
  const v = o?.["q"]
  return v === undefined ? -1 : v
}

// An element of a record written through its key is that field.
export interface MPQ { p: number; q: number }
export const assignElem = (n: number): number => {
  const o: MPQ = { p: 0, q: 0 }
  o[p] = n
  o["p"] += n + 1
  return o.q * 10 + o.p
}

// T-P2-49's probes: a field whose name is no identifier is read by its key.
export type Knobs = { readonly "with space": number; readonly "a»b": number; readonly mut: number; readonly "\uD800": number }
export const knobs = (n: number): number => {
  const k: Knobs = { "with space": n, "a»b": n + 1, mut: n + 2, "\uD800": n + 3 }
  return k["with space"] * 1000 + k["a»b"] * 100 + k["mut"] * 10 + k["\uD800"]
}

// A numeric key is its value's Number::toString, as the checker names it.
export const bigNumKey = (n: number): number => {
  const o = { 123456789012345678901234567890: n }
  return o[123456789012345678901234567890] === n ? 1 : 0
}

// Refused, located: the key's value is not one literal, or evaluating it can
// run code; a binding pattern binds names, not one parameter.
export const unionKey = (k: "p" | "q", n: number): number => {
  const o = { p: 0, q: 0, [k]: n }
  return o.p
}
const pick = (): "q" => "q"
export const callKey = (n: number): number => {
  const o: PQ = { [pick()]: n, p: 0 }
  return o.q
}
// `elemUnion` is in `literal-node-text-any-code`: it hands on what it reads under a key nobody knows (T-P6-461).
export const castKey = (k: string, n: number): number => {
  const o: PQ = { [k as "q"]: n, p: 0 }
  return o.q
}
export const lamDestr = (n: number): number => {
  const f = ({ p: a }: PQ): number => a
  return f({ p: n, q: 0 })
}

// An enum member name is its key.
export enum E { ["X"] = "x", "\uFEFFY" = "y" }

// Review (T-P2-50): a key is the VALUE the key expression evaluates to, read
// from the constants it names — never the checker's literal type alone, which
// an assertion, an `any` or an ambient declaration upstream can make lie, and
// which would drop the key's dependency on a refused declaration.
export interface OPQ { readonly p?: number; readonly q?: number }
import { IMPORTED, OBJ } from "./keys.ts"
import * as KM from "./keys.ts"
export const importKey = (n: number): number => {
  const o: PQ = { [IMPORTED]: n, [OBJ.k]: n + 1 }
  return o.p * 10 + o.q
}
export const nsKey = (n: number): number => {
  const o: PQ = { [KM.OBJ.k]: n, [KM.IMPORTED]: n + 1 }
  return o.p * 10 + o.q
}
const k1 = p
const k2 = `${k1}`
export const chainKey = (n: number): number => {
  const local = q
  const o: PQ = { [k2]: n, [local]: n + 1 }
  return o.p * 10 + o.q
}
export interface N2 { readonly "16": number; readonly "1000": number; readonly "0": number; readonly "0.5": number; readonly "1e+21": number }
export const numForms = (n: number): number => {
  const o: N2 = { 0x10: n, 1_000: n + 1, [-0]: n + 2, [0.5]: n + 3, [`${1e21}`]: n + 4 }
  return o["16"] * 10000 + o[1000] * 1000 + o[0] * 100 + o[0.5] * 10 + o["1e+21"]
}
export interface Pr { readonly __proto__: number; readonly x: number }
export const protoComputed = (n: number): number => {
  const o: Pr = { ["__proto__"]: n, x: 1 }
  return o.__proto__ * 10 + o["__proto__"]
}
export const protoShorthand = (n: number): number => {
  const __proto__ = n
  const o: Pr = { __proto__, x: 1 }
  return o.__proto__
}
// Refused, located: the key's value is not fixed by the constants it reads.
const sp: string = "p"
const kc = sp as "q"
export const castUpKey = (n: number): number => {
  const o: OPQ = { [kc]: n }
  return o.q ?? -1
}
const ka: "q" = JSON.parse('"p"')
export const anyKey = (n: number): number => {
  const o: OPQ = { [ka]: n }
  return o.q ?? -1
}
declare const kd: "q"
// `ambientElem` is in `literal-node-text-any-code`: it hands on what it reads under a key nobody knows (T-P6-461).
const narrowed = (k: "q", n: number): OPQ => ({ [k]: n })
export const paramKey = (n: number): number => narrowed("q", n).q ?? -1
// `__proto__: v` sets the prototype; it defines no property.
export const protoKey = (n: number): number => {
  const o: Pr = { __proto__: n, x: 1 }
  return o.__proto__
}
export const protoQuoted = (n: number): number => {
  const o: Pr = { "__proto__": n, x: 1 }
  return o.__proto__
}

/** T-P6-462: object literals whose conditional spreads decide which member of a union they are. */
export interface C { readonly k: "c"; readonly x: number }
export interface D { readonly k: "d"; readonly x: number; readonly y: number }
export type U = C | D
export type Reply<T> = { readonly ok: true; readonly value: T } | { readonly ok: false; readonly error: string }
export interface Kid { readonly a: number }
export interface Toy { readonly b: number }

const val = (t: U): number => (t.k === "c" ? t.x : 100 * t.x + t.y)
const isC = (u: U): u is C => (u.k === "c" ? true : u.y < 5)
const make = (n: number): U => (n === 0 ? { k: "c", x: 0 } : n === 1 ? { k: "d", x: 1, y: 7 } : { k: "d", x: n, y: 3 })

/** One member on every way: the conditional gives the tag again. */
export const sameTag = (n: number): number => {
  const u: C = { k: "c", x: n }
  const t: U = { ...u, ...(n > 1 ? { x: 8 } : { k: "c" as const }) }
  return val(t)
}
export const twoMembers = (n: number): number => {
  const u: C = { k: "c", x: n }
  const t: U = { ...u, ...(n > 1 ? { x: 8 } : { k: "d" as const, y: 4 }) }
  return val(t)
}
/** Sources after the conditional are in both members. */
export const after = (n: number): number => {
  const u: C = { k: "c", x: n }
  const t = { ...u, ...(n > 1 ? { x: 8 } : { k: "d" as const, y: 4 }), x: n * 2 }
  return val(t)
}
export const twoConditionals = (n: number): number => {
  const u: C = { k: "c", x: n }
  const t: U = { ...u, ...(n > 1 ? { x: 8 } : { k: "d" as const, y: 4 }), ...(n > 0 ? { x: 50 } : {}) }
  return val(t)
}
export const inside = (n: number): number => {
  const u: C = { k: "c", x: n }
  const t: U = { ...u, ...(n > 1 ? { ...(n > 2 ? { k: "d" as const, y: 6 } : { x: 77 }) } : {}) }
  return val(t)
}
export const orNothing = (n: number): number => {
  const u: C = { k: "c", x: n }
  const t: U | undefined = n > 20 ? undefined : { ...u, ...(n > 1 ? { x: 8 } : { k: "d" as const, y: 4 }) }
  return t === undefined ? 0 : val(t)
}
/** Only the side that is taken reads the list. */
export const reads = (n: number): number => {
  const xs = [5, 6]
  const u: C = { k: "c", x: n }
  return val({ ...u, ...(n > 1 ? { x: xs[n] ?? -4 } : { k: "d" as const, y: xs[n] ?? 0 }) })
}
export const reply = (n: number): number => {
  const r: Reply<number> = { ...(n > 1 ? { ok: true as const, value: n } : { ok: false as const, error: "abc" }) }
  return r.ok ? r.value : r.error.length
}
/** Conditionals that do not decide the member stay in both literals. */
export const many = (n: number): number => {
  const u: C = { k: "c", x: n }
  return val({ ...u, ...(n > 2 ? { x: 1 } : {}), ...(n > 1 ? { x: 8 } : { k: "d" as const, y: 4 }), ...(n > 3 ? { x: 2 } : {}), ...(n < 1 ? { x: 3 } : {}) })
}
/** The first conditional stands in both arms of the second. */
export const twiceGiven = (n: number): number => {
  const u: C = { k: "c", x: n }
  return val({ ...u, ...(n > 0 ? { k: "c" as const } : { k: "d" as const, y: 1 }), ...(n > 1 ? { k: "d" as const, y: 2 } : { x: 5 }) })
}
/** The checker gives a literal with an empty list no type of the program: its place gives it the union. */
export interface Leaf { readonly t: "leaf"; readonly n: number; readonly kids: readonly number[] }
export interface Node { readonly t: "node"; readonly n: number; readonly kids: readonly number[]; readonly w: number }
export type Tree = Leaf | Node
const total = (xs: readonly number[]): number => xs.reduce((a, b) => a + b, 0)
const sum = (t: Tree): number => (t.t === "leaf" ? t.n + total(t.kids) : 100 * t.n + t.w + total(t.kids))
export const emptyList = (n: number): number => {
  const rest = { n }
  const t: Tree = { ...rest, kids: [], ...(n > 1 ? { t: "leaf" } : { t: "node", w: 4 }) }
  return sum(t)
}
export const emptyListAfter = (n: number): number => {
  const leaf: Leaf = { t: "leaf", n, kids: [n] }
  const t: Tree = { ...leaf, ...(n > 1 ? { t: "node", w: 6 } : { n: 9 }), kids: [] }
  return sum(t)
}
export const list = (n: number): number => {
  const leaf: Leaf = { t: "leaf", n, kids: [n] }
  const t: Tree = { ...leaf, ...(n > 1 ? { t: "node" as const, w: 6 } : { n: 9 }), kids: [n, ...leaf.kids, 3] }
  return sum(t)
}
export const inList = (n: number): number => {
  const rest = { n }
  const ts: readonly Tree[] = [{ ...rest, kids: [], ...(n > 1 ? { t: "leaf" } : { t: "node", w: 4 }) }]
  return ts.reduce((a, t) => a + sum(t), 0)
}
export const byText = (n: number): number => {
  const u: C = { k: "c", x: n }
  const text = n > 1 ? "b" : "a"
  return val({ ...u, ...(text < "b" ? { x: 8 } : { k: "d" as const, y: 4 }) })
}
/** Everything that only reads may stand in both arms. */
export interface Part { readonly k: "part"; readonly n: number; readonly text: string; readonly point: { readonly at: number }; readonly on: boolean; readonly odd: number }
export interface Full { readonly k: "full"; readonly n: number; readonly text: string; readonly point: { readonly at: number }; readonly on: boolean; readonly odd: number; readonly w: number }
export type Shape = Part | Full
const size = (s: Shape): number => (s.k === "full" ? 1000 * s.w + s.text.length + s.point.at + s.odd + (s.on ? 5 : 0) : s.text.length + s.point.at + s.odd + (s.on ? 5 : 0))
export const everyRead = (n: number): number => {
  const a = { n }
  const m = n > 2 ? undefined : n
  const s: Shape = { ...a, ...(n > 1 ? { k: "full" as const, w: 2 } : { k: "part" as const }), text: `${n}!`, point: { at: a.n }, on: !(n === 1) && typeof m === "number", odd: m === undefined ? 7 : m }
  return size(s)
}
/** No type is written: the literal has the union that the checker gives it. */
const inferred = (n: number) => ({ ...(n > 1 ? { k: "v" as const, v: n } : { k: "e" as const, e: "abc" }), z: 1 })
export const unwritten = (n: number): number => {
  const t = inferred(n)
  return t.k === "v" ? t.v + t.z : t.e.length
}
/** A union without a tag is one record. */
export const untagged = (n: number): number => {
  const t: Kid | Toy = { ...(n > 1 ? { a: 1 } : { b: 2 }) }
  return "a" in t ? t.a : t.b
}
/** The test runs before the sources that stand after it, and it may call when none stands before it. */
export const testCalls = (n: number): number => val({ ...(val(make(n)) > 200 ? { k: "c" as const, x: 8 } : { k: "d" as const, x: 3, y: 4 }) })

/** The predicate is false for 2 and 30: the record is no C there, and what is made of it is no value of the model. */
export const claimedSame = (n: number): number => {
  const u = make(n)
  if (!isC(u)) return -1
  const t: U = { ...u, ...(n > 1 ? { x: 8 } : { k: "c" as const }) }
  return val(t)
}
export const claimedOther = (n: number): number => {
  const u = make(n)
  if (!isC(u)) return -1
  const t: U = { ...u, ...(n > 1 ? { x: 8 } : { k: "d" as const, y: 4 }) }
  return val(t)
}
/** Each conditional leaves the member open on one side of both arms. */
type Doubling = { readonly k: "c"; readonly x: number } | { readonly k: "d"; readonly x: number; readonly y?: number }
export const doubled = (n: number): number => {
  const v: Doubling = { k: "c" as const, x: n, ...(n > 0 ? (n > 3 ? { k: "d" as const } : { x: 1 }) : (n < -2 ? { k: "c" as const } : { x: 20 })), ...(n > 1 ? (n > 4 ? { k: "d" as const } : { x: 2 }) : (n < -1 ? { k: "c" as const } : { x: 21 })), ...(n > 2 ? (n > 5 ? { k: "d" as const } : { x: 3 }) : (n < 0 ? { k: "c" as const } : { x: 22 })), ...(n > 3 ? (n > 6 ? { k: "d" as const } : { x: 4 }) : (n < 1 ? { k: "c" as const } : { x: 23 })) }
  return v.k === "c" ? v.x : v.x + 100
}
/** A source that calls runs once, in its place: such a literal is one merge at the union (T-P6-346). */
const twice = (n: number): number => n * 2
export const callAfter = (n: number): number => {
  const u: C = { k: "c", x: n }
  return val({ ...u, ...(n > 1 ? { x: 8 } : { k: "d" as const, y: 4 }), x: twice(n) })
}
export const callBefore = (n: number): number => val({ k: "c", x: twice(n), ...(n > 1 ? { x: 8 } : { k: "d" as const, y: 4 }) })
export const testAfterRead = (n: number): number => {
  const u: C = { k: "c", x: n }
  return val({ ...u, ...(twice(n) > 1 ? { x: 8 } : { k: "d" as const, y: 4 }) })
}
/** The call is inside a conditional, a list or a record. */
export const testOfAnother = (n: number): number => {
  const u: C = { k: "c", x: n }
  return val({ ...u, ...(n > 1 ? { x: 8 } : { k: "d" as const, y: 4 }), ...(twice(n) > 1 ? { x: 1 } : {}) })
}
export const armOfAnother = (n: number): number => {
  const u: C = { k: "c", x: n }
  return val({ ...u, ...(n > 1 ? { x: 8 } : { k: "d" as const, y: 4 }), ...(n > 0 ? { x: twice(n) } : {}) })
}
type Held = { readonly k: "c"; readonly xs: readonly number[]; readonly o: { readonly x: number } } | { readonly k: "d"; readonly xs: readonly number[]; readonly o: { readonly x: number }; readonly y: number }
const held = (h: Held): number => (h.k === "c" ? total(h.xs) + 10 * h.o.x : total(h.xs) + 10 * h.o.x + 1000 * h.y)
export const inItem = (n: number): number => held({ ...(n > 1 ? { k: "c" as const } : { k: "d" as const, y: 4 }), xs: [twice(n)], o: { x: 1 } })
export const inField = (n: number): number => held({ ...(n > 1 ? { k: "c" as const } : { k: "d" as const, y: 4 }), xs: [1], o: { x: twice(n) } })

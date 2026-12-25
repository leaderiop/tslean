// T-P6-224: reads by a key of a union of the literal's own keys, of fields declared `unknown`, all of them or one.
export type K = "a" | "b"
interface H { readonly a: unknown; readonly b: unknown }
/** One field is no `unknown` value, and it may be absent. */
interface M { readonly a: unknown; readonly b: string | undefined }

export const show = (v: unknown): string => (v === null ? "null" : Array.isArray(v) ? `list ${v.length}` : typeof v === "string" ? v : typeof v)

// --- every field is `unknown` -------------------------------------------------------------------------------------------
export function whole(k: K, v: unknown): unknown { const t: H = { a: v, b: 2 }; return t[k] }
export function passed(k: K, v: unknown): string { const t: H = { a: 2, b: v }; return show(t[k]) }
export function bound(k: K, v: unknown): string { const t: H = { a: v, b: 2 }; const x = t[k]; return show(x) }
export function kind(k: K, v: unknown): string { const t: H = { a: v, b: 2 }; return typeof t[k] }
export function text(k: K, v: unknown): string { const t: H = { a: v, b: "b" }; return typeof t[k] === "string" ? t[k] : "no" }
export function double(k: K, v: unknown): number { const t: H = { a: v, b: 2 }; return typeof t[k] === "number" ? t[k] * 2 : -1 }
export function flag(k: K, v: unknown): boolean { const t: H = { a: v, b: true }; return typeof t[k] === "boolean" ? t[k] : false }
export function notUndefined(k: K, v: unknown): unknown { const t: H = { a: v, b: 2 }; return t[k] !== undefined ? t[k] : "absent" }
export function notNull(k: K, v: unknown): unknown { const t: H = { a: v, b: 2 }; return t[k] !== null ? t[k] : "is null" }
export function neither(k: K, v: unknown): unknown { const t: H = { a: v, b: 2 }; return t[k] !== null && t[k] !== undefined ? t[k] : "nil" }
export function isUndefined(k: K, v: unknown): unknown { const t: H = { a: v, b: 2 }; return t[k] === undefined ? t[k] : "present" }
export function isNull(k: K, v: unknown): unknown { const t: H = { a: v, b: 2 }; return t[k] === null ? t[k] : "not null" }
export function size(k: K, v: unknown): number { const t: H = { a: v, b: 2 }; return Array.isArray(t[k]) ? t[k].length : -1 }
export function mapped(k: K, v: unknown): string[] { const t: H = { a: v, b: 2 }; return Array.isArray(t[k]) ? t[k].map((x) => typeof x) : [] }
export function looped(k: K, v: unknown): number {
  const t: H = { a: v, b: 2 }
  let n = 0
  if (Array.isArray(t[k])) for (const x of t[k]) if (typeof x === "string") n = n + 1
  return n
}
export function values(k: K, v: unknown): string[] { const t: H = { a: v, b: 2 }; return typeof t[k] === "object" && t[k] !== null ? Object.values(t[k]).map((x) => typeof x) : [] }
export function afterReturn(k: K, v: unknown): string { const t: H = { a: v, b: 2 }; if (typeof t[k] !== "string") return "no"; return t[k] }
export function inferred(k: K, v: unknown): string { const t = { a: v, b: 2 }; return show(t[k]) }
export function byNumber(k: 0 | 1, v: unknown): unknown { const t: { readonly 0: unknown; readonly 1: unknown } = { 0: v, 1: 2 }; return t[k] !== undefined ? t[k] : "absent" }
export function oneKey(k: "a", v: unknown): unknown { const t: H = { a: v, b: 2 }; return t[k] }

// --- one field is not -----------------------------------------------------------------------------------------------------
export function mixedWhole(k: K, v: unknown, s: string | undefined): unknown { const t: M = { a: v, b: s }; return t[k] }
export function mixedKind(k: K, v: unknown, s: string | undefined): string { const t: M = { a: v, b: s }; return typeof t[k] }
export function mixedText(k: K, v: unknown, s: string | undefined): string { const t: M = { a: v, b: s }; return typeof t[k] === "string" ? t[k] : "no" }
export function mixedNumber(k: K, v: unknown, s: string | undefined): number { const t: M = { a: v, b: s }; return typeof t[k] === "number" ? t[k] : -1 }
export function mixedNotUndefined(k: K, v: unknown, s: string | undefined): unknown { const t: M = { a: v, b: s }; return t[k] !== undefined ? t[k] : "absent" }
export function mixedIsUndefined(k: K, v: unknown, s: string | undefined): unknown { const t: M = { a: v, b: s }; return t[k] === undefined ? t[k] : "present" }
export function mixedIsNull(k: K, v: unknown, s: string | undefined): unknown { const t: M = { a: v, b: s }; return t[k] === null ? t[k] : "not null" }
export function mixedSize(k: K, v: unknown, xs: readonly unknown[]): number { const t: { readonly a: unknown; readonly b: readonly unknown[] } = { a: v, b: xs }; return Array.isArray(t[k]) ? t[k].length : -1 }
export function mixedMapped(k: K, v: unknown, xs: readonly unknown[]): string[] { const t: { readonly a: unknown; readonly b: readonly unknown[] } = { a: v, b: xs }; return Array.isArray(t[k]) ? t[k].map((x) => typeof x) : [] }
/** The `unknown` field is not the first one the key names. */
export function mixedSecond(k: K, v: unknown, xs: readonly unknown[]): string[] { const t: { readonly a: readonly unknown[]; readonly b: unknown } = { a: xs, b: v }; return Array.isArray(t[k]) ? t[k].map((x) => typeof x) : [] }
export function mixedOptionalSize(k: K, v: unknown, xs: readonly unknown[] | undefined): number { const t: { readonly a: unknown; readonly b: readonly unknown[] | undefined } = { a: v, b: xs }; return Array.isArray(t[k]) ? t[k].length : -1 }

// --- the fields hold `unknown` values, or none ----------------------------------------------------------------------------
export function lists(k: K, xs: readonly unknown[]): number { const t: { readonly a: readonly unknown[]; readonly b: readonly unknown[] } = { a: xs, b: [] }; return t[k].length }
export function pickKind(k: K, s: string | undefined): string { const t: { readonly a: string | undefined; readonly b: number } = { a: s, b: 1 }; return typeof t[k] === "string" ? t[k] : "no" }
export function pickPresent(k: K, s: string | undefined): string { const t: { readonly a: string | undefined; readonly b: string } = { a: s, b: "b" }; return t[k] !== undefined ? t[k] : "no" }
export function pickMember(k: K, s: string | number): number { const t: { readonly a: string | number; readonly b: boolean } = { a: s, b: true }; return typeof t[k] === "number" ? t[k] : -1 }
export function pickChain(k: K, s: string | undefined): string | undefined { const t = { a: s, b: "b" } as { readonly a: string | undefined; readonly b: string } | undefined; return t?.[k] }

// --- a test leaves several kinds: an arm reads those its field holds ------------------------------------------------------
type Text = string | undefined
type Nilable = string | null | undefined
type Kinds = string | number | boolean
/** The arms hold a kind each, and one of them a nil that the test takes. */
export function leftEach(k: K, s: Text): string | number { const t: { readonly a: Text; readonly b: number } = { a: s, b: 1 }; return t[k] !== undefined ? t[k] : "none" }
export function leftTruthy(k: K, s: Text): string | number { const t: { readonly a: Text; readonly b: number } = { a: s, b: 1 }; return t[k] ? t[k] : "none" }
export function leftTwo(k: K, s: string | number | undefined): string | number { const t: { readonly a: string | number | undefined; readonly b: number } = { a: s, b: 1 }; return t[k] !== undefined ? t[k] : "none" }
export function leftOfThree(k: K, s: Kinds): string | number { const t: { readonly a: Kinds; readonly b: string } = { a: s, b: "b" }; return typeof t[k] !== "boolean" ? t[k] : "none" }
export function leftNull(k: K, s: Nilable, u: Text): string | null { const t: { readonly a: Nilable; readonly b: Text } = { a: s, b: u }; return t[k] !== undefined ? t[k] : "none" }
export function leftNulls(k: K, s: Nilable): string | null { const t: { readonly a: Nilable; readonly b: Nilable } = { a: s, b: s }; return t[k] !== undefined ? t[k] : "none" }
export function leftUndefined(k: K, s: Nilable): string | undefined { const t: { readonly a: Nilable; readonly b: Nilable } = { a: s, b: "b" }; return t[k] !== null ? t[k] : "none" }
/** The read holds a kind more than the field: a type that no arm and no read of the program has. */
export function leftBeside(k: K, s: Kinds, d: bigint): string | number | bigint { const t: { readonly a: Kinds; readonly b: bigint } = { a: s, b: d }; return typeof t[k] !== "boolean" ? t[k] : "none" }
export function leftBesideNil(k: K, s: Kinds | undefined, d: bigint | undefined): string | number | bigint | undefined { const t: { readonly a: Kinds | undefined; readonly b: bigint | undefined } = { a: s, b: d }; return typeof t[k] !== "boolean" ? t[k] : "none" }
export function leftBesideBothNils(k: K, s: string | number | null | undefined, d: bigint | boolean): string | number | bigint | boolean | null { const t: { readonly a: string | number | null | undefined; readonly b: bigint | boolean } = { a: s, b: d }; return t[k] !== undefined ? t[k] : "none" }
export function leftLiterals(k: K, s: "x" | "y" | number | boolean, d: bigint): string | number | bigint { const t: { readonly a: "x" | "y" | number | boolean; readonly b: bigint } = { a: s, b: d }; return typeof t[k] !== "boolean" ? t[k] : "none" }
export function leftOfThreeKeys(k: "a" | "b" | "c", s: Kinds | undefined, u: Text, d: bigint): string | number | bigint { const t: { readonly a: Kinds | undefined; readonly b: Text; readonly c: bigint } = { a: s, b: u, c: d }; return t[k] !== undefined && typeof t[k] !== "boolean" ? t[k] : "none" }
export function leftChain(k: K, s: Text): string | number { const t = { a: s, b: 1 } as { readonly a: Text; readonly b: number } | undefined; return t?.[k] !== undefined ? t[k] : "none" }
/** Both nils of a field, with no value beside them: two reads. */
export const isNumberOrNil = (v: string | number | null | undefined): v is number | null | undefined => v === null || v === undefined || typeof v === "number"
export function leftNilsOnly(k: K, s: Nilable): number | null | undefined { const t: { readonly a: Nilable; readonly b: number } = { a: s, b: 1 }; return isNumberOrNil(t[k]) ? t[k] : 0 }

// --- the values are objects ----------------------------------------------------------------------------------------------
interface Point { readonly x: number }
type Circle = { readonly kind: "circle"; readonly r: number }
type Shape = Circle | { readonly kind: "square"; readonly w: number }
type Make = () => string
const area = (s: Shape): number => (s.kind === "circle" ? s.r : s.w * 100)
const called = (f: Make): string => f()
const pointOr = (p: Point | string): string => (typeof p === "string" ? p : `point ${p.x}`)
const present = (_: undefined): number => -2
export function objectUnion(k: K, n: number | undefined): number { const s: Shape | undefined = n === undefined ? undefined : { kind: "square", w: n }; const t: { readonly a: Shape | undefined; readonly b: Shape } = { a: s, b: { kind: "circle", r: 1 } }; return t[k] !== undefined ? area(t[k]) : -1 }
/** A record that is a variant of the union the read holds is a value of it. */
export function objectVariant(k: K, n: number | undefined): number { const s: Circle | undefined = n === undefined ? undefined : { kind: "circle", r: n }; const d: Shape = { kind: "square", w: 2 }; const t: { readonly a: Circle | undefined; readonly b: Shape } = { a: s, b: d }; return t[k] !== undefined ? area(t[k]) : -1 }
export function objectMap(k: K, m: ReadonlyMap<string, number> | undefined): number { const t: { readonly a: ReadonlyMap<string, number> | undefined; readonly b: ReadonlyMap<string, number> } = { a: m, b: new Map<string, number>() }; return t[k] !== undefined ? t[k].size : -1 }
export function objectNoMap(k: K, m: ReadonlyMap<string, number> | undefined): number { const t: { readonly a: ReadonlyMap<string, number> | undefined; readonly b: ReadonlyMap<string, number> | undefined } = { a: m, b: undefined }; return t[k] === undefined ? present(t[k]) : -1 }
export function objectTuple(k: K, n: number | undefined): number { const p: readonly [number, string] | undefined = n === undefined ? undefined : [n, "p"]; const t: { readonly a: readonly [number, string] | undefined; readonly b: readonly [number, string] } = { a: p, b: [1, "q"] }; return t[k] !== undefined ? t[k][0] : -1 }
export function objectMake(k: K, s: Text): string { const f: Make | undefined = s === undefined ? undefined : () => s; const t: { readonly a: Make | undefined; readonly b: Make } = { a: f, b: () => "b" }; return t[k] !== undefined ? called(t[k]) : "none" }
export function objectBesideText(k: K, n: number | undefined, s: Text): string { const p: Point | string | undefined = n === undefined ? s : { x: n }; const t: { readonly a: Point | string | undefined; readonly b: string } = { a: p, b: "b" }; return t[k] !== undefined ? pointOr(t[k]) : "none" }
export function objectListBesideText(k: K, xs: string[] | undefined, s: Text): number { const p: string[] | string | undefined = xs === undefined ? s : xs; const t: { readonly a: string[] | string | undefined; readonly b: string } = { a: p, b: "b" }; if (t[k] === undefined) return -1; const x: string[] | string = t[k]; return x.length }
export function objectDateBeside(k: K, n: number | undefined, d: boolean): number { const p: Date | string | boolean = n === undefined ? d : new Date(n); const t: { readonly a: Date | string | boolean; readonly b: number } = { a: p, b: 5 }; if (typeof t[k] === "boolean") return -1; const x: Date | string | number = t[k]; return x instanceof Date ? x.getTime() : typeof x === "number" ? x : -2 }

/** A test of the tag leaves variants. */
type Shapes = Shape | { readonly kind: "line"; readonly l: number }
const shapes = (n: number): Shapes => (n === 0 ? { kind: "circle", r: 3 } : n === 1 ? { kind: "square", w: 4 } : { kind: "line", l: 5 })
export function tagOne(k: K, n: number): number { const s: Shapes = shapes(n); const t: { readonly a: Shapes; readonly b: Shapes } = { a: s, b: { kind: "circle", r: 9 } }; return t[k].kind === "circle" ? t[k].r : -1 }
export function tagTwo(k: K, n: number): number { const s: Shapes = shapes(n); const t: { readonly a: Shapes; readonly b: Shapes } = { a: s, b: { kind: "line", l: 9 } }; return t[k].kind !== "line" ? area(t[k]) : -1 }
/** The other field holds one variant, or none of those left. */
export function tagBeside(k: K, n: number): number { const s: Shapes = shapes(n); const c: Circle = { kind: "circle", r: 9 }; const t: { readonly a: Shapes; readonly b: Circle } = { a: s, b: c }; return t[k].kind === "circle" ? t[k].r : t[k].kind === "square" ? -t[k].w : -1 }
export function tagSwitch(k: K, n: number | undefined): number {
  const s: Shapes | undefined = n === undefined ? undefined : shapes(n)
  const t: { readonly a: Shapes | undefined; readonly b: Shapes } = { a: s, b: { kind: "square", w: 9 } }
  if (t[k] === undefined) return -1
  switch (t[k].kind) {
    case "circle": return t[k].r
    case "square": return t[k].w * 10
    case "line": return t[k].l * 100
  }
}

// --- a predicate that lies lets a key through that the literal does not have, or that its type does not name -------------
export const isKey = (s: string): s is K => s.length > 0
export function lie(s: string, v: unknown): unknown { const t: H = { a: v, b: 2 }; return isKey(s) ? t[s] : "no key" }
export function lieUndefined(s: string, v: unknown): unknown { const t: H = { a: v, b: 2 }; if (!isKey(s)) return 0; return t[s] === undefined ? t[s] : 1 }
export function lieMixed(s: string, v: unknown): unknown { const t: M = { a: v, b: "b" }; return isKey(s) ? t[s] : "no key" }
export function lieLeft(s: string, u: Text): string | number { const t: { readonly a: Text; readonly b: number } = { a: u, b: 1 }; if (!isKey(s)) return 0; return t[s] !== undefined ? t[s] : "none" }

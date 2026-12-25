// T-P6-224: the type each arm of a read by a union key reads its field at, not narrowed and after each test.
import type { Effect } from "effect"
export type K = "a" | "b"
interface H { readonly a: unknown; readonly b: unknown }
/** One field is no `unknown` value, and it may be absent. */
type Union = { readonly a: unknown; readonly b: string | undefined }

export function whole(k: K, v: unknown): unknown { const t: H = { a: v, b: 2 }; return t[k] }
export function text(k: K, v: unknown): string { const t: H = { a: v, b: 2 }; return typeof t[k] === "string" ? t[k] : "" }
export function notUndefined(k: K, v: unknown): unknown { const t: H = { a: v, b: 2 }; return t[k] !== undefined ? t[k] : 0 }
export function notNull(k: K, v: unknown): unknown { const t: H = { a: v, b: 2 }; return t[k] !== null ? t[k] : 0 }
export function absent(k: K, v: unknown): unknown { const t: H = { a: v, b: 2 }; return t[k] === undefined ? t[k] : 0 }
export function size(k: K, v: unknown): number { const t: H = { a: v, b: 2 }; return Array.isArray(t[k]) ? t[k].length : 0 }
export function mapped(k: K, v: unknown): string[] { const t: H = { a: v, b: 2 }; return Array.isArray(t[k]) ? t[k].map((x) => typeof x) : [] }

export function mixedText(k: K, v: unknown, s: string | undefined): string { const t: Union = { a: v, b: s }; return typeof t[k] === "string" ? t[k] : "" }
export function mixedNumber(k: K, v: unknown, s: string | undefined): number { const t: Union = { a: v, b: s }; return typeof t[k] === "number" ? t[k] : 0 }
export function mixedAbsent(k: K, v: unknown, s: string | undefined): unknown { const t: Union = { a: v, b: s }; return t[k] === undefined ? t[k] : 0 }
export function mixedMapped(k: K, v: unknown, xs: readonly unknown[]): string[] { const t: { readonly a: unknown; readonly b: readonly unknown[] } = { a: v, b: xs }; return Array.isArray(t[k]) ? t[k].map((x) => typeof x) : [] }
/** A function is no string and no `undefined`. */
export function undecided(k: K, v: unknown): string { const t: { readonly a: unknown; readonly b: () => string } = { a: v, b: () => "x" }; return typeof t[k] === "string" ? t[k] : "" }
export function undecidedMember(k: K, v: unknown, f: (() => string) | undefined): unknown { const t: { readonly a: unknown; readonly b: (() => string) | undefined } = { a: v, b: f }; return t[k] === undefined ? t[k] : 0 }

// No field is `unknown`: an arm is narrowed in the same way.
export function plainText(k: K, s: string | undefined): string { const t: { readonly a: string | undefined; readonly b: number } = { a: s, b: 1 }; return typeof t[k] === "string" ? t[k] : "" }
export function plainMember(k: K, s: string | number | undefined): number { const t: { readonly a: string | number | undefined; readonly b: boolean } = { a: s, b: true }; return typeof t[k] === "number" ? t[k] : 0 }
export function plainNil(k: K, s: string | null | undefined): null | string { const t: { readonly a: string | null | undefined; readonly b: number } = { a: s, b: 1 }; return t[k] === null ? t[k] : "" }
export function plainWhole(k: K, s: string | undefined): string | number | undefined { const t: { readonly a: string | undefined; readonly b: number } = { a: s, b: 1 }; return t[k] }
export function chainedNil(k: K, s: string | null): string | null | undefined { const t = { a: s, b: undefined } as { readonly a: string | null; readonly b: undefined } | undefined; return t?.[k] }
/** A field that holds `undefined` itself has one absent value under `?.`. */
export function chained(k: K, s: string | undefined): string | undefined { const t = { a: s, b: "b" } as { readonly a: string | undefined; readonly b: string } | undefined; return t?.[k] }

// A test leaves several kinds.
type Text = string | undefined
type Nilable = string | null | undefined
type Kinds = string | number | boolean
export function leftEach(k: K, s: Text): string | number { const t: { readonly a: Text; readonly b: number } = { a: s, b: 1 }; return t[k] !== undefined ? t[k] : "" }
export function leftTwo(k: K, s: string | number | undefined): string | number { const t: { readonly a: string | number | undefined; readonly b: number } = { a: s, b: 1 }; return t[k] !== undefined ? t[k] : "" }
export function leftOfThree(k: K, s: Kinds): string | number { const t: { readonly a: Kinds; readonly b: string } = { a: s, b: "b" }; return typeof t[k] !== "boolean" ? t[k] : "" }
export function leftNull(k: K, s: Nilable, u: Text): string | null { const t: { readonly a: Nilable; readonly b: Text } = { a: s, b: u }; return t[k] !== undefined ? t[k] : "" }
export function leftUndefined(k: K, s: Nilable): string | undefined { const t: { readonly a: Nilable; readonly b: Nilable } = { a: s, b: "b" }; return t[k] !== null ? t[k] : "" }
export function leftBeside(k: K, s: Kinds, d: bigint): string | number | bigint { const t: { readonly a: Kinds; readonly b: bigint } = { a: s, b: d }; return typeof t[k] !== "boolean" ? t[k] : "" }
export function leftBesideNil(k: K, s: Kinds | undefined, d: bigint): string | number | bigint | undefined { const t: { readonly a: Kinds | undefined; readonly b: bigint } = { a: s, b: d }; return typeof t[k] !== "boolean" ? t[k] : "" }
export function leftBesideNull(k: K, s: string | number | null | undefined, d: bigint): string | number | bigint | null { const t: { readonly a: string | number | null | undefined; readonly b: bigint } = { a: s, b: d }; return t[k] !== undefined ? t[k] : "" }
/** The type of `t.a` after the same test: the declaration `leftBeside` reads its arm at. */
export function leftByName(s: Kinds): string | number { const t: { readonly a: Kinds } = { a: s }; return typeof t.a !== "boolean" ? t.a : "" }
const isNumberOrNil = (v: string | number | null | undefined): v is number | null | undefined => v === null || v === undefined || typeof v === "number"
export function leftNilsOnly(k: K, s: Nilable): number | null | undefined { const t: { readonly a: Nilable; readonly b: number } = { a: s, b: 1 }; return isNumberOrNil(t[k]) ? t[k] : 0 }

// The values are objects.
type Circle = { readonly kind: "circle"; readonly r: number }
type Shape = Circle | { readonly kind: "square"; readonly w: number }
type Pair = readonly [number, string]
export function objectUnion(k: K, s: Shape | undefined, d: Shape): Shape { const t: { readonly a: Shape | undefined; readonly b: Shape } = { a: s, b: d }; return t[k] !== undefined ? t[k] : d }
export function objectVariant(k: K, s: Circle | undefined, d: Shape): Shape { const t: { readonly a: Circle | undefined; readonly b: Shape } = { a: s, b: d }; return t[k] !== undefined ? t[k] : d }
export function objectTuple(k: K, s: Pair | undefined, d: Pair): Pair { const t: { readonly a: Pair | undefined; readonly b: Pair } = { a: s, b: d }; return t[k] !== undefined ? t[k] : d }
export function objectSet(k: K, s: ReadonlySet<string> | undefined, d: ReadonlySet<string>): number { const t: { readonly a: ReadonlySet<string> | undefined; readonly b: ReadonlySet<string> } = { a: s, b: d }; return t[k] !== undefined ? t[k].size : 0 }
export function objectNone(k: K, s: Shape | undefined, d: Shape | undefined): unknown { const t: { readonly a: Shape | undefined; readonly b: Shape | undefined } = { a: s, b: d }; return t[k] === undefined ? t[k] : 0 }
/** A test of the tag leaves variants, one, two of them or none. */
type Shapes = Shape | { readonly kind: "line"; readonly l: number }
export function tagOne(k: K, s: Shapes | undefined, d: Shapes): number { const t: { readonly a: Shapes | undefined; readonly b: Shapes } = { a: s, b: d }; return t[k] !== undefined && t[k].kind === "circle" ? t[k].r : 0 }
export function tagTwo(k: K, s: Shapes, d: Circle): Shape { const t: { readonly a: Shapes; readonly b: Circle } = { a: s, b: d }; if (t[k].kind === "line") return d; return t[k] }
export function tagNone(k: K, s: Shapes, d: Circle): number { const t: { readonly a: Shapes; readonly b: Circle } = { a: s, b: d }; return t[k].kind === "square" ? t[k].w : 0 }
/** The two variants left are told by another tag field, `kind`: which of them the field holds is not decided, so it is read whole. */
type One = { readonly kind: "2"; readonly code: "1" }
type Two = { readonly kind: "1"; readonly code: "2" }
type Codes = One | Two | { readonly kind: "1"; readonly code: "3" }
export function tagOther(k: K, s: Codes, d: Codes): string { const t: { readonly a: Codes; readonly b: Codes } = { a: s, b: d }; if (t[k].code === "3") return ""; const x = t[k]; return x.code }
export function objectLibrary(k: K, s: Effect.Effect<number> | undefined, d: Effect.Effect<number>): Effect.Effect<number> { const t: { readonly a: Effect.Effect<number> | undefined; readonly b: Effect.Effect<number> } = { a: s, b: d }; return t[k] !== undefined ? t[k] : d }
export function objectExpression(k: K, s: RegExp | undefined, d: RegExp): RegExp { const t: { readonly a: RegExp | undefined; readonly b: RegExp } = { a: s, b: d }; return t[k] !== undefined ? t[k] : d }
/** A predicate that types the field's object as one of another form: a record as a tagged union, a list as a tuple. */
interface Named { readonly kind: string }
const isShape = (v: Named | undefined): v is Shape => v !== undefined && (v.kind === "circle" || v.kind === "square")
export function claimedUnion(k: K, s: Named | undefined, d: Named, z: Shape): Shape { const t: { readonly a: Named | undefined; readonly b: Named } = { a: s, b: d }; return isShape(t[k]) ? t[k] : z }
const isPair = (v: readonly string[] | undefined): v is readonly [string, string] => v !== undefined && v.length === 2
export function claimedTuple(k: K, s: readonly string[] | undefined, d: readonly string[]): readonly string[] { const t: { readonly a: readonly string[] | undefined; readonly b: readonly string[] } = { a: s, b: d }; return isPair(t[k]) ? t[k] : [] }
/** Both nils beside several kinds. */
export function leftBesideNils(k: K, s: Kinds | null | undefined, d: bigint): string | number | bigint | null | undefined { const t: { readonly a: Kinds | null | undefined; readonly b: bigint } = { a: s, b: d }; return typeof t[k] !== "boolean" ? t[k] : "" }

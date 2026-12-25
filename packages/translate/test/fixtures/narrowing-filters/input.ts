/** T-P6-134: `xs.filter(p)` and `xs.find(p)` whose callback narrows the element (an inferred type predicate, or a written
 * `u is T`). The test runs each function in Node and compares the emitted Lean with it. */

export interface Point { readonly x: number }
export type Shape =
  | { readonly k: "a"; readonly n: number }
  | { readonly k: "b"; readonly s: string }
  | { readonly k: "c"; readonly n: number }
/** Two of the three variants, declared: a tagged union of its own in the model. */
export type NotB = Extract<Shape, { k: "a" | "c" }>
export type Tri = { readonly k: "x"; readonly n: number } | { readonly k: "y"; readonly s: string } | { readonly k: "z"; readonly b: boolean }
export type Two = { readonly k: "x"; readonly n: number } | { readonly k: "y"; readonly s: string }
/** Every variant of `Two`, declared again. */
export type Again = Extract<Two, { k: "x" }> | Extract<Two, { k: "y" }>
export type Flag = { readonly ok: true; readonly v: number } | { readonly ok: false; readonly e: string }

// A union of primitives.
export function texts(us: readonly (string | number)[]): string[] { return us.filter((u) => typeof u === "string") }
export function numbers(us: readonly (string | number)[]): number[] { return us.filter((u) => typeof u !== "string") }
export function textsWritten(us: readonly (string | number)[]): string[] { return us.filter((u): u is string => typeof u === "string") }
export function longTexts(us: readonly (string | number)[]): string[] { return us.filter((u): u is string => typeof u === "string" && u.length > 1) }
export function subUnion(us: readonly (string | number | boolean)[]): (string | number)[] { return us.filter((u) => typeof u !== "boolean") }
export function literal(us: readonly (string | number)[]): "a"[] { return us.filter((u) => u === "a") }
export function textLengths(us: readonly (string | number)[]): number[] { return us.filter((u) => typeof u === "string").map((s) => s.length) }
export function countTexts(us: readonly (string | number)[]): number { return us.filter((u) => typeof u === "string").length }
export function textsAt(us: readonly (string | number)[]): string[] { return us.filter((u, i): u is string => typeof u === "string" && i > 0) }
export function twice(us: readonly (string | number | boolean)[]): string[] { return us.filter((u) => typeof u !== "boolean").filter((u) => typeof u === "string") }
export function textsOf(o: { readonly us: readonly (string | number)[] } | undefined): string[] | undefined { return o?.us.filter((u) => typeof u === "string") }
export function widened(us: readonly (string | number)[]): (string | number)[] { return us.filter((u) => typeof u === "string") }
export function bound(us: readonly (string | number)[]): string { const ts = us.filter((u) => typeof u === "string"); return ts.map((t) => t.length > 1 ? "l" : t)[0] ?? "none" }
type Item = string | number
type Items = readonly Item[]
type Texts = string[]
export function aliased(us: Items): Texts { return us.filter((u) => typeof u === "string") }
export function kept(us: readonly Texts[]): string[][] { return us.filter((u): u is string[] => u.length > 0) }
const isText = (u: string | number): u is string => typeof u === "string"
export function named(us: readonly (string | number)[]): string[] { return us.filter(isText) }

// Beside a `Date`, an array, a record.
export function dates(us: readonly (string | Date)[]): Date[] { return us.filter((u) => u instanceof Date) }
export function notDates(us: readonly (string | Date)[]): string[] { return us.filter((u): u is string => !(u instanceof Date)) }
export function lists(us: readonly (string | string[])[]): string[][] { return us.filter((u) => Array.isArray(u)) }
export function notLists(us: readonly (string | string[])[]): string[] { return us.filter((u): u is string => typeof u === "string") }
export function points(us: readonly (string | Point)[]): Point[] { return us.filter((u) => typeof u !== "string") }
export function pointsWritten(us: readonly (string | Point)[]): number[] { return us.filter((u): u is Point => typeof u === "object").map((p) => p.x) }

// A tagged union.
export function as(us: readonly Shape[]): number[] { return us.filter((u) => u.k === "a").map((u) => u.n) }
export function asWritten(us: readonly Shape[]): number[] { return us.filter((u): u is Extract<Shape, { k: "a" }> => u.k === "a").map((u) => u.n) }
export function bs(us: readonly Shape[]): Extract<Shape, { k: "b" }>[] { return us.filter((u) => u.k === "b") }
export function notB(us: readonly Shape[]): number { return us.filter((u) => u.k !== "b").length }
export interface OwnA { readonly k: "a"; readonly n: number }
export function ownRecord(us: readonly Shape[]): OwnA[] { return us.filter((u): u is OwnA => u.k === "a") }
export function again(us: readonly Two[]): Again[] { return us.filter((u): u is Again => u.k === "x") }
export function notY(us: readonly Tri[]) { return us.filter((u) => u.k !== "y") }
export function oks(us: readonly Flag[]): number[] { return us.filter((u) => u.ok).map((u) => u.v) }

// An option.
export function present(us: readonly (number | undefined)[]): number[] { return us.filter((u) => u !== undefined) }
export function presentText(us: readonly (string | number | undefined)[]): string[] { return us.filter((u) => typeof u === "string") }
export function presentUnion(us: readonly (string | number | undefined)[]): (string | number)[] { return us.filter((u) => u !== undefined) }
export function notNumber(us: readonly (string | number | undefined)[]): (string | undefined)[] { return us.filter((u) => typeof u !== "number") }
export function presentWritten(us: readonly (string | null)[]): string[] { return us.filter((u): u is string => u !== null) }
export function presentA(us: readonly (Shape | undefined)[]): number[] { return us.filter((u) => u?.k === "a").map((u) => u.n) }
export function notUndefined(us: readonly (number | null | undefined)[]): (number | null)[] { return us.filter((u) => u !== undefined) }
export function notNull(us: readonly (number | null | undefined)[]): (number | undefined)[] { return us.filter((u) => u !== null) }
export function neither(us: readonly (number | null | undefined)[]): number[] { return us.filter((u) => u !== null && u !== undefined) }
export function notUndefinedNorNumber(us: readonly (string | number | null | undefined)[]): (string | null)[] { return us.filter((u) => u !== undefined && typeof u !== "number") }
export function neitherText(us: readonly (string | number | null | undefined)[]): string[] { return us.filter((u) => u !== null && u !== undefined && typeof u === "string") }
export function notNumberBoth(us: readonly (string | number | null | undefined)[]): (string | null | undefined)[] { return us.filter((u) => u === null || u === undefined || typeof u === "string") }
export function absent(us: readonly (number | undefined)[]): undefined[] { return us.filter((u) => u === undefined) }
export function nulls(us: readonly (number | null | undefined)[]): number { return us.filter((u) => u === null).length }

// `find` and `findLast`.
export function firstText(us: readonly (string | number)[]): string | undefined { return us.find((u) => typeof u === "string") }
export function firstTextAt(us: readonly (string | number)[]): string | undefined { return us.find((u, i): u is string => typeof u === "string" && i > 0) }
export function firstA(us: readonly Shape[]): number | undefined { return us.find((u) => u.k === "a")?.n }
export function firstDate(us: readonly (string | Date)[]): Date | undefined { return us.find((u) => u instanceof Date) }
export function firstPresent(us: readonly (number | undefined)[]): number | undefined { return us.find((u) => u !== undefined) }
export function firstPresentText(us: readonly (string | number | undefined)[]): string | undefined { return us.find((u) => typeof u === "string") }
export function firstTextOf(o: { readonly us: readonly (string | number)[] } | undefined): string | undefined { return o?.us.find((u) => typeof u === "string") }
export function firstPresentTextOf(o: { readonly us: readonly (string | number | undefined)[] } | undefined): string | undefined { return o?.us.find((u) => typeof u === "string") }
export function discardedOf(o: { readonly us: readonly (string | number)[] } | undefined): number { o?.us.filter((u) => typeof u === "string"); return 1 }
export function firstAbsentOf(o: { readonly us: readonly (number | undefined)[] } | undefined): undefined { return o?.us.find((u): u is undefined => u === undefined) }
export function firstOr(us: readonly (string | number)[]): string { return us.find((u) => typeof u === "string") ?? "none" }
export function firstNotUndefined(us: readonly (string | number | undefined)[]): string | number | undefined { return us.find((u) => u !== undefined) }

// Lying predicates: Node keeps the value, the model fails.
export function liedText(us: readonly (string | number)[]): string[] { return us.filter((u): u is string => typeof u !== "boolean") }
export function liedA(us: readonly Shape[]): Extract<Shape, { k: "a" }>[] { return us.filter((u): u is Extract<Shape, { k: "a" }> => u.k !== "b") }
export function liedPresent(us: readonly (string | number | undefined)[]): string[] { return us.filter((u): u is string => u !== 3) }
export function liedNotB(us: readonly Shape[]): NotB[] { return us.filter((u): u is NotB => u.k !== "a") }
export function liedAbsent(us: readonly (number | undefined)[]): undefined[] { return us.filter((u): u is undefined => u !== 3) }
export function liedAbsentOf(o: { readonly us: readonly (number | undefined)[] } | undefined): undefined { return o?.us.find((u): u is undefined => u !== 3) }
export function liedNotNull(us: readonly (number | null | undefined)[]): (number | undefined)[] { return us.filter((u): u is number | undefined => us.length > 0) }
export function liedFind(us: readonly (string | number)[]): string | undefined { return us.find((u): u is string => u !== "") }

export function firstAbsent(us: readonly (number | undefined)[]): undefined { return us.find((u): u is undefined => u === undefined) }
export function notBList(us: readonly Shape[]) { return us.filter((u) => u.k !== "b") }
export function notBWritten(us: readonly Shape[]): NotB[] { return us.filter((u): u is NotB => u.k !== "b") }
export function presentNotB(us: readonly (Shape | undefined)[]) { return us.filter((u) => u !== undefined && u.k !== "b") }
export function firstNotB(us: readonly Shape[]): NotB | undefined { return us.find((u) => u.k !== "b") }
export function discarded(us: readonly (string | number)[]): number { us.filter((u) => typeof u === "string"); return us.length }

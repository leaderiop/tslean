/** T-P6-304: a tag that a type predicate claims of a record that has none, read through `?.`. */
export interface B { readonly v: number | undefined }
interface A { readonly _tag: "A"; readonly v: number | undefined }
interface K { readonly kind: "k"; readonly v: number | undefined }
const isA = (b: B): b is A => true
const isK = (b: B): b is K => true

export function same(xs: readonly B[]): boolean { return xs.find(isA)?._tag === "A" }
export function literalFirst(xs: readonly B[]): boolean { return "A" === xs.find(isA)?._tag }
export function differs(xs: readonly B[]): boolean { return xs.find(isA)?._tag !== "A" }
export function plain(xs: readonly B[]): string | undefined { return xs.find(isA)?._tag }
export function otherName(xs: readonly B[]): boolean { return xs.find(isK)?.kind === "k" }
/** Without the chain, and a field that the record has. */
export function checked(xs: readonly B[]): boolean { const r = xs.find(isA); return r !== undefined && r._tag === "A" }
export function declared(xs: readonly B[]): boolean { return xs.find(isA)?.v === undefined }

// T-P6-128: the tag of a tagged union read through `?.` on `U | null | undefined`. Either nil gives `undefined`
// (ECMA-262 §13.3.9), never `null`; a present value gives its tag.

export type U = { readonly _tag: "A"; readonly a: number } | { readonly _tag: "B"; readonly b: string }
export type S = { readonly success: true; readonly data: number } | { readonly success: false; readonly error: string }
export type Nil<T> = T | null | undefined

export interface Holder {
  readonly u: U | null | undefined
}

export interface Box { readonly inner: U }

// The probe of the task, and the tag into a value that tells the two nils apart.
export function tagIt(u: U | null | undefined): "A" | "B" | undefined { return u?._tag }
export function widened(u: U | null | undefined): "A" | "B" | null | undefined { return u?._tag }
export function isUndefined(u: U | null | undefined): boolean { return u?._tag === undefined }
export function orElse(u: U | null | undefined): string { return u?._tag ?? "none" }

// The tag compared: either operator, the literal on either side, two tags.
export function isA(u: U | null | undefined): boolean { return u?._tag === "A" }
export function notA(u: U | null | undefined): boolean { return u?._tag !== "A" }
export function literalFirst(u: U | null | undefined): boolean { return "B" === u?._tag }
export function sameTag(u: U | null | undefined, v: U | undefined): boolean { return u?._tag === v?._tag }

// A boolean tag.
export function success(s: S | null | undefined): boolean | undefined { return s?.success }
export function succeeded(s: S | null | undefined): boolean { return s?.success === true }
export function notFailed(s: S | null | undefined): boolean { return false !== s?.success }

// The value read in the branch the test narrows to a variant.
export function truthy(s: S | null | undefined): number { return s?.success ? s.data : -1 }
export function narrowed(u: U | null | undefined): number { return u?._tag === "A" ? u.a : -1 }
export function narrowedIf(u: U | null | undefined): string {
  if (u?._tag === "B") return u.b
  return "other"
}
// `u` is present after the test, whatever else it held.
export function early(u: U | null | undefined): number {
  if (u?._tag !== "A") return -1
  return u.a
}
export function switched(u: U | null | undefined): number {
  switch (u?._tag) {
    case "A": return 1
    case "B": return 2
    default: return 0
  }
}

// The receiver: a local, an alias, a field, a link after the `?.`, a call's result.
export function bound(u: U | null | undefined, c: boolean): string | undefined {
  const d = c ? u : null
  return d?._tag
}
export function generic(u: Nil<U>): string | undefined { return u?._tag }
export function field(h: Holder): string | undefined { return h.u?._tag }
export function linked(b: Box | null | undefined): string | undefined { return b?.inner._tag }
export function give(u: U | null | undefined): U | null | undefined { return u }
export function result(u: U | null | undefined): string | undefined { return give(u)?._tag }
export function resultIsA(u: U | null | undefined): boolean { return give(u)?._tag === "A" }

// The checker narrowed one nil away.
export function noUndefined(u: U | null | undefined): string | undefined { return u === undefined ? "u" : u?._tag }
export function noNull(u: U | null | undefined): string | undefined { return u === null ? "n" : u?._tag }

// A receiver that holds one nil is as it was.
export function onlyNull(u: U | null): string | undefined { return u?._tag }
export function onlyUndefined(u: U | undefined): string | undefined { return u?._tag }

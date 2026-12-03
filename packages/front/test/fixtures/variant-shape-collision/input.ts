// T-P6-41: two unions that share a member of the same shape. A value of the SECOND union narrowed to that member is a
// variant of the second union: its fields are read through that union's `tsAs_*`, never projected on the union value.

// String tags, members declared separately: `OutAlt`'s `Ok` member has the shape of `Outcome`'s (declared earlier).
export type Outcome = { _tag: "Ok"; data: number } | { _tag: "Err"; error: string }
export type OutAlt = { _tag: "Ok"; data: number } | { _tag: "Bad"; code: number }

export function outcomeData(a: Outcome): number {
  return a._tag === "Ok" ? a.data : a.error.length
}

export function altData(a: OutAlt): number {
  return a._tag === "Ok" ? a.data : -a.code
}

// Widening between the two unions, both ways: the narrowed member lands in the other union's variant of its tag.
export function outcomeToAlt(o: Outcome): OutAlt {
  if (o._tag === "Ok") return o
  return { _tag: "Bad", code: o.error.length }
}

export function altToOutcome(a: OutAlt): Outcome {
  if (a._tag === "Ok") return a
  return { _tag: "Err", error: "bad" }
}

export function viaAlt(o: Outcome): number {
  if (o._tag === "Ok") {
    const a: OutAlt = o
    return altData(a) + a.data
  }
  return altData({ _tag: "Bad", code: o.error.length })
}

// Boolean tags (every zod result), members declared separately: the same `true` member in both unions.
export type SafeParse = { success: true; data: number } | { success: false; error: string }
export type SafeAlt = { success: true; data: number } | { success: false; code: number }

export function safeData(s: SafeParse): number {
  return s.success ? s.data : s.error.length
}

export function safeAltData(s: SafeAlt): number {
  return s.success ? s.data : -s.code
}

export function safeToAlt(s: SafeParse): SafeAlt {
  if (s.success) return s
  return { success: false, code: s.error.length }
}

export function altToSafe(s: SafeAlt): SafeParse {
  if (s.success) return s
  return { success: false, error: "bad" }
}

// The member SHARED by declaration: one type literal is a member of both unions, so the narrowed type alone cannot say
// which union's variant it is; the declared type of the narrowed value does.
export type OkMember = { _tag: "Ok"; data: number }
export type SharedFirst = OkMember | { _tag: "Err"; error: string }
export type SharedSecond = OkMember | { _tag: "Bad"; code: number }

export function sharedFirstData(u: SharedFirst): number {
  return u._tag === "Ok" ? u.data : u.error.length
}

export function sharedSecondData(u: SharedSecond): number {
  return u._tag === "Ok" ? u.data : -u.code
}

// A field of the second union narrowed on its path.
export interface SecondHolder {
  readonly inner: SharedSecond
}

export function holderData(h: SecondHolder): number {
  return h.inner._tag === "Ok" ? h.inner.data * 2 : h.inner.code
}

// An option of the second union, unwrapped and narrowed.
export function maybeSecond(u: SharedSecond | undefined): number {
  if (u === undefined) return -9
  return u._tag === "Ok" ? u.data : u.code + 100
}

export function secondToFirst(u: SharedSecond): SharedFirst {
  if (u._tag === "Ok") return u
  return { _tag: "Err", error: String(u.code) }
}

// Boolean tags, the member shared by declaration.
export type TrueMember = { success: true; data: number }
export type BoolFirst = TrueMember | { success: false; error: string }
export type BoolSecond = TrueMember | { success: false; code: number }

export function boolFirstData(r: BoolFirst): number {
  return r.success ? r.data : r.error.length
}

export function boolSecondData(r: BoolSecond): number {
  if (!r.success) return -r.code
  return r.data
}

export function boolSecondToFirst(r: BoolSecond): BoolFirst {
  if (r.success) return r
  return { success: false, error: "code" }
}

// The member shared by declaration, discriminated by `_tag` in one union and by `kind` in the other: the narrowed record
// (the first union's, without `_tag`) holds the second union's discriminant `kind` as a field, so the two variant records
// are two Lean types and a narrowing (which converts nothing) cannot pass from one to the other: `byKindData` and
// `kindToTag` are refused by the translator (TSL-E500), never emitted as a projection Lean rejects.
export type TwoTagMember = { _tag: "A"; kind: "x"; data: number }
export type ByTag = TwoTagMember | { _tag: "B"; kind: "x"; code: number }
export type ByKind = TwoTagMember | { _tag: "A"; kind: "y"; note: string }

export function byTagData(u: ByTag): number {
  return u._tag === "A" ? u.data : u.code
}

export function byKindData(u: ByKind): number {
  return u.kind === "x" ? u.data + 1 : u.note.length
}

export function kindToTag(u: ByKind): ByTag {
  if (u.kind === "x") return u
  return { _tag: "B", kind: "x", code: u.note.length }
}

// A variant record with a field of a union type has no canonical shape (it stays a nominal per-module structure). A
// value narrowed to its OWN union's such variant is read as before; a member shared by declaration gives two nominal
// records, two Lean types, so the narrowed value of the second union is refused (TSL-E500), like `byKindData`.
export type Wrap = { _tag: "Has"; inner: Outcome } | { _tag: "Empty" }

export function wrapData(w: Wrap): number {
  return w._tag === "Has" ? outcomeData(w.inner) : 0
}

export type HasMember = { _tag: "Has"; inner: Outcome }
export type WrapFirst = HasMember | { _tag: "Empty" }
export type WrapSecond = HasMember | { _tag: "Gone"; why: string }

export function wrapFirstData(w: WrapFirst): number {
  return w._tag === "Has" ? outcomeData(w.inner) : -1
}

export function wrapSecondToFirst(w: WrapSecond): WrapFirst {
  if (w._tag === "Has") return w
  return { _tag: "Empty" }
}

// The member shared by declaration, discriminated by `_tag` in the first union and by the BOOLEAN field `success` in the
// second (a zod-style result sharing a member with a `_tag` union): the narrowed record (the first union's, without
// `_tag`) holds `success: true` as a field, so the second union's tag is the boolean literal the record holds, and the
// two variant records are two Lean types: `bySuccess` is refused by the translator (TSL-E500), like `byKindData`.
export type Mixed = { _tag: "A"; success: true; data: number }
export type ByTagM = Mixed | { _tag: "B"; success: true; code: number }
export type BySuccess = Mixed | { _tag: "A"; success: false; note: string }

export function bySuccess(u: BySuccess): number {
  return u.success ? u.data + 1 : u.note.length
}

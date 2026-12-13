// T-P6-42: a user type predicate that narrows a discriminated union to an intersection of one of its members with an
// extra record (`u is Extract<U, …> & Extra`). The checker types the narrowed value at a merged record (the member's
// fields and the extra ones); the Lean union value holds only the member's fields.

// String-tagged by `_tag` (the probe of the task file).
export type OutAlt = { _tag: "Ok"; data: number } | { _tag: "Bad"; code: number }
export type Extra = { extra: number }
export function isRich(u: OutAlt): u is Extract<OutAlt, { _tag: "Ok" }> & Extra {
  return u._tag === "Ok"
}
// Reads a field of `Extra`, which the Lean union value does not hold: refused.
export function rich(u: OutAlt): number {
  return isRich(u) ? u.extra + u.data : 0
}
// Reads only a field of the member: read through the union's `tsAs_Ok`.
export function richData(u: OutAlt): number {
  return isRich(u) ? u.data : 0
}
// The tag of the narrowed value is the member's literal.
export function richTag(u: OutAlt): string {
  return isRich(u) ? u._tag : "none"
}
// Control: a tag narrowing on the same union, emitted unchanged.
export function altControl(u: OutAlt): number {
  return u._tag === "Ok" ? u.data : u.code
}

// String-tagged by another field (`kind`).
export type Shape = { kind: "circle"; r: number } | { kind: "square"; side: number }
export type Labelled = { label: string }
export function isLabelledCircle(s: Shape): s is Extract<Shape, { kind: "circle" }> & Labelled {
  return s.kind === "circle"
}
export function circleR(s: Shape): number {
  return isLabelledCircle(s) ? s.r * 2 : -1
}
export function circleLabel(s: Shape): number {
  return isLabelledCircle(s) ? s.label.length : -1
}
export function shapeControl(s: Shape): number {
  return s.kind === "circle" ? s.r : s.side
}

// Boolean-tagged (`success`).
export type Res = { success: true; data: number } | { success: false; error: string }
export type Meta = { meta: number }
export function isGood(r: Res): r is Extract<Res, { success: true }> & Meta {
  return r.success
}
export function goodData(r: Res): number {
  return isGood(r) ? r.data + 1 : -1
}
export function goodMeta(r: Res): number {
  return isGood(r) ? r.meta : -1
}
export function resControl(r: Res): number {
  return r.success ? r.data : r.error.length
}

// A field of a holder record narrowed on its path by the predicate.
export type Holder = { inner: OutAlt }
export function holderData(h: Holder): number {
  return isRich(h.inner) ? h.inner.data : 0
}
export function holderExtra(h: Holder): number {
  return isRich(h.inner) ? h.inner.extra : 0
}

// The narrowed value used whole, at the union again and at the intersection.
export function richBack(u: OutAlt): number {
  return isRich(u) ? altControl(u) : 0
}
export function takesRich(w: Extract<OutAlt, { _tag: "Ok" }> & Extra): number {
  return w.extra + w.data
}
export function richWhole(u: OutAlt): number {
  return isRich(u) ? takesRich(u) : 0
}
// The narrowed path used whole.
export function holderWhole(h: Holder): number {
  return isRich(h.inner) ? takesRich(h.inner) : 0
}
// A field the member holds at another optionality (optional in the member, required in the narrowed record): refused.
export type Opt = { _tag: "Some"; v?: number } | { _tag: "None" }
export function hasV(o: Opt): o is Extract<Opt, { _tag: "Some" }> & { v: number } {
  return o._tag === "Some" && o.v !== undefined
}
export function optV(o: Opt): number {
  return hasV(o) ? o.v : 0
}
// An optional-chain read of the narrowed value is not a member-field read: the value is read whole, refused.
export function richChain(u: OutAlt): number {
  return isRich(u) ? (u?.data ?? 0) : 0
}
// Declared optional (a local, and a field): the narrowed value is read whole through the option, refused.
export function maybeRich(u: OutAlt | undefined): number {
  return u !== undefined && isRich(u) ? u.data : 0
}
export type MaybeHolder = { inner?: OutAlt }
export function maybeHolderData(h: MaybeHolder): number {
  return h.inner !== undefined && isRich(h.inner) ? h.inner.data : 0
}
// A field-path receiver whose holder carries its own narrowing binding: the holder is a union narrowed by its tag, then
// its union field is narrowed by the predicate (the `tsAs_Ok` read is on the holder's `tsAs_A` binding).
export type Outer = { _tag: "A"; inner: OutAlt } | { _tag: "B" }
export function nested(x: Outer): number {
  return x._tag === "A" && isRich(x.inner) ? x.inner.data : 0
}

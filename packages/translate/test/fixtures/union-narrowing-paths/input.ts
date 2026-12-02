// T-P2-80: a union value reached through a property path (not a local) and narrowed there by the checker.

export type R = { _tag: "Ok"; data: number } | { _tag: "Err"; error: string }
export interface O { inner: R; z: number }

/** The probe of the task: one level, a string tag. */
export function pa(o: O): number {
  return o.inner._tag === "Ok" ? o.inner.data : o.z
}

/** The other branch, narrowed to `Err`. */
export function pb(o: O): number {
  return o.inner._tag === "Ok" ? o.inner.data : o.inner.error.length
}

/** A narrowing by `if`, both variants read after it. */
export function pIf(o: O): number {
  if (o.inner._tag === "Err") return o.inner.error.length + o.z
  return o.inner.data * 2
}

export type S = { success: true; data: number } | { success: false; error: string }
export interface B { inner: S; z: number }

/** A boolean tag, by truthiness. */
export function ba(o: B): number {
  return o.inner.success ? o.inner.data : o.z
}

/** A boolean tag, negated, the `false` variant read. */
export function bb(o: B): number {
  return !o.inner.success ? o.inner.error.length : o.inner.data
}

/** Two levels of path, a string tag. */
export interface P { mid: O; w: number }
export function deep(p: P): number {
  return p.mid.inner._tag === "Ok" ? p.mid.inner.data + p.w : p.mid.inner.error.length
}

/** Two levels of path, a boolean tag. */
export interface Q { mid: B }
export function deepBool(q: Q): number {
  return q.mid.inner.success === true ? q.mid.inner.data : q.mid.z
}

/** A union inside a variant: the second narrowing is on a field of the narrowed path. */
export type T = { _tag: "Some"; value: R } | { _tag: "None" }
export interface H { t: T }
export function nested(h: H): number {
  if (h.t._tag === "Some") {
    if (h.t.value._tag === "Ok") return h.t.value.data
    return -h.t.value.error.length
  }
  return 0
}

/** The narrowed path passed on as a variant record value. */
export function okData(r: { _tag: "Ok"; data: number }): number {
  return r.data + 1
}
export function passOn(o: O): number {
  return o.inner._tag === "Ok" ? okData(o.inner) : 0
}

/** An optional field holding the union: the option is unwrapped, then the union narrowed. */
export interface M { inner?: R; z: number }
export function maybe(m: M): number {
  return m.inner !== undefined && m.inner._tag === "Ok" ? m.inner.data : m.z
}

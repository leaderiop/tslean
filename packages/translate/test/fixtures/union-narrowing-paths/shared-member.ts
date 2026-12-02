// T-P2-80 x T-P2-82: two unions with a structurally identical member. Until T-P2-82 fixes the front, a narrowed `NX`
// value is typed at `SX`'s variant record; the path read (`h.inner`) and the local read (`u`) must follow one rule.

export type SX = { _tag: "A"; v: number } | { _tag: "B"; e: string }
export function localS(u: SX): number {
  return u._tag === "A" ? u.v : -1
}
export type NX = { _tag: "A"; v: number } | { _tag: "B"; e: string; note?: string }
export interface HX { inner: NX }
export function localN(u: NX): number {
  return u._tag === "A" ? u.v : -1
}
export function pathN(h: HX): number {
  return h.inner._tag === "A" ? h.inner.v : -1
}

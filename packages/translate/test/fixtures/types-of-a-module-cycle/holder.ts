/** `m.ts` calls this module, whose own type holds a type of `m.ts`. No other module names `Holder`. */
import type { M } from "./m.ts"

export interface Holder { readonly held: M; readonly up: Holder | null }

export function twice(n: number): number {
  return n * 2
}
export function height(h: Holder): number {
  return h.up === null ? h.held.n : 10 + height(h.up)
}
export function held(n: number): number {
  const m: M = { n, next: null, leaf: { v: 1, kids: [] } }
  return height({ held: m, up: { held: { ...m, n: n + 1 }, up: null } })
}

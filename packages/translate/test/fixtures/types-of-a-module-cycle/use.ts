/** Imports `m.ts` for its type alone: `m.ts` calls this module. */
import type { M } from "./m.ts"
import type { Leaf } from "./leaf.ts"

export function helper(n: number): number {
  return n + 1
}
export function depth(m: M): number {
  return m.next === null ? helper(0) : 1 + depth(m.next)
}
export function weight(l: Leaf): number {
  return l.kids.reduce((sum, kid) => sum + weight(kid), l.v)
}

import { type M, size } from "./m.ts"
import { depth } from "./use.ts"

export function top(n: number): number {
  const m: M = { n, next: { n, next: null, leaf: { v: 1, kids: [] } }, leaf: { v: 1, kids: [] } }
  return size(m) * depth(m)
}

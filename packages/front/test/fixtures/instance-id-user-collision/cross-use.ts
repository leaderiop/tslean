// T-P6-35: calls the generic `m` of cross-decl.ts at `number`; this module declares no `m__num` of its own.
import { m } from "./cross-decl.ts"

export function useCross(n: number): number {
  return m(n)
}

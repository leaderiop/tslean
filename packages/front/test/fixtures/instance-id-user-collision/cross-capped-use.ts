// T-P6-35: calls the capped generic `q` of cross-capped-decl.ts at `number`; this module declares no `q__num`.
import { q } from "./cross-capped-decl.ts"

export function useCrossCapped(n: number): number {
  return q(n)
}

import type { M } from "./m-class.ts"
import type { X } from "./m-type.ts"
declare global {
  interface OfM { readonly m: M; readonly n: number }
  interface OfX { readonly x: X }
}

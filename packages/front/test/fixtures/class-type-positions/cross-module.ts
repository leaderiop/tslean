// T-P6-48: classes of other modules of this fixture named by type here. A class the lowering refuses is refused TSL-E107
// naming the lowering's code, as in its own module (input.ts `countOf`, errors.ts `faultMessage`); never mapped structurally.
import { Counter, Point, Point3 } from "./input.ts"
import { Fault } from "./errors.ts"

/** A parameter of a class refused TSL-E121 (a mutable field): input.ts refuses `countOf` the same way. */
export function countAcross(k: Counter): number {
  return k.count
}

/** A return position of the same class. */
export function counterAcross(c: Counter): Counter {
  return c
}

/** A field position of the same class. */
export interface CounterHolder {
  readonly counter: Counter
}

/** A class refused TSL-E121 for its heritage. */
export function zAcross(p: Point3): number {
  return p.z
}

/** An error class (T-P6-06) of another module: TSL-E107 naming the error class, never TSL-E101 for its `cause: unknown`. */
export function faultAcross(f: Fault): string {
  return f.message
}

/** Control: an admitted class of another module is its record there. */
export function xAcross(p: Point): number {
  return p.x
}

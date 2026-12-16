// T-P6-47: classes of nested.ts that share the name of its top-level record
// class `Point` but are other declarations: keyed by declaration, each is
// refused TSL-E107, never mapped to the record t:<nested.ts>#Point.
import type { Point, NS, makeLocal } from "./nested.ts"

/** The top-level class: its module's record. */
export function passTop(p: Point): Point {
  return p
}

/** The namespace's class at a parameter and a return type. */
export function passNs(p: NS.Point): NS.Point {
  return p
}

/** The namespace's class at a field. */
export interface HolderNs {
  readonly p: NS.Point
}

/** The function-local class at a parameter and a return type. */
export function passLocal(p: ReturnType<typeof makeLocal>): ReturnType<typeof makeLocal> {
  return p
}

/** The function-local class at a field. */
export interface HolderLocal {
  readonly p: ReturnType<typeof makeLocal>
}

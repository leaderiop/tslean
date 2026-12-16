// T-P6-47: the classes another module (use.ts) names by type. The class
// lowering (`recordClassShape`) admits `Point` and refuses `Counter` (a
// mutable field) and `Tagged` (heritage: it extends a library class).

/** Admitted: the record { x, y }; `sum` is the function `Point.sum` over `self`. */
export class Point {
  readonly x!: number
  readonly y!: number
  sum(): number { return this.x + this.y }
}

/** Refused TSL-E121: a mutable field. */
export class Counter {
  count = 0
}

/** Refused TSL-E121: heritage, a library base. */
export class Tagged extends Map<string, number> {}

/** The same function in the class's own module, for comparison. */
export function xp(p: Point): number {
  return p.x
}

/** Admitted by the shape, but its module refuses its record: a field of type `symbol` (TSL-E102). */
export class Keyed {
  readonly key!: symbol
}

/** An error class (T-P6-06): its instance is the modelled error value, which no type position names. */
export class Oops extends Error {}

/** A class merged with an interface: outside v0 records. */
export class Merged {
  readonly a!: number
}
export interface Merged {
  readonly b: number
}

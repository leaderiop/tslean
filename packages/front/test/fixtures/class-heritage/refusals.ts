// T-P6-06: every `extends` outside the admitted shapes is refused TSL-E121 at the heritage clause, and the class's type
// TSL-E107 naming it. (Not run by Node: an ambient base has no value.)
import { Point } from "./records.ts"
import { LibraryBase } from "./library-decl.js"

/** Refused: a generic base (type arguments). */
export class Box<T> {
  readonly value!: T
}
export class NumBox extends Box<number> {}

/** Refused: an expression base (a member of a value, as a mixin's call is). */
const bases = { Point }
export class Mixed extends bases.Point {}

/** Refused: a library class. */
export class Stamp extends Date {}

/** Refused for its heritage before its genericity (the order of the refusals before T-P6-06). */
export class GenericStamp<T> extends Date {
  readonly v!: T
}

/** Refused: a base outside the record+methods shape (a mutable field). */
export class Counter {
  count = 0
}
export class Counter2 extends Counter {}

/** Refused: the base's refusal refuses every class below it, and every use of their types. */
export function count2(c: Counter2): number {
  return c.count
}

/** Refused: a value that holds a class is not a class declaration. */
const PointAlias = Point
export class FromAlias extends PointAlias {}

/** Refused: an ambient class has no run-time code of the program. */
declare class Ambient {
  readonly a: number
}
export class FromAmbient extends Ambient {}

/** Refused: a class of a declaration file (a library's). */
export class FromLibrary extends LibraryBase {}

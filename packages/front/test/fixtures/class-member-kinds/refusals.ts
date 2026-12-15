// T-P6-09: what stays refused, located: the member kinds the record cannot hold (named in the refusal), constructors that
// read or leak `this` or assign a field other than once, and accessor reads that may not run the class's own accessor.
import { Rect } from "./admitted.ts"

/** Refused TSL-E121: a set accessor. */
export class WithSetter {
  readonly x!: number
  set y(v: number) {
    void v
  }
}

/** Refused TSL-E121: a static block. */
export class WithStaticBlock {
  readonly x!: number
  static {
    void 0
  }
}

/** Refused TSL-E121: an index signature. */
export class WithIndex {
  [key: string]: number
}

/** Refused TSL-E121: a mutable field. */
export class WithMutable {
  count = 0
}

/** Refused TSL-E121: a static field. */
export class WithStaticField {
  static readonly zero = 0
  readonly x!: number
}

/** Refused TSL-E121: a parameter property. */
export class WithParameterProperty {
  constructor(readonly x: number) {}
}

/** The class stands; its constructor is refused: it reads `this` before every field is assigned. */
export class ReadsThis {
  readonly a: number
  readonly b: number
  constructor(a: number) {
    this.a = a
    this.b = this.a + 1
  }
}

/** The constructor is refused: it assigns a field twice. */
export class Twice {
  readonly a: number = 1
  constructor(a: number) {
    this.a = a
  }
}

/** The constructor is refused: a field is assigned in a branch. */
export class Branch {
  readonly a: number
  constructor(a: number) {
    if (a > 0) {
      this.a = a
    } else {
      this.a = 0
    }
  }
}

/** The constructor is refused: it misses a field. */
export class Missing {
  readonly a!: number
  readonly b!: number
  constructor(a: number) {
    this.a = a
  }
}

/** The constructor is refused: its fields are defined out of declaration order. */
export class OutOfOrder {
  readonly a: number
  readonly b: number
  constructor(a: number, b: number) {
    this.b = b
    this.a = a
  }
}

/** The constructor is refused: `this` escapes through a closure. */
export class Escapes {
  readonly a: number
  readonly f: () => number
  constructor(a: number) {
    this.a = a
    this.f = () => this.a
  }
}

/** Refused TSL-E205: a class imported from another module is not its record here (T-P6-47). */
export function importedRect(w: number): number {
  return new Rect(w, w).w
}

/** Refused TSL-E217: a `new` of a class whose constructor is refused. */
export function readsThis(a: number): number {
  return new ReadsThis(a).b
}

/** Refused TSL-E205: a class with no constructor and an uninitialised field. */
export class NoCtor {
  readonly x!: number
}
export function noCtor(): number {
  return new NoCtor().x
}

/** Refused TSL-E211: `this` in a static method is the class. */
export class StaticThis {
  readonly x!: number
  static make(): number {
    return this.name.length
  }
}

/** Refused TSL-E211: a nested `function` has its own `this`. */
export class NestedFunction {
  readonly x!: number
  m(): number {
    const f = function (this: { x: number }): number {
      return this.x
    }
    return f.call({ x: 1 })
  }
}

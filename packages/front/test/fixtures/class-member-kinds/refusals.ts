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

/** Admitted since T-P6-47: a class imported from another module is its record here, so `new` calls its constructor function. */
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

/** An admitted base with a constructor. */
export class Base0 {
  readonly a: number
  constructor(a: number) {
    this.a = a
  }
}

/** Refused TSL-E121: a derived class's constructor calls `super`, which is not modelled. */
export class Derived0 extends Base0 {
  readonly b!: number
  constructor(a: number) {
    super(a)
  }
}

/** Admitted (the record { a, b }), without a constructor function: `new` is refused TSL-E205. */
export class Derived1 extends Base0 {
  readonly b = 1
}
export function newDerived(a: number): number {
  return new Derived1(a).b
}

/** Refused TSL-E121: a static method whose function would share the instance field's name. */
export class StaticClash {
  readonly x!: number
  static x(): number {
    return 1
  }
}

/** Refused TSL-E121: an overloaded constructor. */
export class OverloadedCtor {
  readonly a: number
  constructor(a: number)
  constructor(a: string)
  constructor(a: number | string) {
    this.a = typeof a === "number" ? a : 0
  }
}

/** Admitted, but `new` is refused TSL-E205: a rest parameter's arguments are not packed by `new`. */
export class RestCtor {
  readonly n: number
  constructor(...xs: number[]) {
    this.n = xs.length
  }
}
export function restCtor(): number {
  return new RestCtor(1, 2).n
}

/** The constructor is refused: it returns. */
export class Returns {
  readonly a: number
  constructor(a: number) {
    this.a = a
    if (a > 0) return
  }
}

/** The constructor is refused: it assigns a method, which is not a readonly field. */
export class AssignsMethod {
  readonly a: number
  constructor(a: number) {
    this.a = a
    this.m = () => 0
  }
  m(): number {
    return 1
  }
}

/** The constructor is refused: an optional field. */
export class WithOptional {
  readonly a?: number
  constructor(a: number) {
    this.a = a
  }
}

/** The constructor is refused: a `declare` field. */
export class WithDeclare {
  declare readonly a: number
  constructor(a: number) {
    this.a = a
  }
}

/** Admitted: a static method called through the class's name; through another value it is not the class's call. */
export class Maker {
  readonly v!: number
  static one(): number {
    return 1
  }
}
export function viaName(): number {
  return Maker.one()
}
export function viaAlias(): number {
  const K = Maker
  return K.one()
}

/** A static method with a rest parameter: its call is refused TSL-E214. */
export class RestStatic {
  readonly v!: number
  static count(...xs: number[]): number {
    return xs.length
  }
}
export function restStatic(): number {
  return RestStatic.count(1, 2)
}

/** A class of the program whose accessor reads are judged below. */
export class Sq {
  readonly s: number
  constructor(s: number) {
    this.s = s
  }
  get area(): number {
    return this.s * this.s
  }
  static unit(): Sq {
    return new Sq(1)
  }
}

/** Refused TSL-E310: an optional chain on a fresh instance is not judged fresh. */
export function areaOptional(s: number): number | undefined {
  return new Sq(s)?.area
}

/** Refused TSL-E310: a `let` may be reassigned (here to a static method's result). */
export function areaLet(s: number): number {
  let q = new Sq(s)
  q = Sq.unit()
  return q.area
}

/** Refused TSL-E310: a static method's result is not a fresh instance of the class (it could build a subclass). */
export function areaStatic(): number {
  return Sq.unit().area
}

/** Admitted since T-P6-09: fields are judged by their modifiers, so a TypeScript visibility or `override` modifier beside
 * `readonly` is a readonly field. */
export class Visible {
  public readonly a: number
  private readonly b: number
  constructor(a: number, b: number) {
    this.a = a
    this.b = b
  }
  get sum(): number {
    return this.a + this.b
  }
}
export function visibleSum(a: number, b: number): number {
  return new Visible(a, b).sum
}

/** The constructor (implicit) is refused: an initialiser reads `this`. */
export class InitThis {
  readonly a = 1
  readonly b = this.a + 1
}

/** Admitted: a `return` inside a nested function of the constructor is that function's, not the constructor's. */
export class Totals {
  readonly total: number
  constructor(xs: readonly number[]) {
    const sum = xs.reduce((acc, x) => {
      return acc + x
    }, 0)
    this.total = sum
  }
}
export function totalOf(a: number, b: number): number {
  return new Totals([a, b]).total
}

/** A derived class whose every field is initialised still has no constructor function: its construction runs its base's
 * (through the implicit `super(...args)`), which is not modelled. */
export class InitBase {
  readonly a = 1
}
export class InitDerived extends InitBase {
  readonly b = 2
}

/** A parameter holding the class: its static call is not the class's (the value may be a subclass that overrides it). */
export function viaParameter(k: typeof Maker): number {
  return k.one()
}

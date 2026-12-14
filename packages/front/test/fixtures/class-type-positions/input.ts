// T-P6-05: a class the class lowering admits (readonly fields without an
// initialiser, methods with a static key, no heritage, no type parameters) is
// the record of its fields wherever its type is used: a parameter, a field and
// a return type. A class the lowering refuses is refused at every use too,
// with TSL-E107 naming the lowering's own code.

/** Admitted: the record { x, y, label? }; `sum` is the function `Point.sum` over `self`. */
export class Point {
  readonly x!: number
  readonly y!: number
  readonly label?: string
  sum(): number { return this.x + this.y }
}

/** A field position. */
export interface Segment {
  readonly from: Point
  readonly to: Point
}

/** A parameter position. */
export function sumXY(p: Point): number {
  return p.x + p.y
}

/** A return position. */
export function start(s: Segment): Point {
  return s.from
}

/** Reads through two record classes. */
export function width(s: Segment): number {
  return s.to.x - s.from.x
}

/** An optional field. */
export function labelOf(p: Point): string {
  return p.label ?? "none"
}

/** A class-typed value passed on: the callee reads its fields. */
export function sumOfStart(s: Segment): number {
  return sumXY(start(s))
}

/** Identity on instances stays refused (TSL-E303): Node compares references. */
export function samePoint(p: Point, q: Point): boolean {
  return p === q
}

/** Refused TSL-E121 (heritage of a built-in other than Error, T-P6-06): its type is refused TSL-E107 naming TSL-E121. */
export class Point3 extends Object {
  readonly z!: number
}

export function readZ(p: Point3): number {
  return p.z
}

/** Refused TSL-E122 (generic). */
export class Box<T> {
  readonly value!: T
}

export function unbox(b: Box<number>): number {
  return b.value
}

/** Refused TSL-E121 (a mutable field). */
export class Counter {
  count = 0
}

export function countOf(c: Counter): number {
  return c.count
}

/** Refused TSL-E121 (a private member: a record value has no private slot). */
export class Secret {
  readonly #key!: number
  readonly shown!: number
  peek(): number { return this.#key }
}

export function shownOf(s: Secret): number {
  return s.shown
}

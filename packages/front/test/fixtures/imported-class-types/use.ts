// T-P6-47: a class type used from ANOTHER module maps to what the class
// lowering decides for the class: the record `t:<classes.ts>#Point` it admits,
// or TSL-E107 naming the code it refuses the class with. Never the structural
// record of the instance type (its method `sum` as a function field).
import type { Counter, Keyed, Merged, Oops, Point, Tagged } from "./classes.ts"
import { Point as PointClass } from "./classes.ts"

/** A parameter position (admitted). */
export function xq(p: Point): number {
  return p.x
}

/** A field position (admitted). */
export interface Segment {
  readonly from: Point
  readonly to: Point
}

/** A return position (admitted). */
export function startOf(s: Segment): Point {
  return s.from
}

/** A method call on a value of the imported class: the function `Point.sum` of its module. */
export function total(p: Point): number {
  return p.sum()
}

/** A parameter position (refused class: a mutable field). */
export function countOf(k: Counter): number {
  return k.count
}

/** A field position (refused class). */
export interface Holder {
  readonly counter: Counter
}

/** A return position (refused class). */
export function counterOf(h: Holder): Counter {
  return h.counter
}

/** A parameter position (refused class: heritage). */
export function sizeOf(t: Tagged): number {
  return t.size
}

/** A class its module admits by shape but whose record that module refuses (a `symbol` field). */
export function keyOf(k: Keyed): symbol {
  return k.key
}

/** An error class of another module. */
export function messageOf(e: Oops): string {
  return e.message
}

/** A class merged with an interface in its module. */
export function aOf(m: Merged): number {
  return m.a
}

/** The class value itself (`typeof Point`) is not an instance: never the record. */
export function classOf(c: typeof PointClass): typeof PointClass {
  return c
}

/** A class of a module whose collection was first run inside the collection of a module on an import cycle. */
export function symOf(s: Sym): symbol {
  return s.s
}

/** An anonymous default-exported class of another module. */
export function vOf(a: Anon): number {
  return a.v
}
import type { Sym } from "./cycle-c.ts"
import type Anon from "./anon.ts"

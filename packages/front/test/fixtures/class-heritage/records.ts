// T-P6-06: class heritage between program classes. A class that `extends` an admitted program class is the record of its
// base's fields then its own; its methods are its own and every base method it does not override (the base's body over
// the subclass's record). `implements` changes nothing at run time and is admitted. Every other `extends` is refused
// TSL-E121 at the heritage clause, and the class's type TSL-E107 naming it.
import { Entity } from "./base.ts"

/** Admitted: the record { x, y }. */
export class Point {
  readonly x!: number
  readonly y!: number
  norm1(): number { return 1 }
  scale(k: number): number { return k * 2 }
}

/** Admitted: { x, y, z }; `norm1` overridden, `scale` inherited. */
export class Point3 extends Point {
  readonly z!: number
  norm1(): number { return 3 }
}

/** Admitted through a chain: { x, y, z, w }; `norm1` is Point3's, `scale` Point's. */
export class Point4 extends Point3 {
  readonly w?: string
  tag(): string { return "p4" }
}

/** Admitted: a base in another module, { id, name }; `kind` and `weight` inherited across modules. */
export class Named extends Entity {
  readonly name!: string
}

/** Admitted: `implements` only, the record { x, y }. */
export class Pair implements Readonly<{ x: number }> {
  readonly x!: number
  readonly y!: number
}

/** Reads every field of a subclass record, its own and its base's. */
export function sum3(p: Point3): number {
  return p.x + p.y + p.z
}

export function sum4(p: Point4): number {
  return p.x + p.y + p.z + (p.w === undefined ? 0 : p.w.length)
}

export function nameLength(n: Named): number {
  return n.id + n.name.length
}

/** A subclass value where the base is expected: TypeScript's width subtyping, the record's projection. */
export function baseX(p: Point): number {
  return p.x - p.y
}

export function viaBase(p: Point3): number {
  return baseX(p) + p.z
}

export function pairX(p: Pair): number {
  return p.x * p.y
}

/** A method called through a value: no method call is lowered (TSL-E213), so an overridden method never dispatches. */
export function dispatch(p: Point): number {
  return p.norm1()
}

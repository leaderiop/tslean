// T-P6-05: an enum member that shares the name of an admitted record class of its module is the member. A file of its
// own: Node's type stripping does not run an enum, and the DRT part runs input.ts in Node. The type mapper collects one
// module's declarations at a time, so the class is declared here too.

/** Admitted: the record { x }. */
export class Point {
  readonly x!: number
}

/** The record class at a parameter position (the control). */
export function xOf(p: Point): number {
  return p.x
}

/** An enum member that shares a class's name is the member, never the class's record: the type mapper's name-keyed lookup
 * of declared types reads declarations, not enum members (`Shape.Point` is the literal "Point", not `Point`). */
export enum Shape {
  Point = "Point",
  Line = "Line",
}

export interface Tagged {
  readonly shape: Shape.Point
}

export type PointShape = Shape.Point

export function shapeOf(t: Tagged): Shape.Point {
  return t.shape
}

export function sameShape(s: PointShape): PointShape {
  return s
}

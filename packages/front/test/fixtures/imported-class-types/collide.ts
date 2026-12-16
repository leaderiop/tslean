// T-P6-47: a module that declares its own `Point` and imports the class
// `Point` under another name. The imported class is keyed by its declaration,
// never by its name: `P` is the record `t:<classes.ts>#Point`.
import type { Point as P } from "./classes.ts"

export interface Point {
  readonly z: number
}

export function viaAlias(p: P): number {
  return p.y
}

export function own(p: Point): number {
  return p.z
}

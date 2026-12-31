/** T-P6-659: which classes have the mark that `new` gives their fields no values. */
import { Entity, Merged, Numbered } from "./other.ts"

/** Marked: neither a constructor nor an initialiser, in the class and in what it extends. */
export class Point {
  readonly x!: number
  readonly y!: number
  sum(): number { return this.x + this.y }
}
export class Named extends Entity {
  readonly name!: string
  text(): string { return this.id + this.name }
  written(): string { return JSON.stringify(this) }
  isLike(other: Named): boolean { return this.id === other.id && this.name === other.name }
}
/** Marked: it has no field of its own. */
export class Again extends Named {}
export class Empty {}
export class OfEmpty extends Empty { readonly x!: number }
export class Optional {
  readonly a?: number
  readonly b?: string
  isOpen(): boolean { return this.a === undefined }
}
export class Tag {
  readonly n!: number
  m(k: number): number { return this.n * k }
}
/** Marked: a static method and a method are not run by `new`. */
export class Made {
  readonly v!: number
  static one(): number { return 1 }
  get twice(): number { return this.v * 2 }
}
export abstract class Shape {
  readonly side!: number
  abstract readonly name: string
  abstract area(): number
  abstract get corners(): number
  double(): number { return this.area() * 2 }
  angles(): number { return this.corners }
  half(): number { return this.side / 2 }
}

/** Not marked: a constructor, one that is refused, and one of the base. */
export class Built {
  readonly k: number
  constructor(k: number) { this.k = k }
}
export class Refused {
  readonly k!: number
  constructor(from: number = 3) { if (from > 3) throw new RangeError("large") }
}
export class OfRefused extends Refused { readonly l!: number }
/** Not marked: an initialiser, of one field of two, and of the base, where it is refused. */
export class Half {
  readonly a = 1
  readonly b!: number
}
export class OfNumbered extends Numbered { readonly o!: number }
/** Not marked, since the shape does not decide it: other code gives the field, an interface merges with a class of the chain, and an accessor has the name of
 * a field. */
export class Declared {
  readonly a!: number
  declare readonly b: number
  sum(): number { return this.a + this.b }
}
export class Together { readonly t!: number }
export interface Together { readonly t: number }
export class OfMerged extends Merged { readonly o!: number }
export class OfOfMerged extends OfMerged { readonly p!: number }
export class Reads { get t(): number { return 1 } }
export class Twice extends Reads {
  // @ts-expect-error: the base has an accessor of this name
  readonly t!: number
}
/** No class: a type says nothing of `new`. */
export interface Plain { readonly x: number }
export type Alias = { readonly x: number; readonly y?: string }

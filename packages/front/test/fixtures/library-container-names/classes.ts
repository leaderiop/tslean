// Classes of the module that share a name with a type of the library.
export class Map {
  readonly size: number
  constructor(size: number) { this.size = size }
}
export class Date {
  readonly year: number
  constructor(year: number) { this.year = year }
}
export class Set<T> {
  readonly size: number
  readonly v: T
  constructor(size: number, v: T) { this.size = size; this.v = v }
}
export function mapSize(x: Map): number { return x.size }
export function dateYear(x: Date): number { return x.year }
// A generic class is outside the subset, and no `Set` of the library.
export function setSize(x: Set<string>): number { return x.size }

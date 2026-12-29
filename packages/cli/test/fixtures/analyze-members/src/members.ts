// T-P6-628: declarations with a counterexample. Node can call `field` and four static methods with its values, and none of the others.
export class Low {
  readonly n: number
  constructor(n: number) {
    this.n = n
  }
  add(x: number): number {
    return this.n + x
  }
  get twice(): number {
    return this.n + this.n
  }
  static less(x: number): number {
    return x - 1
  }
  // The TSIR of `own` looks like that of a method. That of the others does not, by the type or by the name.
  static own(self: Low, x: number): number {
    return self.n - x
  }
  static plain(self: number): number {
    return self - 1
  }
  static of(self: Point, x: number): number {
    return self.n - x
  }
  static from(low: Low, x: number): number {
    return low.n - x
  }
}
class Hidden {
  static less(x: number): number {
    return x - 1
  }
}
const inner = (x: number): number => x - 1
export const outer = (x: number): number => (x > 3 ? inner(x) + Hidden.less(x) : 1)
/** An object of a class is a record for a caller too: any value with the field has the type. */
export class Point {
  readonly n: number
  constructor(n: number) {
    this.n = n
  }
}
export const field = (p: Point, x: number): number => p.n - x
// Functions that nothing calls, so that the solver has an answer: as a parameter, as one that can be left out, and in a record.
export const ignored = (f: (x: number) => number, x: number): number => x - 1
export const perhaps = (x: number, f?: (x: number) => number): number => x - 1
export const inside = (r: { readonly f: (x: number) => number }, x: number): number => x - 1

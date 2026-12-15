// T-P6-09: class members beyond readonly fields and methods. A constructor that assigns every field once, from its
// parameters and pure expressions, is the function `Class.constructor` returning the record; a field initialiser is one of
// its assignments; a `get` accessor is the function `Class.key` over `self`; a static method is the module function
// `Class.key`. `this` in a method or an accessor is `self`.

/** Admitted: { w, h, kind }; a constructor, a getter, a static method and a method. */
export class Rect {
  readonly w: number
  readonly h: number
  readonly kind = "rect"
  constructor(w: number, h: number) {
    const width = w < 0 ? -w : w
    this.w = width
    this.h = h
  }
  get area(): number {
    return this.w * this.h
  }
  get perimeter(): number {
    return 2 * (this.w + this.h)
  }
  /** A static method: a module function, `new` inside it is the constructor. */
  static square(side: number): Rect {
    return new Rect(side, side)
  }
  /** A method reads `this` (its `self`) and an accessor through `this`. */
  scaledArea(k: number): number {
    return this.area * k * k
  }
  /** An arrow function reads its enclosing `this`. */
  sumWith(xs: readonly number[]): number {
    return xs.reduce((acc, x) => acc + x * this.w, 0)
  }
}

/** Admitted: every field initialised, no constructor (the implicit one builds { count, label }). */
export class Defaults {
  readonly count = 0
  readonly label = "none"
}

/** A constructor that throws before it assigns. */
export class Positive {
  readonly value: number
  constructor(value: number) {
    if (value <= 0) throw new RangeError("not positive")
    this.value = value
  }
  get doubled(): number {
    return this.value * 2
  }
}

/** `new` and a field read of the instance. */
export function rectWidth(w: number, h: number): number {
  return new Rect(w, h).w
}

/** An accessor of a fresh instance: the class's own accessor runs. */
export function rectArea(w: number, h: number): number {
  return new Rect(w, h).area
}

/** An accessor of a `const` bound to a fresh instance. */
export function rectPerimeter(w: number, h: number): number {
  const r = new Rect(w, h)
  return r.perimeter + r.h
}

/** A static method call, and an accessor of its result read through a field. */
export function squareSide(side: number): number {
  const s = Rect.square(side)
  return s.w + s.h
}

/** The implicit constructor of a class whose fields are all initialised. */
export function defaultsCount(): number {
  const d = new Defaults()
  return d.count + d.label.length
}

/** The constructor's throw is the call's throw. */
export function positiveDoubled(n: number): number {
  return new Positive(n).doubled
}

/** The field initialiser's literal is the instance's. */
export function rectKind(w: number): string {
  return new Rect(w, w).kind
}

/** Refused TSL-E310: an accessor read through a value of the class type may be an object literal's own field or a
 * subclass's override. */
export function areaOf(r: Rect): number {
  return r.area
}

/** An object literal of the class type: its `area` is a plain field, which `Rect.area` would not read. */
export function literalRect(): Rect {
  return { w: 1, h: 2, kind: "rect", area: 7, perimeter: 0, scaledArea: () => 0, sumWith: () => 0 }
}

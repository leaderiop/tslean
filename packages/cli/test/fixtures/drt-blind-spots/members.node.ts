// What Node runs for `members.ts`: the members that say so differ.

export class Span {
  readonly low: number
  readonly high: number
  readonly labels: readonly string[]
  constructor(a: number, b: number, labels: readonly string[]) {
    this.low = a < b ? a : b
    this.high = a < b ? b : a
    this.labels = labels
  }
  /** Both sides agree on these. */
  get isOrdered(): boolean {
    return !(this.high < this.low)
  }
  has(x: number, ...more: number[]): boolean {
    return this.low <= x && x <= this.high && more.length < 3
  }
  static between(a: number, b: number): Span {
    return new Span(a, b, [])
  }
  static lowOf(self: Span, other: number): boolean {
    return self.low < other
  }
  /** A defect. */
  get isEmpty(): boolean {
    return this.low === this.high || this.labels.length === 2
  }
  isBelow(x: number): boolean {
    return this.high <= x
  }
  static isLess(a: number, b: number): boolean {
    return a <= b
  }
}

/** The constructor has the defect: the fields stand the wrong way round. */
export class Pair {
  readonly first: string
  readonly second: string
  constructor(first: string, second: string) {
    this.first = second
    this.second = first
  }
}

/** A constructor and a method with a rest parameter each. */
export class Sizes {
  readonly own: number
  constructor(...items: string[]) {
    this.own = items.length
  }
  isAsLong(...items: string[]): boolean {
    return this.own === items.length
  }
  /** A defect. */
  isLonger(...items: string[]): boolean {
    return this.own >= items.length
  }
}

/** A constructor that throws. */
export default class Positive {
  readonly value: number
  constructor(value: number) {
    if (value <= 0) throw new RangeError("not positive")
    this.value = value
  }
  get isOne(): boolean {
    return this.value === 1
  }
  fail(): boolean {
    throw new TypeError("no answer")
  }
}

/** For the other modules this is `Positive`, and the class above has no name (T-P6-643). */
class Other {
  readonly value: number
  constructor(value: number) {
    this.value = value + 1
  }
  get isOne(): boolean {
    return this.value !== 1
  }
  fail(): boolean {
    return true
  }
}
export { Other as Positive }

/** No caller outside the module can make one. */
class Hidden {
  readonly on: boolean
  constructor(on: boolean) {
    this.on = on
  }
  get off(): boolean {
    return !this.on
  }
}
export const hidden = (on: boolean): boolean => new Hidden(on).off

/** It writes no constructor, so it takes that of `Span`. */
export class Longer extends Span {
  get twice(): number {
    return this.labels.length * 2
  }
}

/** Each member writes its own object in Node, and the model does not know it. */
export class Tally {
  readonly n: number
  constructor(n: number) {
    this.n = n
  }
  peek(): number {
    const n = this.n;
    (this as { n: number }).n = 7
    return n
  }
  get seen(): number {
    const n = this.n;
    (this as { n: number }).n = 7
    return n
  }
  static of(self: Tally): number {
    const n = self.n;
    (self as { n: number }).n = 7
    return n
  }
}
export interface Bag {
  readonly tags: readonly string[]
}
/** The same inside: a list of a record that it was given, and a list of its own. */
export class Bags {
  readonly bag: Bag
  readonly own: readonly string[]
  constructor(bag: Bag, name: string) {
    this.bag = bag
    this.own = [name]
  }
  size(): number {
    const n = this.bag.tags.length;
    (this.bag.tags as string[]).push("x")
    return n
  }
  ownSize(): number {
    const n = this.own.length;
    (this.own as string[]).push("x")
    return n
  }
}

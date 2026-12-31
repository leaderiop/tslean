/** T-P6-325: a parameter of a constructor with a default. */
export class Counter {
  readonly n: number
  constructor(n = 7) {
    this.n = n
  }
}
export class Pair {
  readonly a: number
  readonly b: string
  constructor(a: number, b: string = `x${a}`) {
    this.a = a
    this.b = b
  }
}
/** `null` does not select the default. */
export class Maybe {
  readonly v: number | null
  constructor(v: number | null = 3) {
    this.v = v
  }
}
const fail = (at: string): number => {
  throw new Error(at)
}
/** The default runs only when it is asked for. */
export class Checked {
  readonly n: number
  constructor(n: number = fail("no value")) {
    this.n = n
  }
}
/** Each default sees the parameters before it. */
export class Chain {
  readonly sum: number
  constructor(a = 1, b = a + 1, c = a * b) {
    this.sum = a * 100 + b * 10 + c
  }
}
/** A destructured parameter with a default. */
export class Box {
  readonly w: number
  constructor({ w }: { readonly w: number } = { w: 5 }) {
    this.w = w
  }
}
/** The parameter is written before it is read. */
export class Clamped {
  readonly n: number
  constructor(n = -4) {
    if (n < 0) n = 0
    this.n = n
  }
}

export function byDefault(): number { return new Counter().n }
export function given(): number { return new Counter(2).n }
export function givenUndefined(): number { return new Counter(undefined).n }
export function givenZero(): number { return new Counter(0).n }
export function givenNaN(): number { return new Counter(Number.NaN).n }
export function pairDefault(): string { return new Pair(4).b }
export function pairGiven(): string { return new Pair(4, "").b }
export function maybeDefault(): number | null { return new Maybe().v }
export function maybeNull(): number | null { return new Maybe(null).v }
export function checkedGiven(): number { return new Checked(1).n }
export function checkedThrows(): number {
  try {
    return new Checked().n
  } catch {
    return -1
  }
}
export function chainNone(): number { return new Chain().sum }
export function chainOne(): number { return new Chain(2).sum }
export function chainHole(): number { return new Chain(undefined, 5).sum }
export function boxDefault(): number { return new Box().w }
export function boxGiven(): number { return new Box({ w: 6 }).w }
export function clampedDefault(): number { return new Clamped().n }
export function clampedGiven(): number { return new Clamped(9).n }
/** A pattern without a default. */
export class Pattern {
  readonly s: number
  constructor({ x, y }: { readonly x: number; readonly y: number }) {
    this.s = x - y
  }
}
export class Second {
  readonly s: number
  constructor(a?: number, b: number = a ?? 9) {
    this.s = b
  }
}
export class List {
  readonly s: readonly number[]
  constructor(s: readonly number[] = []) {
    this.s = s
  }
}
export class Applied {
  readonly r: number
  constructor(f: (n: number) => number = (n) => n * 3) {
    this.r = f(BASE)
  }
}
const BASE = 12
export function patternGiven(): number { return new Pattern({ x: 5, y: 1 }).s }
export function secondDefault(): number { return new Second().s }
export function secondOfFirst(): number { return new Second(1).s }
export function listDefault(): number { return new List().s.length }
export function appliedDefault(): number { return new Applied().r }

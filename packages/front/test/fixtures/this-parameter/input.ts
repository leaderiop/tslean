// T-P0-66: a `this` parameter is a type annotation, not an argument.

export function everyIndexed(xs: readonly number[]): boolean {
  return xs.every(function (this: void, x: number, i: number) { return x === i })
}

export function mapThis(xs: readonly number[]): number[] {
  return xs.map(function (this: void, x: number) { return x + 1 })
}

export function standalone(n: number): number {
  const f = function (this: void, x: number): number { return x * 2 }
  return f(n)
}

export function plain(xs: readonly number[]): boolean {
  return xs.every(function (x: number, i: number) { return x === i })
}

export function readsThis(n: number): number {
  const f = function (this: { k: number }, x: number): number { return this.k + x }
  return f.call({ k: 1 }, n)
}

export function arrowReadsThis(xs: readonly number[]): number[] {
  return xs.map(function (this: void, x: number) { return [x].map(() => this)[0] === undefined ? x : 0 })
}

export function someUnknown(xs: readonly number[]): boolean {
  return xs.some(function (this: unknown, x: number, i: number) { return x > i })
}

export function unknownStandalone(n: number): number {
  const f = function (this: unknown, x: number): number { return x + 1 }
  return f(n)
}

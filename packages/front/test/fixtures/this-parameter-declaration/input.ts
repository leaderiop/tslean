// T-P0-71: a function declaration's (and a method's) `this` parameter is a type annotation, not an argument.

export function declThis(this: void, x: number): number {
  return x + 1
}

export function callsIt(n: number): number {
  return declThis(n)
}

export function declUnknown(this: unknown, x: number, y: number): number {
  return x * y - y
}

export function callsUnknown(n: number): number {
  return declUnknown(n, 3)
}

export function onlyThis(this: void): number {
  return 7
}

export function callsOnlyThis(n: number): number {
  return onlyThis() + n
}

export function declReadsThis(this: { k: number }, x: number): number {
  return this.k + x
}

export class Box {
  readonly v!: number
  scaled(this: Box, k: number): number {
    return k * 2
  }
  shifted(this: unknown, k: number): number {
    return k + 1
  }
}

export function noThis(x: number, y: number): number {
  return x - y
}

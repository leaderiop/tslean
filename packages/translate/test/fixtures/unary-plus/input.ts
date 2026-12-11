// T-P6-30: unary `+` is ToNumber, the same model as `Number(x)` called as a function (T-P6-18).

export function plusString(s: string): number {
  return +s
}

export function numberString(s: string): number {
  return Number(s)
}

export function plusNumber(n: number): number {
  return +n
}

export function plusFlag(b: boolean): number {
  return +b
}

/** `@std/semver`'s `parse_range.ts` shape: a version part read with `+group`. */
export interface Groups {
  readonly major: string
  readonly minor: string
}

export function majorPlusMinor(g: Groups): number {
  return +g.major + +g.minor
}

export function parsePair(major: string, minor: string): number {
  const g: Groups = { major, minor }
  return majorPlusMinor(g)
}

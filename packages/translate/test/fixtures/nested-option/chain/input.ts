// T-BLT-15 x T-BLT-12: an optional chain whose receiver is an element read (already an option, never re-wrapped).

export interface Rec {
  readonly a: number
}

export function chainMap(xs: (number[] | undefined)[], i: number): number[] | undefined {
  return xs[i]?.map((x) => x + 1)
}

export function chainIncludes(xs: (number[] | undefined)[], i: number, v: number): boolean | undefined {
  return xs[i]?.includes(v)
}

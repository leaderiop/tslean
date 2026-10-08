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

// the flatten-mode rows (`Array.at`, `Array.find` already return the chain's option): a receiver that is an element read,
// and a chain over an array of OPTIONALS, where the row's own `Option (Option W)` is joined into the chain's value
export function chainAtLast(xs: (number[] | undefined)[], i: number): number | undefined {
  return xs[i]?.at(-1)
}

export interface Holder {
  readonly a: (number | undefined)[]
}

export function chainAtOpt(o: Holder | undefined, i: number): number | undefined {
  return o?.a.at(i)
}

export function chainAtOptIsUndef(o: Holder | undefined, i: number): boolean {
  return o?.a.at(i) === undefined
}

export function chainFindOpt(o: Holder | undefined): number | undefined {
  return o?.a.find((x) => x !== undefined)
}

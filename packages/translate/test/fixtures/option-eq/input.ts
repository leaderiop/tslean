// T-P0-35 fixture: strict equality when an operand is optional. `number` has a
// non-reflexive `===` (NaN !== NaN); the Lean `==` on `Option JsNum` is
// structural and says `some NaN == some NaN`. Every function is self-contained.

export const numOptOpt = (a: number | undefined, b: number | undefined): boolean => a === b

export const numOptNe = (a: number | undefined, b: number | undefined): boolean => a !== b

export const numOptNum = (a: number | undefined, b: number): boolean => a === b

export const numNumOpt = (a: number, b: number | undefined): boolean => a === b

export const numOptNumNe = (a: number | undefined, b: number): boolean => a !== b

export const numOptLit = (a: number | undefined): boolean => a === 3

export const strOptOpt = (a: string | undefined, b: string | undefined): boolean => a === b

export const strOptStr = (a: string | undefined, b: string): boolean => a === b

export const boolOptOpt = (a: boolean | undefined, b: boolean | undefined): boolean => a === b

export const numOptUndef = (a: number | undefined): boolean => a === undefined

export const numOptDefined = (a: number | undefined): boolean => a !== undefined

// Narrowing: after the guard `a` is a plain number.
export const numNarrowed = (a: number | undefined, b: number): boolean => {
  if (a === undefined) {
    return false
  }
  return a === b
}

// The switch lowering compares the scrutinee with each case label by strict
// equality: an optional number takes the same path.
export const switchOpt = (a: number | undefined): number => {
  switch (a) {
    case 1:
      return 10
    case 2:
    case 3:
      return 20
    default:
      return 0
  }
}

export const switchNum = (a: number): number => {
  switch (a) {
    case 1:
      return 10
    case 2:
      return 20
    default:
      return 0
  }
}

// A conditional that reads the comparison, and a comparison feeding `&&`.
export const numOptCond = (a: number | undefined, b: number | undefined): number => (a === b ? 1 : 0)

export const numOptAnd = (a: number | undefined, b: number | undefined, c: boolean): boolean => c && a === b

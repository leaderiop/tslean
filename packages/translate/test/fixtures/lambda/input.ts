// T-P0-30: every declaration here must extract, translate and type-check with
// the real Lean compiler, and `block-lambda.test.ts` #guard-evaluates the
// results against what ECMAScript computes. Nothing here may need an
// opaque external (the probe file has no External.lean for this module).

export interface Role {
  readonly name: string
  readonly permissions: ReadonlyArray<string>
  readonly inherits: ReadonlyArray<Role>
}

export interface WalkState {
  readonly seen: ReadonlyArray<string>
  readonly grants: ReadonlyArray<string>
}

/** `permission-provenance#visit` with the identity test on the primitive key:
 * R-Identity refuses `r === role` on the Role itself (TSL-E303). The rest is
 * the corpus function: a block-bodied lambda inside `reduce` whose body
 * recurses, over a self-recursive interface's own list field. */
export const visit = (role: Role, seen: ReadonlyArray<string>): WalkState => {
  if (seen.some((r) => r === role.name)) {
    return { seen: seen, grants: [] }
  }
  const seen1: ReadonlyArray<string> = [...seen, role.name]
  const own: ReadonlyArray<string> = role.permissions.map((p) => role.name + ":" + p)
  return role.inherits.reduce((state: WalkState, parent: Role): WalkState => {
    const child = visit(parent, state.seen)
    return { seen: child.seen, grants: [...state.grants, ...child.grants] }
  }, { seen: seen1, grants: own })
}

export const provenance = (self: Role): ReadonlyArray<string> => visit(self, []).grants

export const blockMap = (xs: number[]): number[] => xs.map((x) => { const y = x + 1; return y * 2 })

export const blockEarly = (xs: number[]): number[] =>
  xs.map((x) => {
    if (x > 3) {
      return 0
    }
    return x
  })

export const blockCapture = (xs: number[], k: number): number[] =>
  xs.map((x) => {
    const y = x + k
    return y
  })

// A left fold is order- and argument-order-sensitive: 1,2,3 gives 123.
export const digits = (xs: number[]): number =>
  xs.reduce((acc, x) => {
    return acc * 10 + x
  }, 0)

// A loop and a mutable local INSIDE a block lambda.
export const sumSquares = (rows: number[][]): number[] =>
  rows.map((row) => {
    let s = 0
    for (const v of row) {
      s += v * v
    }
    return s
  })

export interface Boom {
  readonly code: number
}

// The callback throws for a negative element: the fold stops there.
export const guardedSum = (xs: number[]): number =>
  xs.reduce((acc, x) => {
    if (x < 0) {
      const boom: Boom = { code: x }
      throw boom
    }
    return acc + x
  }, 0)

// A block lambda nested in a block lambda, capturing the outer accumulator.
export const nested = (rows: number[][]): number =>
  rows.reduce((acc, row) => {
    const inner = row.reduce((a, b) => {
      return a + b
    }, acc)
    return inner
  }, 0)

export const sliceTwo = (xs: number[]): number[] => xs.slice(1, 3)
export const sliceOne = (xs: number[]): number[] => xs.slice(1)
export const sliceNone = (xs: number[]): number[] => xs.slice()
export const sliceNeg = (xs: number[]): number[] => xs.slice(-2)
export const sliceBoth = (xs: number[]): number[] => xs.slice(1, -1)
export const sliceFar = (xs: number[]): number[] => xs.slice(5)
export const concatArrays = (xs: number[], ys: number[]): number[] => xs.concat(ys)
export const includesNum = (xs: number[], x: number): boolean => xs.includes(x)
export const indexOfNum = (xs: number[], x: number): number => xs.indexOf(x)

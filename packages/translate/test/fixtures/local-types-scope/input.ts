// T-P2-37: the declared type the translator reads to narrow a local is the
// type of the binding the read names, never that of a binding whose block has
// ended. Every function is checked against a fresh Node run
// (`packages/translate/test/local-types-scope.test.ts`).

export const LIMIT: number = 10

/** The task's probe: an inner `const x = 5` shadows a parameter narrowed
 * from `number | undefined`. */
export function shadowNarrow(x: number | undefined): number {
  if (x === undefined) return 0
  if (x > 100) {
    const x = 5
    return x
  }
  return x + 1
}

/** The opposite shadowing: an inner option over an outer number. */
export function shadowOpt(x: number, y: number | undefined): number {
  if (x > 100) {
    const x: number | undefined = y
    if (x === undefined) return 1
    return x
  }
  return x + 1
}

/** A block-local option named like a module constant; after the block the
 * name is the constant again (the table was keyed by name, so the read of the
 * constant was unwrapped as the block's option). */
export function staleConst(a: number): number {
  if (a > 0) {
    const LIMIT: number | undefined = a > 5 ? a : undefined
    if (LIMIT === undefined) return -1
    return LIMIT
  }
  return LIMIT + a
}

/** Two sibling blocks bind the same name at different types. */
export function siblingTypes(a: number, y: number | undefined): number {
  if (a > 0) {
    const t: number | undefined = y
    if (t === undefined) return 1
    return t
  } else {
    const t = a * 2
    return t + 1
  }
}

/** A loop body's option local, then the same name after the loop. */
export function loopThenOuter(xs: readonly number[], y: number | undefined): number {
  let s = 0
  for (const x of xs) {
    const v: number | undefined = x > 2 ? undefined : x
    if (v !== undefined) s = s + v
  }
  const v = s * 10
  return v + (y ?? 0)
}

const flag: boolean = true
export const CAP: number | undefined = flag ? 5 : undefined

/** A module constant of an option type, read at its narrowed type (it was
 * not in the table at all: `JsNum.add CAP a` on an `Option`, no elaboration). */
export function capPlus(a: number): number {
  if (CAP === undefined) return a
  return CAP + a
}

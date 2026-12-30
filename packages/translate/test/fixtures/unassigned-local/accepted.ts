// T-P6-732: a variable without an initialiser that every path writes before it is read, or whose type has `undefined`, its value until then.

const code = (a: number | null): number => (a === null ? 7 : a)

export function branches(n: number): number {
  let a: number | null
  if (n > 0) a = n
  else a = null
  return code(a)
}

export function allCases(n: number): number {
  let a: number | null
  switch (n) {
    case 0: a = null; break
    case 1: a = 5; break
    default: a = n
  }
  return code(a)
}

/** A clause that leaves the `switch` early, after a write on both ways. */
export function earlyBreak(n: number): number {
  let a: string | null
  switch (n) {
    case 0: return 3
    case 1:
      if (n > 0) { a = "x"; break }
      a = null
      break
    default: a = null
  }
  return a === null ? 7 : a.length
}

export function bothOfTry(n: number): number {
  let a: number | null
  try {
    if (n > 1) throw new Error("x")
    a = n
  } catch {
    a = null
  }
  return code(a)
}

export function handlerLeaves(n: number): number {
  let a: number | null
  try {
    if (n > 1) throw new Error("x")
    a = null
  } catch {
    return 4
  }
  return code(a)
}

/** The proof of a type that has no nil at all takes the same ways. */
export function numberInTry(n: number): number {
  let a: number
  try {
    if (n > 1) throw new Error("x")
    a = n
  } catch {
    a = 9
  }
  return a
}

export function numberInCases(n: number): number {
  let a: number
  switch (n) {
    case 1: a = 5; break
    default: a = 6
  }
  return a
}

export function onlyNull(n: number): number {
  let a: null
  a = null
  return a === null ? n : 8
}

export function neverRead(n: number): number {
  let a!: number | null
  return n
}

export function eachTurn(n: number): number {
  let sum = 0
  for (let i = 0; i < 2; i++) {
    let a: number | null
    if (i === 0) a = null
    else a = n
    sum = sum + code(a)
  }
  return sum
}

export function hasUndefined(n: number): number {
  let a: number | undefined
  if (n > 0) a = n
  return a === undefined ? 7 : a
}

export function hasBoth(n: number): number {
  let a: number | null | undefined
  if (n > 1) a = null
  return a === null ? 7 : 8
}

export function onlyUndefined(n: number): number {
  let a: undefined
  return a === undefined ? n : 8
}

/** `return` without a value is `undefined`, and so is the end of a body. */
const nothingAtBoth = (n: number): number | null | undefined => {
  if (n > 0) return null
  return
}

export function emptyReturnAtBoth(n: number): number {
  return nothingAtBoth(n) === null ? 7 : 8
}

const nothingAtUndefined = (n: number): number | undefined => {
  if (n > 0) return n
  return
}

export function emptyReturnAtUndefined(n: number): number {
  return nothingAtUndefined(n) === undefined ? 7 : 8
}

const nothingAtUnknown = (n: number): unknown => {
  if (n > 0) return null
  return
}

export function emptyReturnAtUnknown(n: number): number {
  return nothingAtUnknown(n) === null ? 7 : 8
}

const endOfBoth = (n: number): number | null | undefined => {
  if (n > 0) return null
}

export function endAtBoth(n: number): number {
  return endOfBoth(n) === null ? 7 : 8
}

// @ts-ignore TypeScript asks for a `return`; the value is `undefined` all the same.
const emptyBody = (n: number): number | undefined => {}

export function endOfEmptyBody(n: number): number {
  return emptyBody(n) === undefined ? 7 : 8
}

const nothingIn = (n: number): void => {
  if (n > 0) return
}

export function emptyReturnAtVoid(n: number): number {
  nothingIn(n)
  return n
}

export function unknownLocal(n: number): number {
  let a: unknown
  if (n > 0) a = null
  return a === null ? 7 : 8
}

const emptyVoid = (): void => {}
const emptyUndefined = (): undefined => {}

export function endOfEmptyBodies(n: number): number {
  emptyVoid()
  return emptyUndefined() === undefined ? n : 8
}

const takesVoid = (n: number, _nothing: void): number => n

export function voidLeftOut(n: number): number {
  return takesVoid(n)
}

export function voidLocal(n: number): number {
  let a: void
  return n
}

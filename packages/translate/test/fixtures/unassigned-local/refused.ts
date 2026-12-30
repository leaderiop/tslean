// T-P6-732: the variable may be read before a write. It is `undefined` then, and its type can only say `null`.

/** Node gives 8 for 0, the model gave 7. */
export function oneBranch(n: number): number {
  let a!: number | null
  if (n > 0) a = null
  return a === null ? 7 : 8
}

export function silenced(n: number): number {
  let a: number | null
  if (n > 0) a = null
  // @ts-ignore
  return a === null ? 7 : 8
}

export function onlyNull(n: number): number {
  let a!: null
  return a === null ? 7 : 8
}

export function typeOf(n: number): number {
  let a!: string | null
  if (n > 0) a = null
  return typeof a === "undefined" ? 7 : 8
}

export function returned(n: number): number | null {
  let a!: number | null
  if (n > 0) a = 5
  return a
}

export function noDefault(n: number): number {
  let a!: number | null
  switch (n) {
    case 0: a = null; break
    case 1: a = 5; break
  }
  return a === null ? 7 : 8
}

export function breakBeforeWrite(n: number): number {
  let a!: number | null
  switch (n) {
    case 1:
      if (n > 0) break
      a = null
      break
    default: a = null
  }
  return a === null ? 7 : 8
}

export function scrutinee(n: number): number {
  let a!: number | null
  switch (a) {
    case 1: a = 5; break
    default: a = null
  }
  return a === null ? 7 : 8
}

export function handlerForgets(n: number): number {
  let a!: number | null
  try {
    if (n > 1) throw new Error("x")
    a = null
  } catch {}
  return a === null ? 7 : 8
}

export function handlerReads(n: number): number {
  let a!: number | null
  try {
    if (n > 1) throw new Error("x")
    a = null
  } catch {
    return a === null ? 7 : 8
  }
  return 3
}

export function finallyReads(n: number): number {
  let a!: number | null
  let r = 0
  try {
    if (n > 1) throw new Error("x")
    a = null
  } catch {
    a = null
  } finally {
    r = a === null ? 7 : 8
  }
  return r
}

export function inLoop(n: number): number {
  let a!: number | null
  for (let i = 0; i < n; i++) a = null
  return a === null ? 7 : 8
}

export function eachTurn(n: number): number {
  let last = 0
  for (let i = 0; i < 2; i++) {
    let a!: number | null
    if (i === 0) a = null
    last = a === null ? 7 : 8
  }
  return last
}

// The other ways to `undefined` where the type has only `null`. TypeScript names each, and a comment silences it.

export function emptyReturn(n: number): number | null {
  if (n > 0) return 5
  // @ts-ignore
  return
}

export function emptyReturnAtNull(n: number): null {
  // @ts-ignore
  return
}

export function emptyReturnAtNumber(n: number): number {
  if (n > 0) return 5
  // @ts-ignore
  return
}

const isNull = (a: number | null): number => (a === null ? 7 : 8)

export function leftOut(n: number): number {
  // @ts-ignore
  return isNull()
}

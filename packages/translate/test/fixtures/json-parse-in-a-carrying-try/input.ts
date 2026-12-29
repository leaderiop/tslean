// T-P6-394: `JSON.parse` in a `try` whose handler reads a local that the block assigns, so the block runs at the error type `ε × σ`.
interface P {
  readonly a: number
  readonly t: readonly string[]
}
export function cast(s: string): number {
  let n = 1
  try {
    n = 2
    n = JSON.parse(s) as number
  } catch {
    n += 7
  }
  return n
}
export function unknownValue(s: string): number {
  let n = 1
  try {
    n = 2
    const u: unknown = JSON.parse(s)
    n = typeof u === "number" ? 5 : 6
  } catch {
    n += 7
  }
  return n
}
export function record(s: string): number {
  let n = 1
  try {
    n = 2
    const p = JSON.parse(`{"a":${s},"t":["x"]}`) as P
    n = p.a + p.t.length
  } catch {
    n += 7
  }
  return n
}
export function twoLocals(s: string): string {
  let n = 1
  let t = "a"
  try {
    n = 2
    t = "b"
    n = JSON.parse(s) as number
    t = "c"
  } catch {
    n += 7
    t += "!"
  }
  return n > 8 ? t + "+" : t
}
type U = { readonly k: "a"; n: number } | { readonly k: "b"; readonly m: number }
export function fieldWrite(s: string): number {
  let u: U = s === "" ? { k: "b", m: 3 } : { k: "a", n: 1 }
  if (u.k === "b") return u.m
  try {
    u.n = 2
    u.n = JSON.parse(s) as number
  } catch {
    u.n += 7
  }
  return u.n
}
export function inLoop(s: string): number {
  let n = 0
  try {
    for (const each of ["1", s, "3"]) n += JSON.parse(each) as number
  } catch {
    n += 100
  }
  return n
}
export function loopAround(s: string): number {
  let n = 0
  for (const each of ["1", s, "3"]) {
    try {
      n += 10
      n += JSON.parse(each) as number
    } catch {
      n += 100
    }
  }
  return n
}
export function nested(s: string): number {
  let n = 0
  try {
    try {
      n = 1
      n = JSON.parse(s) as number
    } catch {
      n += 7
      n += JSON.parse(s + s) as number
    }
  } catch {
    n += 100
  }
  return n
}
/** The second call throws out of the function. */
export function fromTheHandler(s: string): number {
  let n = 0
  try {
    n = 1
    n = JSON.parse(s) as number
  } catch {
    n += JSON.parse(s) as number
  }
  return n
}
export function withFinally(s: string): number {
  let n = 0
  try {
    n = 1
    n = JSON.parse(s) as number
  } catch {
    n += 7
  } finally {
    n += 1000
  }
  return n
}
export function returnsEarly(s: string): number {
  let n = 0
  try {
    n = 1
    if ((JSON.parse(s) as number) > 3) return 50
  } catch {
    n += 7
  }
  return n
}
export function inABranch(s: string): number {
  let n = 0
  try {
    n = 1
    n = s === "" ? 4 : (JSON.parse(s) as number)
  } catch {
    n += 7
  }
  return n
}
/** The control: no local is carried. */
export function carriesNothing(s: string): number {
  try {
    return JSON.parse(s) as number
  } catch {
    return 7
  }
}
/** The control: a call that can fail in the model and passes no thrown value. */
export function anotherCall(s: string): number {
  let n = 0
  try {
    n = Math.max(n, s.length)
    n += JSON.parse(s) as number
  } catch {
    n += 7
  }
  return n
}

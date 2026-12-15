// T-P6-15: conditional types in the signature of a generic function, resolved at each instantiation by the checker.
type Part = "hour" | "minute"

function clock<T extends Part>(part: T, hour: T extends "hour" ? 12 | 24 : undefined): number {
  if (hour === 12) return 12
  return part === "hour" ? 24 : 0
}

export function hourOf(): number {
  return clock("hour", 24)
}

export function minuteOf(): number {
  return clock("minute", undefined)
}

export function eitherOf(part: Part, hour: 12 | 24 | undefined): number {
  return clock(part, hour)
}

/** Deferred: the inner call's check type is the caller's own type parameter `U`. */
function pick<T>(x: T, flag: T extends string ? true : false): number {
  return flag ? 1 : 0
}
function relay<U>(u: U, flag: U extends string ? true : false): number {
  return pick(u, flag)
}
export function relayed(): number {
  return relay("a", true)
}

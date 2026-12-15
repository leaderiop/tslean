// T-P6-15: conditional types the checker leaves deferred, or resolves only at the instance's call sites.
type HourOf<T> = T extends "hour" ? 12 | 24 : undefined
type Minute<T> = T extends "minute" ? 60 : undefined

/** An aliased conditional parameter resolves at the call site; the same alias in the body is the same checker type. */
function aliased<T extends "hour" | "minute">(part: T, hour: HourOf<T>): number {
  const again: HourOf<T> = hour
  return again === undefined ? 0 : again
}
export function aliasedHour(): number {
  return aliased("hour", 12)
}

/** A conditional written in the body (not in the signature) stays deferred on `T`: refused, naming it. */
function local<T extends "hour" | "minute">(part: T, hour: HourOf<T>): number {
  const minutes: T extends "minute" ? 60 : undefined = undefined as T extends "minute" ? 60 : undefined
  return minutes === undefined ? 1 : 2
}
export function localHour(): number {
  return local("hour", 24)
}

/** An aliased conditional in the body that no signature type holds: refused, naming the alias and `T`. */
function aliasedLocal<T extends "hour" | "minute">(part: T): number {
  const minutes: Minute<T> = undefined as Minute<T>
  return minutes === undefined ? 1 : 2
}
export function aliasedLocalMinute(): number {
  return aliasedLocal("minute")
}

/** Two call sites whose type arguments map to one instance (`num`) but whose conditionals resolve differently. */
function select<T extends number>(x: T, y: T extends 1 | 2 ? string : boolean): number {
  return x
}
export function selectLow(a: 1 | 2): number {
  return select(a, "low")
}
export function selectHigh(b: 3 | 4): number {
  return select(b, true)
}

/** `infer` in the extends clause, in a parameter: the checker binds `E` at the call. */
function sizeOf<T>(xs: T, first: T extends readonly (infer E)[] ? E : undefined): number {
  return first === undefined ? 0 : 1
}
export function sizeOfNumbers(xs: readonly number[]): number {
  return sizeOf(xs, 1)
}

/** A conditional result, through its alias (the body's cast names the same checker type). */
type Code<T> = T extends "a" ? 1 : 2
function code<T extends "a" | "b">(t: T): Code<T> {
  return (t === "a" ? 1 : 2) as Code<T>
}
export function codeOfA(): number {
  return code("a")
}

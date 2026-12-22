// T-P6-60 (H-18 option (a)): `new Date()` and `Date.now()` are reads of the host clock, each one fresh value of the run.
// Admitted wherever one place of the program is evaluated at most once per activation; refused elsewhere (TSL-E214).

export function now(): number {
  return Date.now()
}
export function today(): Date {
  return new Date()
}
// `new` without an argument list is `new Date()`.
export function bare(): number {
  return (new Date).getTime()
}
export function elapsed(): number {
  return Date.now() - Date.now()
}
export function branch(t: number | undefined): number {
  if (t === undefined) return Date.now()
  return t > 0 ? t : now()
}
export function defaulted(t: number = Date.now()): number {
  return t
}
// tempo's `date()`: a falsy input reads the clock (`fixtures/generality/tempo@e80e7f2/src/date.ts`).
export function date(input?: Date | string | null): Date {
  if (!input) input = new Date()
  if (input instanceof Date) return new Date(input)
  return new Date(input)
}
export function sameDay(a?: Date | string | null, b?: Date | string | null): boolean {
  return date(a).getDate() === date(b).getDate()
}
// Evaluated once: the iterable, a `for` initialiser, a `switch` discriminant, a recursive call (each activation reads anew).
export function iterable(): number {
  let s = 0
  for (const x of [Date.now(), 1]) s = s + x
  return s
}
export function initialiser(n: number): number {
  let s = 0
  for (let i = now(); i < n; i = i + 1) s = s + 1
  return s
}
export function recursive(n: number): number {
  return n <= 0 ? Date.now() : recursive(n - 1)
}
// A field initialiser runs once per construction: each `new Job()` is a call of a constructor that reads the clock.
export class Job {
  readonly started: number = Date.now()
  age(): number {
    return Date.now() - this.started
  }
}
export function construct(): number {
  const first = new Job()
  const second = new Job()
  return first.started - second.started
}
export function shapes(t: number | undefined, xs: readonly number[]): number {
  let u = t
  u ??= Date.now()
  const [a, b] = [Date.now(), now()]
  const r = { at: Date.now(), xs }
  return u + a + b + r.at + (xs[now()] ?? Date.now())
}
export async function later(): Promise<number> {
  return Date.now()
}

// Refused: one place, many reads.
export function inForOf(xs: readonly number[]): number {
  let s = 0
  for (const x of xs) s = s + x + Date.now()
  return s
}
export function inWhile(until: number): number {
  let n = 0
  while (Date.now() < until) n = n + 1
  return n
}
export function inUpdate(n: number): number {
  let s = 0
  for (let i = 0; i < n; i = i + now()) s = s + 1
  return s
}
export function inBody(n: number): number {
  let s = 0
  for (let i = 0; i < n; i = i + 1) {
    if (i > 2) s = s + now()
  }
  return s
}
export function inCallback(xs: readonly number[]): readonly number[] {
  return xs.map((x) => x + Date.now())
}
export function inCallbackCall(xs: readonly number[]): readonly number[] {
  return xs.map((x) => x + now())
}
export function apply(f: () => number): number {
  return f()
}
export function asValue(): number {
  return apply(now)
}
export function builtinAsValue(): number {
  return apply(Date.now)
}
export function constructInLoop(n: number): number {
  let s = 0
  for (let i = 0; i < n; i = i + 1) s = s + new Job().started
  return s
}
// Refused: the first read is one fresh value, a later one is not (every read is judged, not the first alone).
export function onceThenLoop(xs: readonly number[]): number {
  let s = Date.now()
  for (const x of xs) s = s + x * Date.now()
  return s
}
export function onceThenCallback(xs: readonly number[]): readonly number[] {
  const start = Date.now()
  return xs.map((x) => start - x * Date.now())
}
// Refused: a callee the checker does not name (an element access) has no lowering.
export function computed(): number {
  return Date["now"]()
}
// Refused, never an opaque external: a call no form accepts.
export function extraArgument(): number {
  // @ts-expect-error -- `Date.now` takes no argument
  return Date.now(1)
}
// Refused: the module's load reads the clock.
export const STARTED: number = Date.now()
export const STARTED_BY_CALL: number = elapsed()
export function sinceStart(t: number): number {
  return t - STARTED
}
// Refused: a caller of a refused reader (TSL-E217).
export function callsRefused(xs: readonly number[]): number {
  return inForOf(xs)
}

// A user's own `Date` reads no clock.
export function shadowed(): number {
  const Date = { now: 5 }
  return Date.now
}

// T-P6-60 (H-18 option (a)): the clock-reading functions `packages/translate/test/clock-reads.test.ts` runs in Node, under
// a clock whose reads are a given list, and in Lean, under the clock that gives the same reads at their positions.

export function now(): number {
  return Date.now()
}
export function today(): number {
  return new Date().getTime()
}
export function elapsed(): number {
  return Date.now() - Date.now()
}
export function weigh(a: number, b: number): number {
  return a * 10 + b
}
// The arguments are evaluated left to right, before the callee's own read.
export function plusNow(a: number, b: number): number {
  return a * 100 + b * 10 + Date.now()
}
export function order(): number {
  return plusNow(now(), Date.now())
}
export function branch(t: number | undefined): number {
  if (t === undefined) return Date.now()
  return t > 0 ? t : weigh(now(), now())
}
export function short(a: boolean): boolean {
  return a && Date.now() > 5
}
export function recursive(n: number): number {
  return n <= 0 ? Date.now() : Date.now() * 10 + recursive(n - 1)
}
export function stamped(n: number): number {
  let t = Date.now()
  try {
    if (n > 0) throw "late"
    t = t + now()
  } catch (e) {
    t = t * 2 + Date.now()
  }
  return t
}
// A `Date` built from a read is a fresh cell: its setter writes only it.
export function shifted(): number {
  const d = new Date()
  d.setUTCHours(0)
  return d.getTime()
}

// tempo's shape (`fixtures/generality/tempo@e80e7f2/src/{date,sameDay}.ts`): a falsy input reads the clock.
export function date(input?: Date | null): Date {
  if (!input) {
    input = new Date()
  }
  return new Date(input)
}
export function sameDay(a?: Date | null, b?: Date | null): boolean {
  const x = date(a)
  const y = date(b)
  return x.getDate() === y.getDate() && x.getMonth() === y.getMonth() && x.getFullYear() === y.getFullYear()
}
export function sameDayNow(): boolean {
  return sameDay(null, null)
}

// No clock: no clock parameter.
export function pure(n: number): number {
  return weigh(n, n)
}

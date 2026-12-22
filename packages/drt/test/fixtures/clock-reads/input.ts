// T-P6-60 (H-18): functions some of whose inputs reach a read of the host clock. The DRT compares the others.

// tempo's `date()` on numbers: an absent input is the current time.
export function orNow(t: number | undefined): number {
  return t === undefined ? Date.now() : t
}
export function dayOf(t?: number): number {
  const d = t === undefined ? new Date() : new Date(t)
  return d.getUTCDate()
}
// Through a callee.
export function atLeast(t: number | undefined, floor: number): boolean {
  return orNow(t) >= floor
}
// Reads the clock and then throws: nothing of the run is comparable.
export function late(strict: boolean): number {
  if (!strict) return 0
  if (Date.now() > 0) throw "late"
  return 1
}
// Every run reads it.
export function age(born: number): number {
  return Date.now() - born
}
// No clock.
export function double(n: number): number {
  return n * 2
}

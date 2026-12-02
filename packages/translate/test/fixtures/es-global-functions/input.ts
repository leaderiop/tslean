// T-P6-18: the ES global functions and the primitive conversions, translated and run on the Lean model against Node.
type Mode = "a" | "b"

export function parseDecimal(s: string): number {
  return parseInt(s)
}

export function parseRadix(s: string, radix: number): number {
  return parseInt(s, radix)
}

export function parseFloating(s: string): number {
  return parseFloat(s)
}

export function isNotANumber(x: number): boolean {
  return isNaN(x)
}

export function isFiniteNumber(x: number): boolean {
  return isFinite(x)
}

export function showNumber(n: number): string {
  return String(n)
}

export function showString(s: string): string {
  return String(s)
}

export function showFlag(b: boolean): string {
  return String(b)
}

export function showMode(m: Mode): string {
  return String(m)
}

export function readNumber(s: string): number {
  return Number(s)
}

export function readFlag(b: boolean): number {
  return Number(b)
}

export function sameNumber(n: number): number {
  return Number(n)
}

export function truthyNumber(n: number): boolean {
  return Boolean(n)
}

export function truthyString(s: string): boolean {
  return Boolean(s)
}

export function truthyFlag(b: boolean): boolean {
  return Boolean(b)
}

/** The shape of compare-versions' `tryParse`: a decimal segment, or the segment itself when it is not one. */
export function segmentValue(v: string): number {
  const n = parseInt(v, 10)
  return isNaN(n) ? -1 : n
}

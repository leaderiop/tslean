// T-P6-18: the ES global functions and the primitive conversions called without `new`.
type Mode = "a" | "b"
interface Box {
  readonly n: number
}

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

export function tryParse(v: string): number | string {
  const n = parseInt(v, 10)
  return isNaN(n) ? v : n
}

export function showBox(b: Box): string {
  return String(b)
}

export function readBox(b: Box): number {
  return Number(b)
}

export function showOptional(n: number | undefined): string {
  return String(n)
}

export function shadowed(s: string): number {
  const parseInt = (t: string): number => t.length
  return parseInt(s)
}

export function encoded(s: string): string {
  return encodeURIComponent(s)
}

export function showEither(v: string | number): string {
  return String(v)
}

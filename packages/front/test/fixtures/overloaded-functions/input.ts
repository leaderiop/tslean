// T-P6-85: overload sets lowered from their implementation. Every call signature states what the implementation signature
// states: its result type, and arguments the implementation takes. The functions run in Node beside the emitted Lean
// (`packages/translate/test/overloaded-functions.test.ts`).

export type DateInput = Date | string
export type MaybeDateInput = DateInput | null

function toDate(x?: MaybeDateInput): Date {
  if (!x) return new Date(0)
  if (x instanceof Date) return new Date(x.getTime())
  return new Date(x.length * 86_400_000)
}

/** The shape of tempo's `sameDay`. */
export function sameDay(a: DateInput, b?: MaybeDateInput): boolean
export function sameDay(a: MaybeDateInput, b: DateInput): boolean
export function sameDay(a: MaybeDateInput, b?: MaybeDateInput): boolean {
  const left = toDate(a)
  const right = toDate(b)
  return left.getUTCDate() === right.getUTCDate() && left.getUTCMonth() === right.getUTCMonth() && left.getUTCFullYear() === right.getUTCFullYear()
}

export type Rounding = "trunc" | "floor"

function round(x: number, method: Rounding = "trunc"): number {
  return method === "floor" ? Math.floor(x) : Math.trunc(x)
}

/** The shape of tempo's `diffDays`: an omitted optional argument is `undefined` in the body. */
export function diffDays(a: DateInput, b?: MaybeDateInput, method?: Rounding): number
export function diffDays(a: MaybeDateInput, b: DateInput, method?: Rounding): number
export function diffDays(a: MaybeDateInput, b?: MaybeDateInput, method?: Rounding): number {
  return round((toDate(a).getTime() - toDate(b).getTime()) / 86_400_000, method)
}

/** One primitive member of the implementation's union per overload. */
export function size(x: string): number
export function size(x: number): number
export function size(x: string | number): number {
  return typeof x === "string" ? x.length : x
}

/** Overloads with fewer parameters than the implementation: what they omit is `undefined`. */
export function arity(a: number): string
export function arity(a: number, b: number): string
export function arity(a: number, b?: number, c?: number | null): string {
  if (b === undefined) return c === undefined ? "one" : "one and a third"
  return c === undefined ? `two ${b}` : "three"
}

export interface Circle {
  readonly kind: "circle"
  readonly r: number
}
export interface Square {
  readonly kind: "square"
  readonly side: number
}

/** A record member of the implementation's union per overload. */
export function area(shape: Circle): number
export function area(shape: Square): number
export function area(shape: Circle | Square): number {
  return shape.kind === "circle" ? shape.r * shape.r * 3 : shape.side * shape.side
}

/** One call signature, the implementation's own: the function is also a value. */
export function twice(x: number): number
export function twice(x: number): number {
  return x * 2
}

/** The set calls itself, by an overload. */
export function countdown(n: number): number
export function countdown(n: number, steps: number): number
export function countdown(n: number, steps?: number): number {
  const taken = steps ?? 0
  if (n > 0 && n < 100) return countdown(n - 1, taken + 1)
  return taken
}

/** A literal overload of a wider parameter. */
export function flag(on: true): string
export function flag(on: false): string
export function flag(on: boolean): string {
  return on ? "on" : "off"
}

/** A literal parameter of an overload, assignable to the implementation's `string`. */
export function label(x: "id" | "name"): string
export function label(x: string, suffix: string): string
export function label(x: string, suffix?: string): string {
  return suffix === undefined ? x : x + suffix
}

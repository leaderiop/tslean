// T-P6-93: overload sets that stay refused although their implementation is read from its own signature. TypeScript accepts
// every one of them.

/** One call signature, whose parameter type is not the implementation's: `x` takes `undefined` as well. */
export function singleRequired(x: string): number
export function singleRequired(x: string = "abc"): number {
  return x.length
}
export function singleOther(x?: string): number
export function singleOther(x: string | number = "abc"): number {
  return typeof x === "string" ? x.length : x
}
export function singlePattern(p: readonly [number, number]): number
export function singlePattern([a, b]: readonly [number, number | string]): number {
  return typeof b === "string" ? a : a + b
}
export function singleInferred(x: number): 1 | 2
export function singleInferred(x: number) {
  return x
}

/** The inferred result is not what the overloads say. */
export function inferredLies(x: string): string
export function inferredLies(x: number): number
export function inferredLies(x: string | number) {
  return typeof x === "string" ? x.length : "a".concat("b")
}
export function inferredLiteral(x: string): { a: number }
export function inferredLiteral(x: number): { a: number }
export function inferredLiteral(x: string | number) {
  return { a: typeof x === "string" ? 0 : x }
}
type Kind = "text" | "count"
export function inferredAlias(x: string): Kind
export function inferredAlias(x: number): Kind
export function inferredAlias(x: string | number) {
  return typeof x === "string" ? "text" : "count"
}

/** An argument the parameter does not take. */
export function untyped(x: any): number
export function untyped(x: string, y: number): number
export function untyped(x: string = "abc", y = 1): number {
  return x.length + y
}
export function untypedPattern(p: any): number
export function untypedPattern(p: readonly [number, number], y: number): number
export function untypedPattern([a, b]: readonly [number, number], y = 1): number {
  return a + b + y
}

/** The parameter without a default takes no `undefined`. */
export function omitted(x?: number): number
export function omitted(x: number, y: unknown): number
export function omitted(x: number = 1, y?: unknown): number {
  return typeof y === "string" ? y.length : x
}

/** The set is accounted for; the implementation has a form that is refused in any function. */
export function unknownDefault(x: unknown): number
export function unknownDefault(x: unknown, y: number): number
export function unknownDefault(x: unknown = 1, y = 1): number {
  return typeof x === "number" ? x : y
}
interface Opt {
  readonly a?: number
}
export function nestedDefault(p: Opt): number
export function nestedDefault(p: Opt, y: number): number
export function nestedDefault({ a = 1 }: Opt, y = 1): number {
  return a + y
}

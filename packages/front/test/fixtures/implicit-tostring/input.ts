// T-P0-51: implicit ToString (a template literal, string `+`, string `+=`) of
// a non-primitive operand runs ToPrimitive on an object (ECMA-262 §7.1.17,
// §7.1.1): its `toString` / `valueOf`, which the model does not run. Refused
// with TSL-E219, located at the operand. (A data type that declares its own
// `toString` is refused earlier, TSL-E310.)
import { Option } from "effect"

type P = { n: number }
type Shape = { kind: "a"; n: number } | { kind: "b"; s: string }
type Name = string
type MaybeName = Name | undefined
enum Color { Red = "red", Blue = "blue" }

// Refused: one per operand kind.
export const tmplRecord = (p: P): string => `${p}`
export const tmplRecordInfix = (p: P): string => `a${p}b`
export const plusRecord = (p: P): string => "x" + p
export const plusRecordLeft = (p: P): string => p + "x"
export const plusArray = (xs: number[]): string => "x" + xs
export const tmplArray = (xs: readonly string[]): string => `${xs}`
export const tmplTuple = (t: [number, string]): string => `${t}`
export const tmplMap = (m: Map<string, number>): string => `${m}`
export const tmplSet = (s: Set<number>): string => `${s}`
export const tmplFn = (f: (n: number) => number): string => `${f}`
export const tmplUnion = (u: Shape): string => `${u}`
export const tmplOptionRecord = (p: P | undefined): string => `${p}`
export const tmplLib = (o: Option.Option<number>): string => `${o}`
export const plusOptionArray = (xs: number[] | null): string => "x" + xs
export function plusAssignRecord(p: P): string {
  let s = "x"
  s += p
  return s
}

// Admitted: primitive operands.
export const tmplNum = (n: number): string => `${n}`
export const tmplStr = (s: string): string => `a${s}b`
export const tmplBool = (b: boolean): string => `${b}`
export const tmplBig = (b: bigint): string => `${b}`
export const plusNum = (n: number): string => "x" + n
export const plusLit = (): string => "x" + 1
export const plusStrs = (a: string, b: string): string => a + b
export const tmplOptionNum = (n: number | undefined): string => `${n}`
export const plusOptionStr = (s: string | null): string => "x" + s
export const tmplAlias = (s: Name): string => `${s}`
export const tmplOptionAlias = (s: MaybeName): string => `${s}`
export const tmplEnum = (c: Color): string => `${c}`
export const tmplField = (p: P): string => `${p.n}`
export const plusNull = (): string => "x" + null
export const tmplUndef = (): string => `${undefined}`
export const tmplUndefParam = (u: undefined): string => `a${u}`
export function plusAssignNum(n: number): string {
  let s = "x"
  s += n
  return s
}

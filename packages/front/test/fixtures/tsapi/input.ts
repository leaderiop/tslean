import { renamed } from "./reexport-a.ts"
import { origin as direct } from "./reexport-b.ts"

export const viaChain = renamed(1)
export const viaImport = direct(2)

export const stringLiteral = "a"
export const numberLiteral = 42
export const bigintLiteral = 7n
export const booleanLiteral = true
export const unionValue: "a" | "b" = "a" as "a" | "b"
export const tupleValue: [number, string?, ...boolean[]] = [1]
export const arrayValue: number[] = [1]
export const recordValue: Record<string, number> = {}
export const indexed: { [k: string]: number } = {}
export const optionalHolder: { a?: number } = {}
export const anyValue: any = 1

// T-CHK-03: a type's own and alias symbols, a lossy string literal, an intersection.
export interface Box {
  n: number
}
export type Tag = "x" | "y"
export const boxed: Box = { n: 1 }
export const taggedUnion: Tag = "x" as Tag
export const loneSurrogate = "\uD801"
export const intersected: { a: number } & { b: string } = { a: 1, b: "s" }

export function restFn(...xs: number[]): void {
  void xs
}
export function plainFn(a: number): void {
  void a
}

export var varBinding = 1
export let letBinding = 2
export const constBinding = 3

export const callResult = restFn(1, 2)

export let strBinding: string = "s"
export const accessors = {
  get readWrite(): number {
    return 1
  },
  set readWrite(value: number) {
    void value
  },
}

// T-CHK-03 (review R1): an unresolved import is an `error` type, not a usable one.
// @ts-ignore -- deliberately unresolved
export declare const gone: NotDeclaredAnywhere
// @ts-ignore -- `intrinsic` is compiler-provided only inside the lib
export type Intr = intrinsic
export declare const intr: Intr

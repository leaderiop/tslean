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

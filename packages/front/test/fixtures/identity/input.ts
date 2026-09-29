// T-P0-30: R-Identity (spec 007 §5) at the lowering: `===`/`!==` compare
// primitive-typed operands only.

export interface Point {
  readonly x: number
  readonly y: number
}

export interface Chain {
  readonly name: string
  readonly next: ReadonlyArray<Chain>
}

export type Mode = "a" | "b"
export type UserId = string

export const sameRecord = (p: Point, q: Point): boolean => p === q
export const differentRecord = (p: Point, q: Point): boolean => p !== q
export const sameRecursive = (a: Chain, b: Chain): boolean => a === b
export const sameArray = (xs: number[], ys: number[]): boolean => xs === ys
export const optionalArrays = (xs: ReadonlyArray<number> | undefined, ys: ReadonlyArray<number> | undefined): boolean => xs === ys
export const optionalRecord = (p: Point | undefined, q: Point): boolean => p === q
export const someIdentity = (seen: ReadonlyArray<Chain>, c: Chain): boolean => seen.some((r) => r === c)

export const sameNumber = (a: number, b: number): boolean => a === b
export const sameString = (a: string, b: string): boolean => a !== b
export const sameMode = (a: Mode, b: Mode): boolean => a === b
export const sameUser = (a: UserId, b: UserId): boolean => a === b
export const isMissing = (p: Point | undefined): boolean => p === undefined
export const hasNext = (p: Point | null): boolean => p !== null
export const sameName = (a: Chain, b: Chain): boolean => a.name === b.name

/** A panic of the checker on a type-declaration read refuses that declaration, not the project (T-CHK-13, C09.37). */
export interface P {
  readonly a: number | null
}

export type U = P | string

export interface Q {
  readonly n: number
}

export const f = (x: number): number => x + 1

export const useP = (p: P): number => (p.a === null ? 0 : p.a)

export type Shape = { readonly _tag: "sq"; readonly s: number } | { readonly _tag: "ci"; readonly r: number }

export const area = (s: Shape): number => (s._tag === "sq" ? s.s : s.r)

/** R-Identity, safe variants: `===` on primitive fields, membership by primitive key. */

export interface Point {
  readonly n: number
}

export interface Rec {
  readonly id: string
}

export const sameN = (a: Point, b: Point): boolean => a.n === b.n

export const distinctIds = (a: Rec, b: Rec): number => new Set([a.id, b.id]).size

export const containsId = (xs: ReadonlyArray<Rec>, r: Rec): boolean => xs.map((x) => x.id).includes(r.id)

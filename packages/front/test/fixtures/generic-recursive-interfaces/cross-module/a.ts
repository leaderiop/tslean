// T-P0-31 review: a module that uses b.ts's recursive generic. A declaration of `Chain<number>` of its own would be a
// second record of one instantiation (`t:…/a.ts#Chain__num` beside `t:…/b.ts#Chain__num`), and a value crossing the
// module boundary would change type: each mention of the instantiation here is refused (TSL-E118), never declared.
import { head, mk, type Chain } from "./b.ts"

export const useHead = (c: Chain<number>): number => head(c)

export const roundtrip = (n: number): number => head(mk(n))

export const passThrough = (n: number): Chain<number> => mk(n)

// A recursive generic of this module still maps by named instantiation here.
export interface Own<T> {
  readonly value: T
  readonly rest: Own<T> | undefined
}

export const ownValue = (o: Own<number>): number => o.value

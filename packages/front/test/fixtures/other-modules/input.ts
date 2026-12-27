import type { ByNamespace, InPlace, OfValue } from "./holders.ts"
import type { Holds, Made } from "./of-values.ts"
import type { RingA, RingOdd, RingUnion } from "./ring-a.ts"
import type Chained from "./types.ts"
import { back, type Own } from "./back.ts"
import type { Also, Flat, HoldsFlat, Left, Odd, OddShape, Plain, Shape, Tree as Renamed } from "./types.ts"
export const renamed = (t: Renamed): number => t.n
export const byDefault = (c: Chained): number => c.n
export const byNamespace = (h: ByNamespace): number => h.tree.n
export const inPlace = (h: InPlace): Shape => h.shape
export const ofValue = (h: OfValue): number => h.kids.length
export const underNil = (s: Shape | undefined): boolean => s === undefined || s.kind === "dot"
export const group = (s: Extract<Shape, { readonly kind: "group" }>): number => s.of.length
export const odd = (o: Odd): number => o.next === null ? 0 : 1
export const oddUnderNil = (o: OddShape | null): number => o === null ? 0 : 1
export const ring = (a: RingA): number => a.n
export const dot = (s: Extract<Shape, { readonly kind: "dot" }>): string => s.kind
export const written = (kids: readonly Renamed[]) => ({ n: 1, kids })
export const writtenUnion = (s: { readonly side: "l"; readonly in: Left | null } | { readonly side: "r"; readonly in: Left | null }): string => s.side
type Mine = Shape
type MineOrNil = Shape | null
export const mine = (s: Mine, t: MineOrNil): boolean => t === null || s.kind === t.kind
export interface Depth { readonly d: number; readonly in: readonly Depth[] }
export const ownDepth = (d: Depth): number => d.d + d.in.length
export const viaBack = (o: Own): number => back(o.n)
export const plain = (p: Plain): number => p.n
export const also = (a: Extract<Also, { readonly kind: "dot" }>): number => a.at.x
export const ringUnion = (r: RingUnion): string => r.k
export const ringOdd = (r: RingOdd): number => r.b === null ? 0 : 1
export const ofMade = (m: Made): number => m.seed.kids.length
export const ofHolds = (h: Holds): number => h.made.kids.length
export const leftL = (s: { readonly side: "l"; readonly in: Left | null }): string => s.side
export interface MineDot { readonly z: number }
export const dotOfMine = (d: MineDot): number => d.z
export const flatA = (f: Extract<Flat, { readonly k: "a" }>, h: HoldsFlat): number => f.x

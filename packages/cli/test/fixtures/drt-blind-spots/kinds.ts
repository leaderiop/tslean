/* A value of another kind than the model takes it for (T-P6-843): TypeScript gives a record type to a function, a list or a text with its fields. The entries of the
 * report keep the first eight from a divergence, `truth` is refused as `kinds.node.ts` has it, and the others need neither. */
export interface HasId { readonly id: number }
export interface Sized { readonly length: number }
export type Shape = { readonly _tag: "A"; readonly n: number } | { readonly _tag: "B"; readonly s: string }
export type Dict = { readonly [key: string]: number }
const isList = (v: unknown): boolean => Array.isArray(v)
export const kind = (o: HasId): string => typeof o
export const list = (o: HasId): boolean => Array.isArray(o)
export const inside = (os: readonly HasId[]): boolean => os.some((o) => Array.isArray(o))
export const shape = (o: Shape): string => typeof o
export const dictionary = (d: Dict): boolean => Array.isArray(d)
export const given = (d: Dict): boolean => isList(d)
export const through = (o: HasId): boolean => list(o)
export const flat = (o: HasId): number => [o].flat().length
export const truth = (_o: Sized): number => 1
export const size = (o: Sized): number => o.length
export const id = (o: HasId): number => o.id
export const same = (o: HasId): HasId => o
export const held = (o: HasId, n: number): { readonly of: readonly HasId[]; readonly n: number } => ({ of: [o, { id: n }], n })
export const copied = (o: HasId): HasId => ({ id: o.id })
export const isThere = (o: HasId | undefined): boolean => o !== undefined
export const sum = (os: readonly HasId[]): number => os.reduce((n, o) => n + o.id, 0)
export const sent = (d: Dict): Dict => d

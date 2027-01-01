// T-P6-811: members of a data type that are no field of a record (one that runs code when it is read, one private to a class, one keyed by a symbol), behind
// an intersection, a mapped type and a union with a tag, and the plain members beside them.

export class Counter { get x(): number { return 1 } }
export class Hidden { readonly w: number = 1; #p: number = 2; read(): number { return this.#p } }
declare const key: unique symbol
export interface Keyed { readonly [key]: number; readonly w: number }
export interface Plain { readonly w: number }
export type Shown = { readonly k: "shown"; get x(): number } | { readonly k: "gone" }
export const both = (o: Counter & { readonly z: number }): number => o.z
export const mapped = (o: Readonly<Counter> & { readonly z: number }): number => o.z
export const hidden = (o: Hidden & { readonly z: number }): number => o.z
export const keyed = (o: Keyed & { readonly z: number }): number => o.z
export const plain = (o: Plain & { readonly z: number }): number => o.w + o.z
export const tagged = (s: Shown): string => s.k
// T-P6-813: the class leaves its getter out of the record, and the read of it, which a lost read must not accept, is refused.
export class Twice { readonly k = "twice"; readonly v: number = 1; get x(): number { return 2 } }
export const asked = (o: Twice | { readonly k: "gone"; readonly x: number }): number => o.x
export const beside = (o: Twice | { readonly k: "gone"; readonly w: number }): number => (o.k === "twice" ? o.v : o.w)

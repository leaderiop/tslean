// Members of unions that only other modules have: two aliases, and an interface, which has a record of its own everywhere.
export type Part = { readonly k: "part"; readonly n: number }
export interface Named { readonly k: "named"; readonly n: number }
export type Held = { readonly one: Part; readonly many: readonly Part[]; readonly named: Named }
export function part(n: number): Part { return { k: "part", n } }
export function named(n: number): Named { return { k: "named", n } }
export function parts(n: number): readonly Part[] { return [part(n), { k: "part", n: 2 }] }
export function maybe(n: number): Part | undefined { return n > 1 ? part(n) : undefined }
export function ofPart(x: Part): number { return x.k.length + x.n }
export function ofNamed(x: Named): number { return x.k.length + x.n }
export function ofHeld(x: Held): number { return ofPart(x.one) + x.many.length + ofNamed(x.named) }

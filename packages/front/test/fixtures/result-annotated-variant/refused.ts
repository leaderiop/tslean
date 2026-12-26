// A union the collection refuses has no variants: its member is at a record of its own.
type R = { readonly k: "r"; readonly n: number }
type Bad = R | { readonly k: "bad"; readonly again: ReadonlyMap<string, Bad> }
export function kept(x: R): R { return x }
type Shaped = { readonly at: { readonly k: "r"; readonly n: number } }
export function shaped(x: Shaped): R { return x.at }
export function bad(x: Bad): string { return x.k }

// A member with an accessor is refused where its values are, whatever its union is.
type Got = { readonly k: "g"; get now(): number }
type Gets = Got | { readonly k: "h" }
export function got(x: Got): number { return x.now }
export function lone(x: { readonly n: number; get now(): number }): number { return x.n }

// No declaration names the member, so the first to read it is a function, after its union is refused.
interface Cell<T> { readonly k: "cell"; readonly v: T }
type Cells = Cell<number> | { readonly k: "none"; readonly why: symbol }
interface HoldsCells { readonly cells: Cells }
export function cell(x: Cell<number>): number { return x.v }
export function cells(x: Cells): string { return x.k }

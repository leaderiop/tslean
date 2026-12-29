// T-P6-592: type predicates whose bodies prove them by a member, by a `typeof`, by a literal and by a truth, one that does not, and a function
// value that has its predicate by its type alone, or is handed on.

export type Item = { readonly k: "item"; readonly tag: string }
export type Gap = { readonly k: "gap" }
export const byMember = (s: Item | Gap): s is Item => s.k === "item"
export const byKind = (x: unknown): x is string => typeof x === "string"
export const byValue = (x: string | undefined): x is string => x !== undefined
export const byTruth = (s: Item | null): s is Item => !!s
export function byThrow(s: Item | Gap): asserts s is Item {
  if (s.k !== "item") throw new Error("no")
}
export const unproved = (s: Item | Gap): s is Item => s.k.length > 3
const same = byMember
export const direct = (s: Item | Gap): string => (same(s) ? s.tag : "")
export const asked = (s: Item | Gap, p: (s: Item | Gap) => s is Item): string => (p(s) ? s.tag : "")
export const handed = (xs: readonly (Item | Gap)[], p: (s: Item | Gap) => s is Item): number => xs.filter(p).length
type Asks = (s: Item | Gap) => s is Item
interface Kept { readonly n: number | undefined; readonly pair: readonly [number, Asks]; readonly by: ReadonlyMap<string, number>; readonly all: Readonly<Record<string, number>>; readonly give: () => number; readonly both: { readonly a: number } & { readonly b: number } }
export const given = (g: (k: Kept) => number, k: Kept): number => g(k)
export const literal = (g: (k: { readonly is: Asks; readonly l: readonly Asks[] }) => number, is: Asks): number => g({ is, l: [is, byMember] })
export const wider = (xs: readonly (Item | Gap)[]): boolean => xs.every<Item | Gap>(byMember)
export const each = (xs: readonly { readonly is: Asks }[], g: (o: { readonly is: Asks }) => number): readonly number[] => xs.map(g)
function use<X>(g: (o: X) => number, o: X): number { return g(o) }
export const generic = (g: (o: number) => number): number => use(g, 1)

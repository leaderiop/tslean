/** T-P6-396: what `new Map` is given lands at the entries of the map it builds, and is converted there. */
interface A { readonly n?: number; readonly z: number }
interface B { readonly n?: number; readonly z: number }
type Absent = { readonly n?: number }
type Present = { readonly n?: number | undefined }
interface Wide { readonly z: number; readonly s?: string }
interface Narrow { readonly z: number }
type U = { readonly k: "a"; readonly z: number } | { readonly k: "b"; readonly s: string }
interface VA { readonly k: "a"; readonly z: number }
type Name = "a" | "b"

const as = (z: number): readonly (readonly [string, A])[] => [["a", { z }], ["b", { n: 3, z }], ["a", { n: 4, z }]]
export function entries(z: number): number { const m = new Map<string, B>(as(z)); return m.size * 100 + (m.get("a")?.n ?? 50) + (m.get("b")?.z ?? 70) }
export function copy(z: number): number { const from: ReadonlyMap<string, A> = new Map(as(z)); const m = new Map<string, B>(from); return m.size * 100 + (m.get("a")?.n ?? 50) + (m.get("b")?.z ?? 70) }
export function numberKeys(z: number): number { const from: readonly (readonly [number, A])[] = [[1, { z }], [2, { n: 5, z }]]; const m = new Map<number, B>(from); return (m.get(1)?.n ?? 50) + (m.get(2)?.n ?? 60) }
export function booleanKeys(z: number): number { const from: ReadonlyMap<boolean, A> = new Map<boolean, A>([[true, { z }]]); return new Map<boolean, B>(from).get(z > 1)?.z ?? 90 }
export function present(z: number): number { const from: readonly (readonly [string, Absent])[] = [["a", { n: z }], ["b", {}]]; const m = new Map<string, Present>(from); return (m.get("a")?.n ?? 50) + (m.get("b")?.n ?? 60) }
export function wider(z: number): boolean { const from: readonly (readonly [string, Narrow])[] = [["a", { z }]]; return new Map<string, Wide>(from).get("a")?.s === undefined }
export function variant(z: number): number { const from: readonly (readonly [string, VA])[] = [["a", { k: "a", z }]]; const u = new Map<string, U>(from).get("a"); return u !== undefined && u.k === "a" ? u.z : 90 }
export function variantCopy(z: number): number { const from: ReadonlyMap<string, VA> = new Map([["a", { k: "a", z }]]); const u = new Map<string, U>(from).get("a"); return u !== undefined && u.k === "a" ? u.z : 90 }
export function nil(z: number): number { const from: readonly (readonly [string, number])[] = [["a", z]]; return new Map<string, number | undefined>(from).get("a") ?? 90 }
export function nilCopy(z: number): number { const from: ReadonlyMap<string, number> = new Map([["a", z]]); return new Map<string, number | undefined>(from).get("a") ?? 90 }
export function lists(z: number): number { const from: readonly (readonly [string, readonly A[]])[] = [["a", [{ z }, { n: 1, z }]]]; return new Map<string, readonly B[]>(from).get("a")?.map((b) => (b.n ?? 5) + b.z).reduce((a, b) => a + b, 0) ?? 90 }
export function written(z: number): number { const m = new Map<string, Wide>([["a", { z }], ["b", { z, s: "x" }]]); return (m.get("a")?.s === undefined ? 1 : 0) + (m.get("b")?.s === "x" ? 2 : 0) }
export function literalValues(z: number): number { const from: readonly (readonly [Name, "x" | "yy"])[] = [["a", "x"], ["b", "yy"]]; return (new Map<string, string>(from).get("b")?.length ?? 9) + z }
export function literalKeys(z: number): number { const from: ReadonlyMap<Name, A> = new Map<Name, A>([["a", { z }]]); return new Map<string, B>(from).get("a")?.z ?? 90 }
type Kind = "Map" | "Binary"
const BRANDS: ReadonlyMap<string, Kind> = new Map<string, Kind>([["Map", "Map"], ["DataView", "Binary"]])
export function literalUnion(z: number): number { return (BRANDS.get("DataView") === "Binary" ? 1 : 0) + (BRANDS.get("Set") === undefined ? 2 : 0) + z }
export function sameKeys(z: number): number { const from: readonly (readonly [number, A])[] = [[0, { z: 1 }], [NaN, { z: 2 }], [-0, { z }], [NaN, { n: 4, z }]]; const m = new Map<number, B>(from); return m.size * 100 + (m.get(0)?.z ?? 50) + (m.get(NaN)?.n ?? 60) }
export function apart(z: number): number { const from = new Map<string, A>([["a", { z }]]); const m = new Map<string, B>(from); m.set("a", { z: 5 }); m.set("b", { z: 6 }); return from.size * 100 + (from.get("a")?.z ?? 9) }

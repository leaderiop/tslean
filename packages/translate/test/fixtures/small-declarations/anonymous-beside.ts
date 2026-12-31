/** T-P6-325: Lean has a `default` of its own, for the value of a type where a read finds none. */
export interface Rec { readonly a: number; readonly tags: readonly string[] }
export type Kind = { readonly k: "x"; readonly n: number } | { readonly k: "y" }
export class Holder { readonly n: number; constructor(n = 3) { this.n = n } double(): number { return this.n * 2 } }
export default function (r: Rec): number { return r.a + r.tags.length }
const table: readonly Rec[] = [{ a: 1, tags: ["p"] }, { a: 2, tags: [] }]
export function listRead(): number { return table[1]?.a ?? -1 }
export function listGone(): number { return table[9]?.a ?? -1 }
export function kindOf(): number { const k: Kind = { k: "x", n: 4 }; return k.k === "x" ? k.n : 0 }
export function mapRead(): number { const m = new Map<string, Rec>(); m.set("a", { a: 5, tags: [] }); return m.get("a")?.a ?? 0 }

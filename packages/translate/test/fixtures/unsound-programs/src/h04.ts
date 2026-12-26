import { isNumLie, tick } from "./lib.ts"
function isN(x: unknown): x is number { return typeof x === "string" }
function isN2(x: string | number): x is number { return typeof x === "string" }
export function h04a(): string { const x: unknown = "s"; if (isN(x)) { const n: number = x; return typeof n } return "no" }
export function h04p(x: string | number): string { if (isN2(x)) { const n: number = x; return typeof n } return "no" }
export function h04pD(): string { return h04p("s") }
export function h04p2(x: string | number): number { if (isN2(x)) { const n: number = x; return n } return -1 }
export function h04p2D(): number { return h04p2("s") }
export function h04e(x: string | number): string { if (isN2(x)) return "num"; const s: string = x; return typeof s }
export function h04eD(): string { return h04e(5) }
export function h04m(x: unknown): string { return isNumLie(x) ? typeof x : "no" }
export function h04mD(): string { return h04m("s") }
export function h04f(xs: readonly (string | number)[]): number { return xs.filter(isN2).length }
export function h04fD(): number { return h04f(["a", 1, "b"]) }
export function h04f2(xs: readonly (string | number)[]): string { let r = "none"; for (const n of xs.filter(isN2)) r = typeof n; return r }
export function h04f2D(): string { return h04f2(["a", 1, "b"]) }
interface P { readonly k: "p"; readonly x: number }
interface Q { readonly k: "q"; readonly y: number }
const isP = (u: P | Q): u is P => u.k === "q"
export function h04t(u: P | Q): number { return isP(u) ? u.x : 0 }
export function h04tD(): number { return h04t({ k: "q", y: 3 }) }
export function h04t2(u: P | Q): string { return isP(u) ? u.k : "none" }
export function h04t2D(): string { return h04t2({ k: "q", y: 3 }) }
const isNeg = (x: number | undefined): x is number => x === undefined
export function h04o(x: number | undefined): string { return isNeg(x) ? typeof x : "no" }
export function h04oD(): string { return h04o(undefined) }
const isAB = (t: string): t is "A" | "B" => t.length === 1
export function h04lit(t: string): number { if (isAB(t)) { switch (t) { case "A": return 1; case "B": return 2 } } return 0 }
export function h04litD(): number { return h04lit("Q") }
export async function h04w(x: string | number): Promise<string> { const b = isN2(x); await tick(); return b ? typeof x : "no" }
export async function h04wD(): Promise<string> { return await h04w("s") }

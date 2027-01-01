interface N { readonly v: number; readonly next?: N; readonly name?: string | null; readonly f?: (x: number) => number; readonly l?: readonly number[] }
export function deep(n: N): number | undefined { return n.next?.next?.v }
export function deepD(n: N): number { return n.next?.next?.v ?? -1 }
export function nm(n: N): string { return n.name ?? "none" }
export function nmK(n: N): string { return n.name === null ? "null" : n.name === undefined ? "undef" : "str" }
export function call(n: N): number | undefined { const f = n.f; return f?.(n.v) }
export function len(n: N): number { return n.l?.length ?? 0 }
export function idx(n: N, i: number): number | undefined { return n.l?.[i] }
export function low(n: N): string | undefined { return n.name?.trim() }
export function chainCall(n: N): boolean { return n.name?.trim().includes("a") ?? false }
export function eq(n: N): boolean { return n.next?.v === undefined }
export function neq(n: N): boolean { return n.next?.v !== n.v }
export function depth(n: N): number { let k = 0; let c: N | undefined = n; while (c !== undefined && k < 50) { k++; c = c.next } return k }
export function sum(n: N | undefined): number { return n === undefined ? 0 : n.v + sum(n.next) }
export function looseN(x: number | null | undefined): boolean { return x == null }
export function truth(n: N): string { return n.name ? "t" : "f" }
export function not(x: string | null): boolean { return !x }
export function nnE(s: string | null): string { return (s ?? "") + "|" + (s || "d") }

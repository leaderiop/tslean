/* T-P6-323: an `any` that the program or the library really has, one form each. */
export function parsed(s: string): number { const m: Map<string, number> = JSON.parse(s); return m.size }
export function anyValues(): number { const m: Map<string, any> = new Map(); return m.size }
export function anyArguments(): number { const m: Map<string, number> = new Map<any, any>(); return m.size }
export function noPlace(): number { const m = new Map(); return m.size }
export function anyLet(b: boolean): number { let y: any; if (b) y = 1; else y = 2; return y }
export function anyWritten(s: string): number { let y; y = JSON.parse(s); return y }
export function deadWrite(): number { let y; y = "a"; y = 1; return y }
export function builtList(): number { const a = []; a.push(1); return a.length }
export function unknownPlace(): number { const o: unknown = new Map(); return typeof o === "object" ? 1 : 0 }
export function bigintKey(x: 5n): number { const m: Map<bigint, string> = new Map(); m.set(x, "v"); return m.size }
export function bigintKeyOrNone(q: boolean): number { const m: Map<bigint, string> | undefined = q ? new Map() : undefined; return m === undefined ? 0 : m.size }
export function inferred(o: Map<string, number> | undefined): number { const m = o ?? new Map(); return m.size }
export function anyLater(b: boolean, s: string): number { let y; y = 1; if (b) y = JSON.parse(s); return 3 }
export function anyRead(b: boolean, s: string): number { let y; if (b) y = 1; else y = JSON.parse(s); return y }
export function pushed(): number { let y; y = []; y.push(1); return y.length }
export function pushedAtOnce(b: boolean): number { let y; if (b) y = []; else y = [1]; return y.length }
export function noEntries(): number { const m: Map<string, number> = new Map(null); return m.size }
export function noType(): number { let y; y = Symbol("a"); return y.toString().length }
/* A closure that runs before the assignment reads the variable, not the value it has where the closure is made. */
export function closureBefore(k: number): string { let y; const f = () => y; const first = f(); y = k; return `${first === undefined}${y}` }
export function closureBeforeTest(k: number): string { let y; const f = (): string => (y === undefined ? "u" : "v"); const first = f(); y = k; return `${first}${y}` }
export function closureInPlace(k: number): number { let y; const n = [1, 2].map((x) => (y === undefined ? x : 9)).length; y = k; return n + y }
/* The type of each place. */
export async function awaited(): Promise<Map<string, number>> { return new Map() }
export const literal = (x: 1n): 1n => x
export const literals = (x: 1n | 2n): bigint => x
export function numbers(b: boolean): number { let y; if (b) y = 1; else y = 2; return y }
export function optional(b: boolean): number { let y; if (b) y = 1; return y ?? 0 }
export function kinds(b: boolean): string { let y; if (b) y = 1; else y = "a"; return typeof y === "number" ? "n" : y }
export function unread(): number { let y; y = 1; y = 2; return 3 }
export function inShorthand(b: boolean): number { let y; if (b) y = 1; const o = { y }; return o.y ?? 0 }
export function annotated(b: boolean): number { let y: number | undefined; y = 1; return y }
export function initialized(s: string | undefined): string { let y = s; y = "b"; return y }
export const beside = (x: 7n | "a"): string => (typeof x === "bigint" ? "b" : x)
export function readFirst(k: number): string { let y; const first = y === undefined; y = k; return `${first}${y}` }
export function readFirstNull(k: number): boolean { let y; const first = y === undefined; if (k > 1) y = null; else y = k; return first && y === null }
export const entries = (k: number): ReadonlyMap<string, number> | null | undefined => (k > 1 ? new Map([["a", k]]) : undefined)
export const typed = (k: number): ReadonlyMap<string, number> | null | undefined => (k > 1 ? new Map<string, number>() : undefined)

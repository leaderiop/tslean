const LIST: readonly number[] = [1, 2, 3]
const MAP: ReadonlyMap<string, number> = new Map([["a", 1]])
const OBJ = { a: 1, l: [1, 2] } as const
export function sum(): number { let s = 0; for (const x of LIST) s += x; return s }
export function get(k: string): number | undefined { return MAP.get(k) }
export function obj(): number { return OBJ.a + OBJ.l.length }
export function list(): readonly number[] { return LIST }
export function map(): ReadonlyMap<string, number> { return MAP }
export function pass(f: (m: ReadonlyMap<string, number>) => number): number { const a = MAP.size; f(MAP); return MAP.size - a }
export function each(f: (x: number) => void): number { for (const x of LIST) f(x); return LIST.length }

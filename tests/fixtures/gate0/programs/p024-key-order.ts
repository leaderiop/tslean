// order of keys
interface Ab { readonly a: number; readonly b: number }
const ZERO = { b: 0 }
export function ab(): Ab { return { a: 1, b: 2 } }
export function ba(): Ab { return { b: 2, a: 1 } }
export function keysAb(): string { return Object.keys(ab()).join() }
export function keysBa(): string { return Object.keys(ba()).join() }
export function json(x: Ab): string { return JSON.stringify(x) }
export function runBa(): string { return json({ b: 2, a: 1 }) }
export function ent(x: Ab): string { return Object.entries(x).map(([k, v]) => `${k}=${v}`).join("&") }
export function runEnt(): string { return ent({ b: 2, a: 1 }) }
export function vals(x: Ab): readonly number[] { return Object.values(x) }
export function runVals(): readonly number[] { return vals({ b: 2, a: 1 }) }
export function spread(x: Ab): string { return Object.keys({ ...x }).join() }
export function runSpread(): string { return spread({ b: 2, a: 1 }) }
export function override(x: Ab): string { return Object.keys({ ...ZERO, ...x }).join() }
export function runOverride(): string { return override({ a: 1, b: 2 }) }
export function numeric(): string { return Object.keys({ b: 1, 10: 1, 2: 1, a: 1, "01": 1, "-1": 1 }).join() }
export function numericJson(): string { return JSON.stringify({ z: 1, 1: "x", 0: "y" }) }
export function cond(b: boolean): string { const o: Ab = b ? { a: 1, b: 2 } : { b: 2, a: 1 }; return Object.keys(o).join() }
export function first(x: Ab): string { return Object.keys(x)[0] ?? "none" }
export function runFirst(): string { return first(ba()) }

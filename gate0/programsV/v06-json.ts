export function p1(s: string): string { const v: unknown = JSON.parse(s); return typeof v }
export function p2(s: string): string { try { const v: unknown = JSON.parse(s); return v === null ? "null" : Array.isArray(v) ? `list${v.length}` : typeof v } catch { return "bad" } }
export function keyP(s: string): string { try { const v: unknown = JSON.parse(s); return typeof v === "object" && v !== null && "a" in v ? typeof v.a : "-" } catch { return "bad" } }
export function keyProto(s: string): string { try { const v: unknown = JSON.parse(s); return typeof v === "object" && v !== null && Object.hasOwn(v, "__proto__") ? "own" : "-" } catch { return "bad" } }
export function keyTo(s: string): string { try { const v: unknown = JSON.parse(s); return typeof v === "object" && v !== null && "toString" in v ? typeof v.toString : "-" } catch { return "bad" } }
export function num(s: string): string { try { const v: unknown = JSON.parse(s); return typeof v === "number" ? `${Number.isInteger(v)}|${v === 0}|${v > 5}` : "-" } catch { return "bad" } }
export function keys(s: string): string { try { const v: unknown = JSON.parse(s); return typeof v === "object" && v !== null ? Object.keys(v).reduce((a, k) => `${a},${k}`, "") : "-" } catch { return "bad" } }
export function str(s: string): string { return JSON.stringify(s) }
export function strL(a: readonly (number | null)[]): string { return JSON.stringify(a) }
export function strR(a: number, b: string): string { return JSON.stringify({ b, a, 2: a, 1: b }) }

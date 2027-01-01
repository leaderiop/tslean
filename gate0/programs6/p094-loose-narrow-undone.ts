// a narrowing that a later write undoes
export function local(): string { let x: number | string = 1; const f = (): void => { x = "a" }; f(); return typeof x }
export function loop(): string { let x: string | undefined; let r = ""; for (let i = 0; i < 3; i++) { r += typeof x; x = i === 0 ? "a" : undefined } return r }
export function obj(): string { const o: { v?: string | undefined } = { v: "a" }; if (o.v !== undefined) { delete o.v; return typeof o.v } return "-" }
export function afterCall(o: { v: string | undefined }, f: () => void): string { if (o.v !== undefined) { f(); return typeof o.v } return "-" }
export function alias(): string { const o: { v: string | undefined } = { v: "a" }; const p = o; if (o.v !== undefined) { p.v = undefined; return typeof o.v } return "-" }
export function constCond(x: string | number): string { const s = typeof x === "string"; return s ? "s" + x.length : "n" + x }
export function destr(r: { readonly ok: true; readonly v: number } | { readonly ok: false; readonly v: string }): string { const { ok, v } = r; return ok ? typeof v : typeof v + "!" }
export function inCb(x: string | undefined): number { if (x === undefined) return -1; const f = (): number => x.length; return f() }
export function assignNarrow(b: boolean): string { let x: string | number; if (b) x = "a"; else x = 1; return typeof x }
export function whileN(xs: readonly (string | undefined)[]): number { let i = 0; let c: string | undefined = xs[0]; while (c !== undefined) { i += c.length; c = xs[i + 1]; if (i > 9) break } return i }

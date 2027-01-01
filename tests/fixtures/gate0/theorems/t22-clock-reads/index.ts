export function stamp(): number { return Date.now() }
export function later(t: number): boolean { return Date.now() >= t }
export function order(): boolean { const a = Date.now(); const b = Date.now(); return b >= a }
export function age(d: Date): number { return Date.now() - d.getTime() }
export function day(): number { return new Date().getUTCDate() }
export function viaHelper(): number { return stamp() - stamp() }
export function inLoop(n: number): number { let s = 0; for (let i = 0; i < n; i++) s = Date.now() - s; return s }
export function shared(f: () => number): boolean { return f() === Date.now() }
export function hidden(): number { const f = (): number => Date.now(); return f() - f() }
export function inMap(xs: readonly number[]): readonly number[] { return xs.map(() => Date.now()) }
export function dflt(t: number = Date.now()): number { return t }
export function twiceD(): boolean { return new Date().getTime() === new Date().getTime() }
export const BOOT = Date.now()

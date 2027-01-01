// an object with more fields than its type says, made by the program itself
interface Point { readonly x: number; readonly y: number }
interface Point3 extends Point { readonly z: number }
const make = (): Point3 => ({ x: 1, y: 2, z: 3 })
const pass = (p: Point): Point => p
export function keys(): string { const p: Point = make(); return Object.keys(p).join() }
export function json(): string { const p: Point = make(); return JSON.stringify(p) }
export function jsonPass(): string { return JSON.stringify(pass(make())) }
export function copied(): string { const p: Point = make(); return JSON.stringify({ ...p, x: 9 }) }
export function overwritten(): number { const extra = { x: 1, y: 2, z: 3 }; const p: Point = extra; const q = { z: 0, ...p }; return q.z }
export function rest(): string { const p: Point = make(); const { x, ...r } = p; return `${x}${JSON.stringify(r)}` }
export function values(): number { const p: Point = make(); return Object.values(p).length }
export function back(): boolean { const p: Point = make(); return "z" in p }
export function inList(): string { const ps: readonly Point[] = [make(), { x: 0, y: 0 }]; return ps.map((p) => Object.keys(p).length).join() }
export function ternary(b: boolean): string { const p: Point = b ? make() : { x: 0, y: 0 }; return JSON.stringify(p) }
export function inMap(): string { const m = new Map<string, Point>([["a", make()]]); return JSON.stringify(m.get("a")) }
export function viaFn(f: () => Point): string { return JSON.stringify(f()) }
export function viaFnRun(): string { return viaFn(make) }
export function viaGeneric(): string { const id = <T extends Point>(t: T): Point => t; return Object.keys(id(make())).join() }
export function field(): string { const o: { readonly p: Point } = { p: make() }; return Object.keys(o.p).join() }
export function returned(): string { const g = (): Point => make(); return Object.keys(g()).join() }
export function destr(): string { const [p]: readonly [Point] = [make()]; return Object.keys(p).join() }

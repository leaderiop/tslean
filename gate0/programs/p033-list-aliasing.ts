// two names of one list
export function alias(): number { const a = [1]; const b = a; b.push(2); return a.length }
export function field(): number { const a = [1]; const o = { a }; o.a.push(2); return a.length }
export function grid(): string { const g = Array.from({ length: 2 }, () => [0, 0]); g[0]![1] = 5; return JSON.stringify(g) }
export function gridShared(): string { const row = [0, 0]; const g = [row, row]; g[0]![1] = 5; return JSON.stringify(g) }
export function fill(): string { const g = new Array<number[]>(2).fill([]); g[0]!.push(1); return JSON.stringify(g) }
export function param(xs: number[]): number { const ys = xs; ys.push(1); return xs.length }
export function copy(xs: readonly number[]): string { const ys = [...xs]; ys.push(1); return `${xs.length} ${ys.length}` }
export function shallow(): number { const a = [[1]]; const b = [...a]; b[0]!.push(2); return a[0]!.length }
export function slice(): number { const a = [[1]]; const b = a.slice(); b[0]!.push(2); return a[0]!.length }
export function obj(): number { const o = { n: 1 }; const p = o; p.n = 2; return o.n }
export function objCopy(): string { const o = { n: 1, l: [1] }; const p = { ...o }; p.n = 2; p.l.push(3); return JSON.stringify([o, p]) }
export function closure(): number { const a = [1]; const add = (): void => { a.push(1) }; add(); add(); return a.length }
export function ret(xs: number[]): number[] { xs.push(1); return xs }
export function useRet(): number { const a = [0]; const b = ret(a); b.push(1); return a.length }
export function mapEl(): number { const a = [{ n: 1 }]; for (const x of a) x.n = 9; return a[0]!.n }
export function same(): boolean { const a = [1]; const b = [a, a]; return b[0] === b[1] }
export function diff(): boolean { return JSON.stringify([1]) === JSON.stringify([1]) }
export function viaMap(): number { const m = new Map<string, number[]>([["a", []]]); m.get("a")!.push(1); return m.get("a")!.length }
export function viaMap2(): number { const l: number[] = []; const m = new Map<string, number[]>([["a", l], ["b", l]]); m.get("a")!.push(1); return m.get("b")!.length }

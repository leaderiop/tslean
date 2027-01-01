// one list under two types
export function push(): string { const a: ("a" | "b")[] = ["a"]; const b: string[] = a; b.push("c"); return a.join() }
export function pushU(): string { const a: number[] = [1]; const b: (number | string)[] = a; b.push("x"); return typeof a[1] }
export function set(): string { const a: number[] = [1]; const b: (number | undefined)[] = a; b[0] = undefined; return typeof a[0] }
export function inFn(): number { const a: number[] = [1]; const f = (xs: number[]): void => { xs.push(2) }; f(a); return a.length }
export function field(): number { const o = { n: 1 }; const p: { n: number | string } = o; p.n = "x"; return o.n }
export function alias(): number { const o = { n: 1 }; const p = o; p.n = 2; return o.n }
export function aliasRead(): number { const o = { n: 1 }; const p: { readonly n: number } = o; o.n = 2; return p.n }
export function nested(): number { const i = { n: 1 }; const o = { i }; i.n = 5; return o.i.n }
export function copyList(): number { const i = { n: 1 }; const a = [i]; const b = [...a]; i.n = 5; return b[0]?.n ?? 0 }
export function captured(): number { const o = { n: 1 }; const f = (): number => o.n; o.n = 2; return f() }
export function letCap(): number { let n = 1; const f = (): number => n; n = 2; return f() }
export function loopCap(): string { const fs: (() => number)[] = []; for (let i = 0; i < 3; i++) fs.push(() => i); return fs.map((f) => f()).join() }
export function spreadIn(): number { const o = { l: [1] }; const p = { ...o }; p.l.push(2); return o.l.length }
export function fresh(): number { const o = { n: 1 }; o.n += 2; return o.n }
export function fresh2(): string { const o: { a: number; b?: number } = { a: 1 }; o.b = 3; return JSON.stringify(o) }
export function retAlias(): boolean { const o = { n: 1 }; const f = (): { n: number } => o; const g = f(); return g === o }
export function eqFresh(): boolean { const a = { n: 1 }; const b = { n: 1 }; return a === b }
export function eqList(): boolean { const a = [1]; const b = [1]; return a === b }
export function eqFn(): boolean { const a = (): number => 1; const b = (): number => 1; return a === b }
export function eqArg(a: { readonly n: number }, b: { readonly n: number }): boolean { return a === b }
export function incObj(): boolean { const a = { n: 1 }; const l = [{ n: 1 }]; return l.includes(a) }

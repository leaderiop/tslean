// an update inside an expression
export function post(n: number): number { let i = n; const a = i++ + i; return a }
export function pre(n: number): number { let i = n; const a = ++i + i; return a }
export function inIdx(xs: readonly number[]): string { let i = 0; const a = xs[i++]; const b = xs[i]; return `${a}${b}` }
export function inArgs(n: number): string { let i = n; const f = (a: number, b: number, c: number): string => `${a},${b},${c}`; return f(i++, i, i++) }
export function inObj(n: number): string { let i = n; const o = { a: i++, b: i, c: ++i }; return `${o.a}${o.b}${o.c}` }
export function inList(n: number): string { let i = n; return [i, i++, i].join() }
export function compound(n: number): number { let i = n; i += i++ * 2; return i }
export function asg(n: number): number { let a = 0; let b = 0; a = b = n; return a + b }
export function asgExp(n: number): number { let a = 1; const r = a + (a = n) + a; return r }
export function shortC(n: number): string { let i = n; const r = i > 0 && i++ > 5; return `${r}${i}` }
export function tern(n: number): number { let i = n; const r = i > 0 ? i++ : i--; return r * 100 + i }
export function comma(n: number): number { let i = n; const r = (i++, i); return r }
export function whileU(n: number): number { let i = n; let c = 0; while (i-- > 0 && c < 20) c++; return c * 100 + i }
export function tmpl(n: number): string { let i = n; return `${i}${i++}${i}` }
export function sumP(): number { let k = 0; const f = (): number => { k++; return k }; return f() * 10 + f() }
export function nn(n: number | undefined): string { let i = 0; const r = n ?? i++; return `${r}${i}` }
export function log(n: number): number { let x: number | undefined; x ??= n; x ||= 4; x &&= x + 1; return x }

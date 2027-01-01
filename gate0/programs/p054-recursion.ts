interface Tree { readonly v: number; readonly kids: readonly Tree[] }
type Expr = { readonly t: "n"; readonly v: number } | { readonly t: "+"; readonly l: Expr; readonly r: Expr } | { readonly t: "neg"; readonly e: Expr }
export function sum(t: Tree): number { return t.v + t.kids.reduce((a, k) => a + sum(k), 0) }
export function depth(t: Tree): number { let d = 0; for (const k of t.kids) d = Math.max(d, depth(k)); return d + 1 }
export function ev(e: Expr): number { switch (e.t) { case "n": return e.v; case "+": return ev(e.l) + ev(e.r); case "neg": return -ev(e.e) } }
export function show(e: Expr): string { return e.t === "n" ? `${e.v}` : e.t === "+" ? `(${show(e.l)}+${show(e.r)})` : `-${show(e.e)}` }
export function even(n: number): boolean { return !(n > 0 && n < 99) ? true : odd(n - 1) }
export function odd(n: number): boolean { return !(n > 0 && n < 99) ? false : even(n - 1) }
export function fact(n: number): number { return !(n > 1) || n > 30 ? 1 : n * fact(n - 1) }
export function gcd(a: number, b: number): number { return b === 0 ? a : gcd(b, a % b) }
export function guarded(n: number): number { try { return down(n) } catch { return -5 } }
function down(n: number): number { return !(n > 0 && n < 99) ? 0 : down(n - 1) }
export function forever(): number { const f = (n: number): number => f(n + 1) + 1; try { return f(0) } catch { return -5 } }
export function perms(xs: readonly number[]): readonly (readonly number[])[] { return xs.length === 0 ? [[]] : xs.flatMap((x, i) => perms([...xs.slice(0, i), ...xs.slice(i + 1)]).map((p) => [x, ...p])) }

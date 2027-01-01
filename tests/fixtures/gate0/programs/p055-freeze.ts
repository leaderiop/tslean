export function push(): string { const a: number[] = [1]; Object.freeze(a); try { a.push(2); return "ok" } catch (e) { return e instanceof TypeError ? "type" : "x" } }
export function writeObj(): string { const o = { a: 1 }; Object.freeze(o); try { o.a = 2; return `ok${o.a}` } catch { return "type" } }
export function frozenCopy(): string { const o = Object.freeze({ a: 1 }); const c = { ...o }; return `${Object.isFrozen(o)} ${Object.isFrozen(c)}` }
export function isFrozenLit(): boolean { return Object.isFrozen([]) }
export function same(): boolean { const o = { a: 1 }; return Object.freeze(o) === o }
export function deep(): number { const o = Object.freeze({ l: [1] }); o.l.push(2); return o.l.length }
export function emptyFrozen(xs: readonly number[]): boolean { return Object.isFrozen(xs) }
export function runBoth(): string { return `${emptyFrozen([1])} ${emptyFrozen(Object.freeze([1]))}` }
export function sealed(o: { readonly a: number }): boolean { return Object.isSealed(o) }
export function runSealed(): string { return `${sealed({ a: 1 })} ${sealed(Object.seal({ a: 1 }))}` }
export function ext(o: object): boolean { return Object.isExtensible(o) }
export function runExt(): string { return `${ext({})} ${ext(Object.preventExtensions({}))}` }

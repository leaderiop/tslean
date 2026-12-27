// T-P6-425: a value whose type admits one absence, at a type that admits only the other.
type A = { readonly a: number }
type E = { readonly a: number; readonly z?: string }
type R = { readonly a: number; readonly r: { readonly z?: string } }
type L = { readonly a: number; readonly l: readonly (string | undefined)[] }
type N = { readonly a: number; readonly z: string | null }
type U = { readonly a: number; readonly z: undefined }

export function writesNull<T extends A>(x: T): T { return { ...x, z: null } }
export function writesNullArm<T extends A>(x: T, k: boolean): T { return { ...x, z: k ? null : "s" } }
export function writesInRecord<T extends A>(x: T): T { return { ...x, r: { z: null } } }
export function writesInList<T extends A>(x: T): T { return { ...x, l: [null] } }
export function writesUndefined<T extends A>(x: T): T { return { ...x, z: undefined } }
export function nullAtOptional(n: number): boolean { return writesNull<E>({ a: n }).z === undefined }
export function nullArm(n: number, k: boolean): boolean { return writesNullArm<E>({ a: n }, k).z === undefined }
export function nullInRecord(n: number): boolean { return writesInRecord<R>({ a: n, r: {} }).r.z === undefined }
export function nullInList(n: number): boolean { return writesInList<L>({ a: n, l: [] }).l[0] === undefined }
export function undefinedAtNull(n: number): boolean { return writesUndefined<N>({ a: n, z: null }).z === null }
export function nullAtNil(n: number): boolean { return writesNull<U>({ a: n, z: undefined }).z === undefined }

export function undefinedAtNil(n: number): boolean { return writesUndefined<{ readonly a: number; readonly z: null }>({ a: n, z: null }).z === null }
function nothing(): void {}
export function writesVoid<T extends A>(x: T): T { return { ...x, z: nothing() } }
export function voidAtNull(n: number): boolean { return writesVoid<N>({ a: n, z: null }).z === null }

type M = string | undefined
export function castOfAlias(s: M | null): M { return s as M }
export function castToNull(s: string | undefined): boolean { const y = s as string | null; return y === null }
export function castToUndefined(s: string | null): boolean { const y = s as string | undefined; return y === undefined }
export function castOfBoth(s: string | null | undefined): boolean { const y = s as string | undefined; return y === undefined }
export function castOfBothToNull(s: string | null | undefined): boolean { const y = s as string | null; return y === null }
export function castToUnion(s: string | undefined): boolean { const y = s as string | number | null; return y === null }
export function castOfField(x: { readonly z: string | undefined }): boolean { const y = x as { readonly z: string | null }; return y.z === null }
export function castOfOptional(x: E): boolean { const y = x as N; return y.z === null }
export function castOfList(xs: readonly (string | undefined)[]): readonly (string | null)[] { return xs as readonly (string | null)[] }
export function castOfTuple(p: readonly [string | undefined, number]): boolean { return (p as readonly [string | null, number])[0] === null }
export function castOfResult(f: () => string | undefined): () => string | null { return f as () => string | null }
export function castOfParameter(f: (s: string | null) => number): (s: string | undefined) => number { return f as (s: string | undefined) => number }

// --- The absence is the type's own, or it is not what lands there.
export function sameNull(n: number): boolean { return writesNull<N>({ a: n, z: "s" }).z === null }
export function sameUndefined(n: number): boolean { return writesUndefined<E>({ a: n }).z === undefined }
export function otherOperand(s: string | null | undefined, d: string | undefined): string | undefined { return s ?? d }
export function otherOperandOr(s: string | null, d: string | undefined): string | undefined { return s || d }
export function nilOperand(s: string | null): undefined { if (s !== null) throw new Error("x"); return s ?? undefined }
export function castToValue(s: string | null): string { return s as string }
export function castToBoth(s: string | null): string | null | undefined { return s as string | null | undefined }
function runs(f: () => void): number { f(); return 1 }
export function voidResult(s: string | null): number { return runs(() => s) }
export function narrowed(s: string | null | undefined): string | undefined { return s !== null ? s : undefined }
export function heldAsUnknown(s: string | null): { readonly a: number; readonly u?: unknown } { return { a: 1, u: s } }

// T-P6-451: the programs of `t425.ts` with a field named as our own paths end, `l`, which was taken for the left operand of `??`.
type A = { readonly a: number }
type B = { readonly a: number; readonly l?: string }
type C = { readonly a: number; readonly l: string | null }
type D = { readonly a: number; readonly "x.l"?: string }
function textOf(n: number): string | undefined { return n > 0 ? "s" : undefined }
function writesNull<T extends A>(x: T): T { return { ...x, l: null } }
function writesUndefined<T extends A>(x: T): T { return { ...x, l: undefined } }
function writesQuoted<T extends A>(x: T): T { return { ...x, "x.l": null } }
export function nullAtOptional(): boolean { return writesNull<B>({ a: 0 }).l === undefined }
export function undefinedAtNull(): boolean { return writesUndefined<C>({ a: 0, l: "s" }).l === null }
export function nullAtQuoted(): boolean { return writesQuoted<D>({ a: 0 })["x.l"] === undefined }
export function castAtField(): boolean { const y: { readonly l: string | null } = { l: textOf(0) as string | null }; return y.l === null }
export function nullWhereSaid(): boolean { return writesNull<C>({ a: 0, l: "s" }).l === null }
export function chosen(): boolean { const y: C = { a: 0, l: textOf(0) ?? null }; return y.l === null }

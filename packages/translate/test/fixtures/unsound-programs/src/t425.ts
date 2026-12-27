// T-P6-425: one absence taken for the other, by a cast or by a literal that spreads a value of a type parameter.
type A = { readonly a: number }
type B = { readonly a: number; readonly b?: string }
type C = { readonly a: number; readonly b: string | null }
function textOf(n: number): string | undefined { return n > 0 ? "s" : undefined }
function nullable(n: number): string | null { return n > 0 ? "s" : null }
function writesNull<T extends A>(x: T): T { return { ...x, b: null } }
function writesUndefined<T extends A>(x: T): T { return { ...x, b: undefined } }
export function castToNull(): boolean { const y = textOf(0) as string | null; return y === null }
export function castToUndefined(): boolean { const y = nullable(0) as string | undefined; return y === undefined }
export function castOfField(): boolean { const y = { z: textOf(0) } as { readonly z: string | null }; return y.z === null }
export function nullAtOptional(): boolean { return writesNull<B>({ a: 0 }).b === undefined }
export function undefinedAtNull(): boolean { return writesUndefined<C>({ a: 0, b: "s" }).b === null }
export function nullWhereSaid(): boolean { return writesNull<C>({ a: 0, b: "s" }).b === null }
export function otherOperand(): boolean { return (nullable(0) ?? textOf(0)) === undefined }

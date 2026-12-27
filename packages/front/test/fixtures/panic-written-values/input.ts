// T-P6-407: whether anything writes a `let` again is asked of every assignment to that name in the file. A read of the checker that is
// lost there must not turn the depth of `written` or `writtenShort` into a known one.
type Deep = readonly (readonly number[])[]
export const unwritten = (xs: Deep): number => { let d: 1 = 1; return xs.flat(d).length }
export const written = (xs: Deep, to: 1): number => { let d: 1 = 1; d = to; return xs.flat(d).length }
export const writtenShort = (xs: Deep, o: { readonly d: 1 }): number => { let d: 1 = 1; ({ d } = o); return xs.flat(d).length }
// Of the same name, and another variable.
export const another = (n: number): number => { let d = 0; d = n; return d }

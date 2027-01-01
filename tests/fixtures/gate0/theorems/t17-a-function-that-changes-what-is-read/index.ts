/** Node shows each theorem of this project to be false for an ordinary caller, and the report NAMES why at each (a:unwritten.*): no finding. */
export function during(a: readonly number[], f: (x: number) => void): number { let n = 0; for (const x of a) { f(x); n++ } return n }
export function fieldAfter(o: { readonly n: number }, f: () => void): boolean { const x = o.n; f(); return o.n === x }
export function lengthAfter(a: readonly number[], f: () => void): boolean { const k = a.length; f(); return a.length === k }

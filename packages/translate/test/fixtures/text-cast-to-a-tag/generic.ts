/** T-P6-243: a record made by a generic function, with a text claimed to be its tag. The Lean name of an instance holds the type argument
 * (`«cellOf__lit("A")»`), which the name validator of `name-capture.test.ts` cannot read before T-P6-309, so the file has a program of its own. */
interface Cell<K extends string> { readonly kind: K; readonly n: number }
type Cells = Cell<"A"> | Cell<"B">
const kindOf = (c: Cells): string => c.kind
const cellOf = <K extends string>(kind: K): Cell<K> => ({ kind, n: 1 })
const withN = <K extends string>(c: Cell<K>, n: number): Cell<K> => ({ ...c, n })
const retag = <K extends string>(c: Cell<string>, kind: K): Cell<K> => ({ ...c, kind })
export function generic(t: string): string { const x: Cells = cellOf(t as "A"); return x.kind }
export function passed(t: string): string { const c: Cell<"A"> = cellOf(t as "A"); return kindOf(c) }
export function copied(t: string): string { return kindOf(withN(cellOf(t as "A"), 2)) }
export function given(t: string): string { return kindOf(retag(cellOf(t), t as "A")) }

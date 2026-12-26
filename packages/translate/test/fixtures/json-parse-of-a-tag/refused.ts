// T-P6-340: a record that holds a literal field has no decoder (EL-COMP-006 §5), the ones a union tells apart by that field included.
/** No union has it. */
interface Alone {
  readonly _tag: "Alone"
  readonly v: number
}
type A = { readonly _tag: "A"; readonly v: number }
type U = A | { readonly _tag: "B"; readonly v: number }
/** No variant of `U`, and one by its field where it lands. */
interface More {
  readonly _tag: "A"
  readonly v: number
  readonly w: number
}
const tagOf = (u: U): string => u._tag
export function alone(t: string): string { return (JSON.parse(JSON.stringify({ _tag: t, v: 1 })) as Alone)._tag }
export function lands(t: string): string { return tagOf(JSON.parse(JSON.stringify({ _tag: t, v: 1, w: 2 })) as More) }
/** Two unions tell the record apart, each by its own field. */
type Both = { readonly _tag: "A"; readonly kind: "k"; readonly v: number }
type ByTag = Both | { readonly _tag: "B"; readonly v: number }
type ByKind = Both | { readonly kind: "l"; readonly v: number }
const byTag = (x: ByTag): string => x._tag
const byKind = (x: ByKind): string => x.kind
export function both(t: string): string { const x = JSON.parse(JSON.stringify({ _tag: t, kind: "k", v: 1 })) as Both; return byTag(x) + byKind(x) }
export function bothKinds(t: string): string { const x = JSON.parse(JSON.stringify({ _tag: "A", kind: t, v: 1 })) as Both; return byTag(x) + byKind(x) }
/** A parse where the module is evaluated. */
export const tagged: string = tagOf(JSON.parse('{"_tag":"A","v":1}') as A)
export const lied: string = tagOf(JSON.parse('{"_tag":"Q","v":1}') as A)

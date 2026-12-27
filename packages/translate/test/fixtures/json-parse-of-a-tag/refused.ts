// T-P6-340: a record that holds a literal field, as an interface does, has no decoder (EL-COMP-006 §5).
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
/** A parse where the module is evaluated. */
export const tagged: string = tagOf(JSON.parse('{"_tag":"A","v":1}') as A)
export const lied: string = tagOf(JSON.parse('{"_tag":"Q","v":1}') as A)

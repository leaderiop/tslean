/** T-P6-296: a write of a member every object has, which is no field of the record that is written (`TSL-E314`). On `main` the
 * extraction stopped with an internal error. */

type Sh = { kind: "c"; r: number } | { kind: "dot" }
export function noField(): number { let o = { n: 1 }; o.toString = () => "x"; return o.n }
export function noFieldOfVariant(): Sh { let s: Sh = { kind: "c", r: 1 }; s.toString = () => "x"; return s }

// T-P0-54 silent variant: `keep`'s parameter `none` used to stay in the lowering scope, so
// `ambientNone` (which reads the HOST global `none`) lowered to a reference to that parameter.
// The emitted `return none` is well-typed Lean (`Option.none`), and returns `undefined`
// where JavaScript returns the host's value.
export function keep(none: number | undefined): number | undefined {
  return none
}

export function ambientNone(): number | undefined {
  return none
}

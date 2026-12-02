// T-FLOW-32 (review F1-F4): a left operand that lands at the result neither at its own Lean type, nor in an `Option` of
// it, nor as the variant of its `typeof` tag of a union (under `some` for an optional left operand of `a || b`) has no
// test over its value, so each of these is refused TSL-E500, never emitted ill-typed. `x || s` with both optional was
// emitted ill-typed on main; a union left operand converted into a wider union is rebuilt member by member.
export const optOrOptStr = (x: number | undefined, s: string | undefined) => x || s
export const unionOrBool = (x: number | string, b: boolean) => x || b

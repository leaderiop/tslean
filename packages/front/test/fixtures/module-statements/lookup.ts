// T-P0-69: a lookup table that code which writes reads only for primitives
// (a built-in call that returns an array of primitives, a property read)
// keeps its value: LOOKUP and its reader stay extracted, COUNT is refused.
const LOOKUP: Record<"a" | "b", number> = { a: 1, b: 2 }
const COUNT: { n: number } = { n: 0 }
{ COUNT.n = Object.keys(LOOKUP).length + LOOKUP.a }
export const lookupVal = (n: number): number => LOOKUP.b + n

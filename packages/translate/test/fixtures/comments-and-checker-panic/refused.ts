/** A match array has no conversion to an array of strings (a capture that took no part is `undefined`), with an empty list beside it
 * or without. */
export function alone(s: string): readonly string[] { const m = s.match(/a/g); return m === null ? ["n"] : m }
export function listed(s: string): readonly string[] { return s.match(/[ab]/g) ?? [] }
export function lengths(s: string): readonly number[] { return (s.match(/a+/g) ?? []).map((x) => x.length) }
export function kept(s: string): readonly string[] { return (s.match(/[ab]/g) ?? []).filter((x) => x !== "b") }
export function spread(s: string): readonly string[] { return ["x", ...(s.match(/a/g) ?? [])] }

/** T-P6-299: the places where the restriction is more than the last thing the function does with its builder. */
type Numbers = readonly number[]

// The array is restricted, and a write follows: Node throws a `TypeError`.
export function writtenAfter(): number { const out = [1]; Object.freeze(out); out.push(2); return out.length }
export function writtenInFinally(): Numbers { const out = [1]; try { return Object.freeze(out) } finally { out.push(2) } }
function frozen(): number[] { const out = [1]; out.push(2); return Object.freeze(out) as number[] }
export function writtenByCaller(): number { const xs = frozen(); xs.push(3); return xs.length }
function sealed(): number[] { const out = [1]; return Object.seal(out) }
export function writtenByCallerSealed(): number { const xs = sealed(); xs.push(3); return xs.length }
function either(open: boolean): number[] { const out = [1]; if (open) return out; return Object.seal(out) }
export function writtenByCallerOnOnePath(): number { const xs = either(false); xs.push(3); return xs.length }
function relayed(): number[] { return frozen() }
export function writtenByCallerRelayed(): number { const xs = relayed(); xs.push(3); return xs.length }

// Another name, or the caller, holds the array: Node completes.
export function readInFinally(): Numbers { const out = [1]; let n = 0; try { out.push(2); return Object.freeze(out) } finally { n = out.length } }
export function stored(): { readonly xs: Numbers } { const out = [1]; out.push(2); return { xs: Object.freeze(out) } }
export function kept(): number { const out = [1]; const xs = Object.freeze(out); return xs.length }
export function parameter(xs: number[]): Numbers { return Object.freeze(xs) }
export function captured(): Numbers { const out = [1]; const size = (): number => out.length; size(); return Object.freeze(out) }
export function outer(): number { const out = [1]; const g = (): Numbers => Object.freeze(out); return g().length }
export function named(): Numbers { const out = [1]; const same = out; return same.length > 0 ? Object.freeze(out) : same }
export function arm(c: boolean): Numbers { const out = [1]; out.push(2); return c ? Object.freeze(out) : out }
export function assigned(): Numbers { const out = [1]; return Object.assign(out, [3]) }
const KEPT = [1]
export function constant(): Numbers { return Object.freeze(KEPT) }

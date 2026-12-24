// T-P6-112: a list with no conversion at an `unknown` slot stays a located refusal, never a term Lean rejects.

function isList(v: unknown): boolean { return Array.isArray(v) }
function one(): number { return 1 }
/** The inner literals have no context: the front has no type for them. */
export function nested(): boolean { return isList([[undefined, null], [null]]) }
/** A function is no value of the carrier. */
export function held(): boolean { return isList([undefined, null, one]) }

// T-P6-175: a comparison with a value that is no nil of an `unknown` element or member read at a type that is no kind of the carrier is
// refused, and an `instanceof` of one has no emission.

function isKey(v: unknown): v is string | number { return typeof v === "string" || typeof v === "number" }
export function compared(xs: unknown[]): boolean { return isKey(xs[0]) && xs[0] === "a" }
export function comparedLeft(t: [unknown, string]): boolean { return isKey(t[0]) && "a" === t[0] }
function isWhen(v: unknown): v is Date | string { return v !== undefined }
export function dated(xs: unknown[]): boolean { return isWhen(xs[0]) && xs[0] instanceof Date }

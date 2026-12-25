// T-P6-149: a member of type `unknown` read at a type the carrier has no extraction for.

function isKey(v: unknown): v is string | number { return typeof v === "string" || typeof v === "number" }
function text(k: string | number): string { return typeof k === "string" ? k : "number" }
export function either(t: [unknown, string]): string { return isKey(t[0]) ? text(t[0]) : t[1] }

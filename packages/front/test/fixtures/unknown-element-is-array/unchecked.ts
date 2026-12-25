// T-P6-173 with `noUncheckedIndexedAccess` off: a member of a tuple is read as it is; an element of an array follows the rule of T-P6-27.

export function tupleMember(t: [unknown, string]): number { return Array.isArray(t[0]) ? t[0].length : -1 }
export function arrayElement(xs: unknown[]): number { return Array.isArray(xs[0]) ? xs[0].length : -1 }
export function stringElement(xs: unknown[]): number { return typeof xs[0] === "string" ? xs[0].length : -1 }

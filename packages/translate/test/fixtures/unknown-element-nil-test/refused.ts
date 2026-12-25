// T-P6-175: any other use of an `unknown` element or member where a nil test left `{}`, `{} | null` or `{} | undefined` has no emission.

function show(v: unknown): string { return v === undefined ? "undefined" : v === null ? "null" : "other" }
export function passed(xs: unknown[]): string { return xs[0] !== null && xs[0] !== undefined ? show(xs[0]) : "no" }
export function passedNil(t: [unknown, string]): string { return t[0] !== null ? show(t[0]) : t[1] }
export function bound(xs: unknown[]): string { if (xs[0] !== null && xs[0] !== undefined) { const x = xs[0]; return typeof x === "string" ? x : "other" } return "nil" }
export function list(xs: unknown[]): string { return xs[0] !== undefined && Array.isArray(xs[0]) ? "list" : "no" }
export function listMember(t: [unknown, string]): string { return t[0] !== null && Array.isArray(t[0]) ? "list" : "no" }
function isKey(v: unknown): v is string | number { return typeof v === "string" || typeof v === "number" }
export function compared(xs: unknown[]): boolean { return isKey(xs[0]) && xs[0] === "a" }
export function comparedLeft(t: [unknown, string]): boolean { return isKey(t[0]) && "a" === t[0] }
function isWhen(v: unknown): v is Date | string { return v !== undefined }
export function dated(xs: unknown[]): boolean { return isWhen(xs[0]) && xs[0] instanceof Date }

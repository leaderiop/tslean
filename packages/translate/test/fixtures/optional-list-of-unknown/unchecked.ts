// T-P6-210: the same reads with `noUncheckedIndexedAccess` off, where the checker types `xss[0]` as always present.

export interface R { readonly v: unknown }

function show(v: unknown): string { return v === undefined ? "undefined" : v === null ? "null" : typeof v === "string" ? v : typeof v }

export function element(xs: unknown[] | null | undefined): string { return show(xs?.[0]) }
export function isUndefined(xs: unknown[] | null): boolean { return xs?.[0] === undefined }
export function length(xs: unknown[] | undefined): number | undefined { return xs?.length }
export function nested(xs: unknown[][] | null): string { return show(xs?.[0]?.[0]) }
export function field(e: R | null | undefined): unknown { return e?.v }
export function elementField(es: R[] | null | undefined): unknown { return es?.[0]?.v }

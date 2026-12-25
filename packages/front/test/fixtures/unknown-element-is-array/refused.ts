// T-P6-173: an element or a member declared `any` is no `unknown` value: its reads stay refused.

export function anyElement(xs: any[]): number { return Array.isArray(xs[0]) ? xs[0].length : -1 }
export function anyMember(t: [any, string]): number { return Array.isArray(t[0]) ? t[0].length : -1 }
export function anyBesideUnknown(t: [unknown, any]): number { return Array.isArray(t[1]) ? t[1].length : -1 }
export function anyListElement(xs: any[][]): number { return Array.isArray(xs[0]) ? xs[0].length : -1 }

// The elements of a list the checker types `any[]`: the element is not declared `unknown`.
export function nested(xs: unknown[]): number { return Array.isArray(xs[0]) && Array.isArray(xs[0][0]) ? xs[0][0].length : -1 }

// A tuple read at an index that is no literal.
export function computedMember(t: [unknown, unknown], i: 0 | 1): number { return Array.isArray(t[i]) ? t[i].length : -1 }

// An element declared `object`, which `Array.isArray` narrows to `any[]` too.
export function objectElement(xs: object[]): number { return Array.isArray(xs[0]) ? xs[0].length : -1 }

// A tuple read at a string key, and an element narrowed to another generic type whose first argument is `any`.
export function stringKey(t: [unknown, string]): number { return Array.isArray(t["0"]) ? t["0"].length : -1 }
function isMap(v: unknown): v is Map<any, string> { return false }
export function mapElement(xs: unknown[]): number { return isMap(xs[0]) ? xs[0].size : -1 }

// T-P6-173: an element or a member declared `any` is no `unknown` value: its reads stay refused.

export function anyElement(xs: any[]): number { return Array.isArray(xs[0]) ? xs[0].length : -1 }
export function anyMember(t: [any, string]): number { return Array.isArray(t[0]) ? t[0].length : -1 }
export function anyBesideUnknown(t: [unknown, any]): number { return Array.isArray(t[1]) ? t[1].length : -1 }
export function anyListElement(xs: any[][]): number { return Array.isArray(xs[0]) ? xs[0].length : -1 }

// A tuple read at an index that is no literal.
export function computedMember(t: [unknown, unknown], i: 0 | 1): number { return Array.isArray(t[i]) ? t[i].length : -1 }

// An element declared `object`, which `Array.isArray` narrows to `any[]` too.
export function objectElement(xs: object[]): number { return Array.isArray(xs[0]) ? xs[0].length : -1 }

// A tuple read at a string that the program does not fix, and an element narrowed to another generic type whose first argument is `any`.
export function typedKey(t: [unknown, string], k: "0"): number { return Array.isArray(t[k]) ? t[k].length : -1 }
function isMap(v: unknown): v is Map<any, string> { return false }
export function mapElement(xs: unknown[]): number { return isMap(xs[0]) ? xs[0].size : -1 }

// Narrowed to typed elements by a user predicate: the list of the carrier holds `unknown` elements.
function isNums(v: unknown): v is number[] { return Array.isArray(v) && v.every((x) => typeof x === "number") }
export function typedElements(xs: unknown[]): number { return isNums(xs[0]) ? xs[0].length : -1 }

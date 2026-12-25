/** T-P6-220: a read whose type has no place for the `undefined` its field holds, and a field that is not there. */
interface Box { readonly v: unknown }
interface May { readonly v: number | undefined }
interface Both { readonly v: number | null | undefined }
interface Opt { readonly v?: number }

/** False of `undefined`. */
function isNumber(v: unknown): v is number { return v !== null }
function hasNumber(b: May): b is { readonly v: number } { return true }

function kind(b: Box): number { return isNumber(b.v) ? b.v + 1 : 0 }
function value(b: May): number { return isNumber(b.v) ? b.v + 1 : 0 }
function record(b: May): number { return hasNumber(b) ? b.v + 1 : 0 }
function both(b: Both): number { return isNumber(b.v) ? b.v + 1 : 0 }
function optional(b: Opt): number { return isNumber(b.v) ? b.v + 1 : 0 }
function asserted(b: May): number { return b.v! }
export const kindOfUndefined = kind({ v: undefined })
export const valueOfUndefined = value({ v: undefined })
export const recordOfUndefined = record({ v: undefined })
export const bothOfUndefined = both({ v: undefined })
export const optionalAbsent = optional({})
export const assertedUndefined = asserted({ v: undefined })

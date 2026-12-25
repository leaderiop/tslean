// T-P6-183, `noUncheckedIndexedAccess` off: the checker types an element as if it were always present, and it may not be.

type Fn = (n: number) => number

export function fnAt(hs: Fn[], i: number): boolean { return hs[i] === undefined }
export function fnHeld(hs: Fn[], i: number): boolean { const h = hs[i]; return h !== undefined }
export function dateAt(ds: Date[], i: number): boolean { return undefined === ds[i] }
export function dateHeld(ds: Date[], i: number): boolean { const d = ds[i]; return d === undefined }
export function dateNullAt(ds: Date[], i: number): boolean { return ds[i] === null }
export function dateCoalesceAt(ds: Date[], i: number, d: Date): number { return (ds[i] ?? d).getTime() }

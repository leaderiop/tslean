// T-P6-235 with `noUncheckedIndexedAccess` off: the text of an index has the verdict of the index (T-P6-27), and a member is never absent.
export function neededAt(x: number[]): number { return x[0] + 1 }
export function neededKey(x: number[]): number { return x["0"] + 1 }
export function takenAt(x: number[]): number | undefined { return x[0] }
export function takenKey(x: number[]): number | undefined { return x["0"] }
export function eitherAt(x: string | string[]): string | undefined { return x[0] }
export function eitherKey(x: string | string[]): string | undefined { return x["0"] }
export function sizeDot(x: number[]): number { return x.length + 1 }
export function sizeKey(x: number[]): number { return x["length"] + 1 }

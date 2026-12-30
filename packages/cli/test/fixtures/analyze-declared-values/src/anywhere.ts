// Nothing shows whose contract this is, so it can be that of each function of the file.
//@ requires n >= 1
export type Amount = number
export function amount(n: Amount): number { return n }
export function other(n: number): number { return n }

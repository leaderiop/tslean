declare const exports: any
/** Nothing writes these two. */
export const kept: number = 5
export const readKept = (): number => kept + 1
/** `writes.ts` writes this one. */
export const written: number = 5
export const readWritten = (): number => written + 1
export function count(): number { return 1 }
export const counted: number = exports.count()
/** A function that gets the object of another file, and that `writes.ts` could replace. */
export function take(o: object): void { void o }

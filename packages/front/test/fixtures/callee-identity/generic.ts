// `pick` is generic here and plain in plain.ts: the generic's name must not
// hide the other module's declaration.
export const pick = <T>(x: T): T => x
export const genericUser = (x: number): number => pick(x)

// `F` only stores a lambda that reads `LATER` (that loads); `G` calls it at load, before `LATER` exists.
export const F = (x: number): number => x + LATER
export const G: number = F(1)
export const LATER = 5

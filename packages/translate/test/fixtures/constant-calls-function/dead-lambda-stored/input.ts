// `FS` only stores a lambda that reads `LATER`; `C` runs it at load (`map` calls it), before `LATER` exists.
export const FS = [(x: number): number => x + LATER]
export const C: number[] = FS.map((f) => f(1))
export const LATER = 5

// `C` reads `LATER` before it is initialised; `D` reads `C`, which is declared before `D` but never got a value.
export const C = true ? LATER : 0
export const D: number = C + 1
export const LATER = 5

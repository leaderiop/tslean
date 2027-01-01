// `C` calls `viaD`, which reads `D`, which is declared after `C`: a chain through a function and a constant.
export function viaD(): number {
  return D + 1
}
export const C: number = true ? viaD() : 0
export const D: number = 4

import { f } from "./a.ts"
import dflt from "./dflt.ts"
import { f as viaStar } from "./star.ts"

export const useDefault = (x: number): number => dflt(x)
export const useStar = (x: number): number => viaStar(x)
// A local declared in a NESTED scope shadows the import only inside that scope.
export const blockShadow = (x: number): number => {
  let r = 0
  {
    const f = (y: number): number => y * 3
    r = f(x)
  }
  return r + f(x)
}
export const lambdaShadow = (x: number): number => {
  const h = (f: (y: number) => number): number => f(x)
  return h((z) => z) + f(x)
}

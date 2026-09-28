import { f } from "./a.ts"
import { f as g } from "./b.ts"
import { fromA } from "./reexport.ts"
import * as NsA from "./a.ts"

export const useFirst = (x: number): number => f(x)
export const useAliased = (x: number): number => g(x)
export const useReexported = (x: number): number => fromA(x)
export const passFirst = (): ((x: number) => number) => f
export const passAliased = (): ((x: number) => number) => g
// A local of the same name shadows every import.
export const shadowed = (f: (x: number) => number, x: number): number => f(x)
// A namespace member call is not resolved (refused with TSL-E213, never dropped).
export const viaNamespace = (x: number): number => NsA.f(x)

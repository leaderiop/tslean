// T-CHK-35 fixture, a second module: what it imports from input.ts is typed by a non-finite literal (a type, a constant) or is
// ordinary. The importer loses exactly the declarations that depend on the first kind.

import type { RefusedAlias } from "./input.ts"
import { finiteBig, refusedModuleConst } from "./input.ts"

export type CrossUnion = RefusedAlias | string
export const crossParameter = (x: RefusedAlias): number => 1
export const crossConstant = (): number => refusedModuleConst
export const crossFinite = (): number => finiteBig() + 1

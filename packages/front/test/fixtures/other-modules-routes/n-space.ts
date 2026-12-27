import type { T } from "./n-type.ts"
namespace N { export type U = T }
export interface Holds { readonly t: N.U }
